# Sets up a Windows computer for Reel Maker: installs what is missing (Node.js, ffmpeg,
# uv) with winget, showing each command before it runs, then says what is ready. It
# installs nothing that is already there.
#   powershell -ExecutionPolicy Bypass -File reel-maker/scripts/setup.ps1
$ErrorActionPreference = "Stop"
function Have($name) { return [bool](Get-Command $name -ErrorAction SilentlyContinue) }
function Install($id) { Write-Host "+ winget install -e --id $id"; winget install -e --id $id --accept-source-agreements --accept-package-agreements }
$installed = $false
if (-not (Have node)) { Install "OpenJS.NodeJS.LTS"; $installed = $true }
if (-not (Have ffmpeg)) { Install "Gyan.FFmpeg"; $installed = $true }
if (-not (Have uv)) { Install "astral-sh.uv"; $installed = $true }
if ($installed) {
  # A program installed just now is found only by a new terminal.
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}
if (-not (Have node)) { Write-Host "Node.js was installed. Open a new terminal and run this again."; exit 1 }
node "$PSScriptRoot/make.mjs" --doctor
exit $LASTEXITCODE
