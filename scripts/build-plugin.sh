#!/usr/bin/env bash
# Builds the plugin ZIP. Usage: PLATFORM_URL=https://chat.example.com scripts/build-plugin.sh
set -euo pipefail
cd "$(dirname "$0")/.."
url="${PLATFORM_URL:-http://localhost:3100}"
[[ "$url" =~ ^https?://[A-Za-z0-9.:-]+$ ]] || { echo "PLATFORM_URL must look like https://chat.example.com"; exit 1; }
src=wordpress-plugin/sitechat-ai
version=$(sed -n "s/^define( 'SITECHAT_VERSION', '\(.*\)' );/\1/p" "$src/sitechat-ai.php")
grep -q "Version:           $version\$" "$src/sitechat-ai.php" || { echo "Plugin header version does not match $version"; exit 1; }
grep -q "^Stable tag: $version\$" "$src/readme.txt" || { echo "readme.txt version does not match $version"; exit 1; }
grep -q "\"version\": \"$version\"" platform/src/plugin-release.json || { echo "platform/src/plugin-release.json does not match $version"; exit 1; }
rm -rf dist/sitechat-ai && mkdir -p dist
cp -R "$src" dist/sitechat-ai
sed -i.bak "s#http://localhost:3100#$url#" dist/sitechat-ai/sitechat-ai.php && rm dist/sitechat-ai/sitechat-ai.php.bak
rm -f dist/sitechat-ai.zip
(cd dist && zip -qr -X sitechat-ai.zip sitechat-ai)
mkdir -p platform/public/downloads && cp dist/sitechat-ai.zip platform/public/downloads/sitechat-ai.zip
echo "Built SiteChat AI $version for $url"
