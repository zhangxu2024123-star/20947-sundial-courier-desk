$ErrorActionPreference = 'Stop'
# One-click re-run of the 20947 verifier matrix. Optional overrides:
#   $env:PW_CORE   = 'D:\path\to\playwright-core'
#   $env:CHROME_EXE = 'C:\path\to\chrome.exe'
#   $env:SUNDIAL_NODE = 'C:\path\to\node.exe'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
python verifier\run_matrix.py
exit $LASTEXITCODE
