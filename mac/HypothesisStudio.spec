# PyInstaller spec for the macOS build. Run via build_mac.sh.
import os

HERE = os.path.abspath(SPECPATH)
ROOT = os.path.dirname(HERE)            # hs2/
GEN = os.path.join(HERE, "build", "generated")
VERSION = "2.0.0"

a = Analysis(
    [os.path.join(HERE, "app_mac.py")],
    pathex=[HERE],
    datas=[
        (os.path.join(ROOT, "dist"), "dist"),
        (os.path.join(GEN, "menubar_icon.png"), "."),
        (os.path.join(GEN, "app_icon.png"), "."),
    ],
    hiddenimports=["rumps", "setup_window", "AppKit", "Foundation", "objc"],
    excludes=["tkinter", "numpy", "PIL", "setuptools"],
    noarchive=False,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz, a.scripts, [],
    exclude_binaries=True,
    name="HypothesisStudio",
    console=False,
    target_arch=os.environ.get("HS_ARCH") or None,
    codesign_identity=None,
)
coll = COLLECT(exe, a.binaries, a.datas, name="HypothesisStudio")

app = BUNDLE(
    coll,
    name="HypothesisStudio.app",
    icon=os.path.join(GEN, "AppIcon.icns"),
    bundle_identifier="org.hypothesisstudio.v2",
    version=VERSION,
    info_plist={
        "CFBundleName": "Hypothesis Studio",
        "CFBundleDisplayName": "Hypothesis Studio",
        "CFBundleShortVersionString": VERSION,
        "CFBundleVersion": VERSION,
        "LSUIElement": False,              # Dock icon too (menu bar icon can hide behind the notch)
        "LSMinimumSystemVersion": "11.0",
        "NSHighResolutionCapable": True,
    },
)
