#!/usr/bin/env bash
set -euo pipefail

project_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
dist_root="$project_root/dist"

rm -rf "$dist_root"
mkdir -p "$dist_root/server" "$dist_root/.openai"
cat "$project_root/worker/pairs.js" "$project_root/worker/page.js" "$project_root/worker/server.js" > "$dist_root/server/index.js"
cp -R "$project_root/drizzle" "$dist_root/drizzle"
cp "$project_root/.openai/hosting.json" "$dist_root/.openai/hosting.json"

echo "Built $dist_root"
