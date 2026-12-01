#!/usr/bin/env bash
# REA CLI wrapper: rea-agents 7.0.0 on portable Node 24.23 (system Node 24.15 is too old for REA).
# Usage: bash devtools/rea.sh <command> [args]     Help: bash devtools/rea.sh <command> --help
export PATH="$HOME/tools/node-v24.23.0-win-x64:$PATH"
exec node "$HOME/tools/rea-cli/node_modules/rea-agents/scripts/rea.mjs" "$@"
