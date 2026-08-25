#!/usr/bin/env bash
# Redeploy the site to GitHub Pages: https://sskyline.github.io/japan-trip/
# Builds the static export and force-pushes it to the gh-pages branch
# (gh-pages is a pure build-artifact branch; its history is disposable).
set -euo pipefail
cd "$(dirname "$0")/.."

pnpm build

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
cp -R out/. "$TMP/"
# GitHub Pages runs Jekyll by default, which would drop the _next/ directory.
touch "$TMP/.nojekyll"

git -C "$TMP" init -q -b gh-pages
git -C "$TMP" add -A
git -C "$TMP" \
  -c user.name="$(git config user.name)" \
  -c user.email="$(git config user.email)" \
  commit -qm "Deploy $(date '+%Y-%m-%d %H:%M')"
git -C "$TMP" push -q --force git@github.com:sskyline/japan-trip.git gh-pages

echo "Deployed → https://sskyline.github.io/japan-trip/ (allow ~1 min to propagate)"
