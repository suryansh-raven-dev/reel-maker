#!/bin/sh
# Sets up a Mac or a Linux computer for Reel Maker: installs what is missing (Node.js,
# ffmpeg, uv, a browser and Indian typefaces on Linux), showing each command before it
# runs, then says what is ready. It installs nothing that is already there.
#   sh reel-maker/scripts/setup.sh
set -e
have() { command -v "$1" >/dev/null 2>&1; }
run() { echo "+ $*"; "$@"; }
here=$(cd "$(dirname "$0")" && pwd)
case "$(uname -s)" in
  Darwin)
    if ! have brew; then echo "Homebrew is needed first. Install it from https://brew.sh and run this again."; exit 1; fi
    have node || run brew install node
    have ffmpeg || run brew install ffmpeg
    have uv || run brew install uv
    ;;
  *)
    if have apt-get; then
      have node || run sudo apt-get install -y nodejs
      have ffmpeg || run sudo apt-get install -y ffmpeg
      have chromium || have chromium-browser || have google-chrome || have google-chrome-stable || have microsoft-edge || have brave-browser || run sudo apt-get install -y chromium
      (have fc-list && fc-list | grep -qi "Noto Sans Devanagari") || run sudo apt-get install -y fonts-noto-core
    else
      echo "This is not a Debian or Ubuntu system: install Node.js 18 or newer, ffmpeg and Chromium with your own package tool."
    fi
    have uv || echo "For the free voices, install uv: https://docs.astral.sh/uv/getting-started/installation/"
    ;;
esac
if ! have node; then echo "Node.js is still missing. Open a new terminal and run this again."; exit 1; fi
node "$here/make.mjs" --doctor
