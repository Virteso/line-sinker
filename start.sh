#!/bin/sh
# Starts line-sinker with Bun. Usage: ./start.sh [port]
cd "$(dirname "$0")" || exit 1
has() { command -v "$1" >/dev/null 2>&1; }

if has bun; then exec bun server.ts "$@"; fi
if [ -x "$HOME/.bun/bin/bun" ]; then exec "$HOME/.bun/bin/bun" server.ts "$@"; fi
echo "Bun not found. Install Bun from https://bun.sh or using other methods and try again." >&2
echo "You can also open index.html directly. Everything except publishing works." >&2
exit 1
