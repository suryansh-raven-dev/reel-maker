// Speaks each scene's "say" line with a voice installed on this Mac, on the
// device (nothing is sent anywhere), and writes one audio file per scene plus
// narration.json. It prefers natural (Siri / enhanced / premium) voices and
// takes a compact one only when the reel asks to stay offline.
//   swift narrate.swift <voiced.json> <workdir>      render the narration
//   swift narrate.swift --voices                     list the natural voices
import AVFoundation
import Foundation

struct Scene: Decodable { let id: String; let say: String }
struct Spec: Decodable {
  let voice: String?
  let rate: Float?
  let pitch: Float?
  let pronounce: [String: String]?
  let language: String?
  let offline: Bool?
  let scenes: [Scene]
}

func fail(_ message: String, _ code: Int32 = 1) -> Never {
  FileHandle.standardError.write((message + "\n").data(using: .utf8)!)
  exit(code)
}

func isNatural(_ v: AVSpeechSynthesisVoice) -> Bool {
  v.identifier.contains("siri") || v.quality == .enhanced || v.quality == .premium
}
let natural = AVSpeechSynthesisVoice.speechVoices().filter(isNatural)
let listing = natural.map { "  \($0.identifier)  (\($0.name), \($0.language))" }.joined(separator: "\n")
let howTo = "Install one in System Settings > Accessibility > Read & Speak > System voice (pick a Siri voice once; it stays installed)."

let args = CommandLine.arguments
// The default voice is a male one: this prints the natural male voice for a language, or nothing.
if let i = args.firstIndex(of: "--male"), i + 1 < args.count {
  if let v = natural.first(where: { $0.language.hasPrefix(args[i + 1]) && $0.gender == .male }) { print(v.identifier) }
  exit(0)
}
if args.contains("--voices") {
  print(natural.isEmpty ? "No natural voice installed. \(howTo)" : listing)
  exit(0)
}
guard args.count >= 3 else { fail("usage: swift narrate.swift <demo.json> <workdir>", 2) }

let spec: Spec
do { spec = try JSONDecoder().decode(Spec.self, from: Data(contentsOf: URL(fileURLWithPath: args[1]))) }
catch { fail("Could not read \(args[1]): \(error)") }
let work = URL(fileURLWithPath: args[2])
let audioDir = work.appendingPathComponent("audio")
try? FileManager.default.createDirectory(at: audioDir, withIntermediateDirectories: true)

let lang = spec.language ?? "en"
let all = AVSpeechSynthesisVoice.speechVoices()
let voice: AVSpeechSynthesisVoice
if let wanted = spec.voice {
  // By identifier, or by the name System Settings shows ("Lekha", "Rishi").
  guard let v = AVSpeechSynthesisVoice(identifier: wanted) ?? all.first(where: { $0.name == wanted }) else {
    fail("Voice \"\(wanted)\" is not installed. Natural voices on this Mac:\n\(listing)\n\(howTo)", 3)
  }
  guard isNatural(v) || spec.offline == true else {
    fail("Voice \"\(wanted)\" is a compact voice and sounds robotic. Use one of:\n\(listing)\n\(howTo)\nOr set \"offline\": true to accept it.", 3)
  }
  voice = v
} else {
  let inLang = { (v: AVSpeechSynthesisVoice) in v.language.hasPrefix(lang) }
  let preferred = lang == "en" ? natural.first(where: { $0.identifier == "com.apple.siri.natural.Martha" }) : nil
  let male = natural.first(where: { inLang($0) && $0.gender == .male })
  guard let v = male ?? preferred ?? natural.first(where: inLang) ?? (spec.offline == true ? all.first(where: inLang) : nil) else {
    fail("No natural \(lang) voice installed. \(howTo)", 3)
  }
  voice = v
}

// A status word with two readings ("Live", "Read", "Lead") is pinned to one
// with an IPA override, while the caption keeps the plain spelling.
func utterance(_ text: String) -> AVSpeechUtterance {
  let attributed = NSMutableAttributedString(string: text)
  for (word, ipa) in spec.pronounce ?? [:] {
    let pattern = "\\b" + NSRegularExpression.escapedPattern(for: word) + "\\b"
    guard let re = try? NSRegularExpression(pattern: pattern) else { continue }
    for m in re.matches(in: text, range: NSRange(text.startIndex..., in: text)) {
      attributed.addAttribute(NSAttributedString.Key(AVSpeechSynthesisIPANotationAttribute), value: ipa, range: m.range)
    }
  }
  let u = AVSpeechUtterance(attributedString: attributed)
  u.voice = voice
  u.rate = AVSpeechUtteranceDefaultSpeechRate * (spec.rate ?? 1.0)
  // "pitch" is in Hz, as the neural voices take it; here it becomes a share of a male voice's pitch.
  u.pitchMultiplier = max(0.5, min(2.0, 1.0 + (spec.pitch ?? 0) / 120.0))
  return u
}

let synth = AVSpeechSynthesizer()
// Returns the clip's length and, for each spoken word, the moment the voice
// starts it: captions are cut on these marks, so they cannot drift from the audio.
func render(_ text: String, to url: URL) -> (Double, [[String: Any]]) {
  var words: [[String: Any]] = []
  var marks: [(Int, Int, Int)] = []
  var bytesPerFrame = 4.0
  var file: AVAudioFile?
  var frames = 0.0
  var sampleRate = 1.0
  var done = false
  synth.write(utterance(text), toBufferCallback: { buffer in
    guard let pcm = buffer as? AVAudioPCMBuffer else { return }
    if pcm.frameLength == 0 { done = true; return }
    if file == nil {
      sampleRate = pcm.format.sampleRate
      bytesPerFrame = Double(pcm.format.streamDescription.pointee.mBytesPerFrame)
      file = try? AVAudioFile(forWriting: url, settings: pcm.format.settings,
                              commonFormat: pcm.format.commonFormat, interleaved: pcm.format.isInterleaved)
    }
    try? file?.write(from: pcm)
    frames += Double(pcm.frameLength)
  }, toMarkerCallback: { markers in
    for m in markers where m.mark == .word { marks.append((m.byteSampleOffset, m.textRange.location, m.textRange.length)) }
  })
  let deadline = Date().addingTimeInterval(90)
  while !done && Date() < deadline { RunLoop.current.run(mode: .default, before: Date().addingTimeInterval(0.05)) }
  file = nil
  for (offset, location, length) in marks {
    let word = (text as NSString).substring(with: NSRange(location: location, length: length))
    words.append(["text": word, "ms": Int(Double(offset) / bytesPerFrame / sampleRate * 1000)])
  }
  return (frames / sampleRate, words)
}

var rows: [[String: Any]] = []
for scene in spec.scenes {
  let name = "\(scene.id).caf"
  let (seconds, words) = render(scene.say, to: audioDir.appendingPathComponent(name))
  guard seconds > 0.2 else { fail("Scene \"\(scene.id)\": the voice produced no audio.") }
  guard !words.isEmpty else { fail("Scene \"\(scene.id)\": this voice reports no word timings, so captions cannot be synced. Pick another natural voice.") }
  rows.append(["id": scene.id, "file": "audio/\(name)", "ms": Int(seconds * 1000), "words": words])
  print("\(scene.id): \(String(format: "%.1f", seconds))s")
}
let out: [String: Any] = ["voice": voice.identifier, "voiceName": voice.name, "language": voice.language, "scenes": rows]
try JSONSerialization.data(withJSONObject: out, options: [.prettyPrinted])
  .write(to: work.appendingPathComponent("narration.json"))
print("voice: \(voice.identifier) (\(voice.name), \(voice.language))")
