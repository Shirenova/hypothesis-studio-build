#!/bin/bash
# Merge the arm64 and x86_64 PyInstaller builds into one universal .app.
# Run after: ./build_mac.sh   (needs build/dist-arm64 and build/dist-x86_64)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
A="$HERE/build/dist-arm64/HypothesisStudio.app"
X="$HERE/build/dist-x86_64/HypothesisStudio.app"
U="$HERE/build/dist-universal/HypothesisStudio.app"

[ -d "$A" ] && [ -d "$X" ] || { echo "Build both architectures first (./build_mac.sh)"; exit 1; }
mkdir -p "$(dirname "$U")"
[ -e "$U" ] && mv "$U" "$U.old.$$"     # keep any previous copy aside instead of deleting
ditto "$A" "$U"
rm -rf "$U/Contents/_CodeSignature"

cd "$A"
find . -type f | while IFS= read -r f; do
  file -b "$f" | grep -q "Mach-O" || continue
  archs_a=$(lipo -archs "$A/$f"); archs_x=$(lipo -archs "$X/$f")
  if [[ "$archs_a" == *arm64* && "$archs_a" == *x86_64* ]]; then
    continue                                  # already universal
  fi
  lipo -create "$A/$f" "$X/$f" -output "$U/$f"
  echo "  merged $f → $(lipo -archs "$U/$f")"
done

codesign --force --deep --sign - "$U"
codesign --verify --deep --strict "$U"
echo "✓ Universal app: $U"
