# -*- mode: python ; coding: utf-8 -*-
import os, sys

HERE = os.path.abspath(SPECPATH)       # windows/
ROOT = os.path.dirname(HERE)           # repo root

DIST_DIR   = os.path.join(ROOT, 'dist')    # built by npm
SERVER_DIR = os.path.join(ROOT, 'server')

a = Analysis(
    [os.path.join(SERVER_DIR, 'app.py')],
    pathex=[SERVER_DIR],
    binaries=[],
    datas=[(DIST_DIR, 'dist')],
    hiddenimports=['flask','werkzeug','werkzeug.serving','werkzeug.routing',
                   'werkzeug.middleware','jinja2','click','itsdangerous'],
    hookspath=[], hooksconfig={}, runtime_hooks=[],
    excludes=[], noarchive=False,
)
pyz = PYZ(a.pure, a.zipped_data)
exe = EXE(pyz, a.scripts, [], exclude_binaries=True,
    name='HypothesisStudio', debug=False, strip=False, upx=True,
    console=False, icon=None)
coll = COLLECT(exe, a.binaries, a.zipfiles, a.datas,
    strip=False, upx=True, name='HypothesisStudio')
