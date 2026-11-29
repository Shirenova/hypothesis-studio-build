#!/bin/bash
# Build Hypothesis Studio for macOS.
#
#   ./build_mac.sh            # Apple Silicon (arm64) + Intel (x86_64)
#   ./build_mac.sh arm64      # one architecture only
#
# Needs: uv (https://docs.astral.sh/uv/). Node is NOT needed — the prebuilt
# React frontend in ../dist is used as-is.
#
# Output: release/HypothesisStudio-macOS-<arch>.zip  (unzip → double-click)
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(dirname "$HERE")"
cd "$HERE"

ARCHS=("$@")
[ ${#ARCHS[@]} -eq 0 ] && ARCHS=(arm64 x86_64)

[ -f "$ROOT/dist/index.html" ] || { echo "ERROR: $ROOT/dist/index.html missing (React build)"; exit 1; }

GEN="$HERE/build/generated"
rm -rf "$GEN"; mkdir -p "$GEN"
touch "$HERE/build/.metadata_never_index"   # keep build copies out of Spotlight / Apps

echo "▶ Generating icons"
uv run --no-project -p 3.12 --with pillow python -I "$HERE/make_icons.py" "$GEN"


mkdir -p "$HERE/release"
for ARCH in "${ARCHS[@]}"; do
  case "$ARCH" in
    arm64)  PYSPEC="cpython-3.12-macos-aarch64-none" ;;
    x86_64) PYSPEC="cpython-3.12-macos-x86_64-none" ;;
    *) echo "unknown arch $ARCH"; exit 1 ;;
  esac
  echo; echo "════ Building $ARCH ════"
  VENV="$HERE/build/venv-$ARCH"
  if [ ! -x "$VENV/bin/python" ]; then
    uv venv -q -p "$PYSPEC" "$VENV"
  fi
  uv pip install -q -p "$VENV/bin/python" "flask>=3" "rumps>=0.4" "pyinstaller>=6.10"
  "$VENV/bin/python" -c "import platform; print('python arch:', platform.machine())"

  HS_ARCH="$ARCH" "$VENV/bin/python" -m PyInstaller "$HERE/HypothesisStudio.spec" \
      --noconfirm --clean \
      --distpath "$HERE/build/dist-$ARCH" --workpath "$HERE/build/work-$ARCH"

  APP="$HERE/build/dist-$ARCH/HypothesisStudio.app"
  # Ad-hoc sign the whole bundle so Apple Silicon will run it after unzipping.
  codesign --force --deep --sign - "$APP"
  codesign --verify --deep --strict "$APP"

  STAGE="$HERE/build/stage-$ARCH/Hypothesis Studio"
  rm -rf "$(dirname "$STAGE")"; mkdir -p "$STAGE"
  ditto "$APP" "$STAGE/HypothesisStudio.app"
  cp "$HERE/dmg_readme.txt" "$STAGE/READ ME - How to open.txt"
  ZIP="$HERE/release/HypothesisStudio-macOS-$ARCH.zip"
  rm -f "$ZIP"
  ( cd "$(dirname "$STAGE")" && ditto -c -k --sequesterRsrc --keepParent "Hypothesis Studio" "$ZIP" )
  echo "✓ $ZIP ($(du -h "$ZIP" | cut -f1))"
done

echo; echo "✓ BUILD COMPLETE"; ls -lh "$HERE/release"
