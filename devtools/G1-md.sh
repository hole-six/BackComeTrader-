#!/usr/bin/env bash
# G1: print readable content lines of a reader-proxy markdown file (drop link-only/nav lines)
for f in "$@"; do echo "######## $f"; tail -n +6 "$f" | grep -v '^\s*$' | grep -vE '^\s*([*-]|[0-9]+\.)?\s*\[[^]]*\]\([^)]*\)\s*$' | grep -vE '^\s*\[!?\[' | cut -c1-${W:-350} | head -${N:-60}; done
