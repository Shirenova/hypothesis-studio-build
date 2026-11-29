#!/usr/bin/env python3
"""Build Hypothesis Studio for Windows. Run from repo root: python windows/build_win.py"""
import os, sys, subprocess, shutil

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)   # repo root (has src/, server/, package.json)
os.chdir(ROOT)

def run(cmd):
    print(f"\n▶ {cmd}")
    r = subprocess.run(cmd, shell=True)
    if r.returncode != 0:
        sys.exit(r.returncode)

print("[1/3] Building React frontend...")
vite_cache = os.path.join("node_modules", ".vite")
if os.path.exists(vite_cache):
    shutil.rmtree(vite_cache)
if not os.path.exists("node_modules"):
    run("npm install")
run("npm run build")   # outputs to ROOT/dist/

print("[2/3] Installing Python deps...")
run(f"{sys.executable} -m pip install flask pyinstaller pillow")

print("[3/3] Packaging with PyInstaller...")
out_dir = os.path.join(HERE, "dist_app")
work_dir = os.path.join(HERE, "build")
for d in [out_dir, work_dir]:
    if os.path.exists(d):
        shutil.rmtree(d)

spec = os.path.join(HERE, "hypothesis_studio.spec")
run(f"{sys.executable} -m PyInstaller {spec} --distpath {out_dir} --workpath {work_dir} --noconfirm")

print(f"\n✓ BUILD COMPLETE → {out_dir}")
