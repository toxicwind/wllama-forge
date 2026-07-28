#!/bin/bash
set -e
git remote add upstream https://github.com/ngxson/wllama.git 2>/dev/null || git remote set-url upstream https://github.com/ngxson/wllama.git
git fetch upstream
echo "upstream wired. future merges:"
echo "  git fetch upstream && git merge upstream/master -m 'sync upstream'"
echo "or let .github/workflows/sync-upstream.yml do it server-side."
