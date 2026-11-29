# -*- mode: python ; coding: utf-8 -*-
import os, sys

HERE = os.path.abspath(SPECPATH)
ROOT = os.path.dirname(HERE)

DIST_DIR   = os.path.join(ROOT, 'dist')
SERVER_DIR = os.path.join(ROOT, 'server')

a = Analysis(
    [os.path.join(SERVER_DIR, 'app.py')],
    pathex=[SERVER_DIR],
    binaries=[],
    datas=[(DIST_DIR, 'dist')],
    hiddenimports=[
        'flask', 'werkzeug', 'werkzeug.serving', 'werkzeug.routing',
        'werkzeug.middleware', 'jinja2', 'click', 'itsdangerous',
        'pystray', 'pystray._win32', 'PIL', 'PIL.Image', 'PIL.ImageDraw',
        'tkinter', 'tkinter.filedialog',
    ],
    hookspath=[], hooksconfig={}, runtime_hooks=[],
    excludes=[], noarchive=False,
)
pyz = PYZ(a.pure, a.zipped_data)
exe = EXE(pyz, a.scripts, [], exclude_binaries=True,
    name='HypothesisStudio', debug=False, strip=False, upx=True,
    console=False, icon=None)
coll = COLLECT(exe, a.binaries, a.zipfiles, a.datas,
    strip=False, upx=True, name='HypothesisStudio')
