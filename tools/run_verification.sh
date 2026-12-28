#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/.."
exec python3 verifier/run_matrix.py
