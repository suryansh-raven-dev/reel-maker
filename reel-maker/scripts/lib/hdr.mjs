// HDR for a reel drawn in standard colour: a colour table (.cube) that places
// sRGB pictures in HLG on BT.2020 primaries. Standard white lands on HLG's
// reference white (75% signal, about 203 nits on a 1000-nit screen) and the
// brightest tenth of the range is lifted gently above it, so highlights glow
// without the whole picture turning harsh. It does not invent detail the
// source never had.
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const A = 0.17883277, B = 0.28466892, C = 0.55991073;
const hlg = (e) => (e <= 1 / 12 ? Math.sqrt(3 * e) : A * Math.log(12 * e - B) + C);
const M = [[0.6274, 0.3293, 0.0433], [0.0691, 0.9195, 0.0114], [0.0164, 0.088, 0.8956]]; // BT.709 to BT.2020
const WHITE = 0.265; // scene light whose HLG signal is 0.75
export function hlgPixel(r, g, b) {
  const lin = [r, g, b].map(toLinear);
  const peak = Math.max(...lin);
  const lift = 1 + 0.6 * Math.pow(Math.max(0, (peak - 0.6) / 0.4), 2);
  return M.map((row) => Math.min(1, hlg(Math.max(0, (row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2]) * WHITE * lift))));
}
export function hlgCube(n = 33) {
  const rows = [`TITLE "sRGB to HLG BT.2020"`, `LUT_3D_SIZE ${n}`];
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) rows.push(hlgPixel(r / (n - 1), g / (n - 1), b / (n - 1)).map((v) => v.toFixed(6)).join(" "));
  return rows.join("\n") + "\n";
}
