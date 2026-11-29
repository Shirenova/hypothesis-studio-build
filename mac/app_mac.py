"""
Hypothesis Studio v2 — macOS local server + menu bar app.

Port of the Windows server (app.py, recovered from the PyInstaller build).
Same HTTP API and on-disk format; macOS-specific changes:
  * Menu bar icon (rumps) instead of the Windows system tray (pystray).
  * First launch shows a setup window (setup_window.py) to choose one working
    folder (default ~/Documents/HypothesisStudio_data) where every hypothesis
    is saved. Saved in ~/Library/Application Support/HypothesisStudio
    /settings.json; changeable later via Settings… in the Dock / menu bar menu.
  * The sidebar "Download hypothesis" button is hidden (everything is already
    saved in the working folder); story .md downloads go to the working folder.
  * Port 5000 is taken by macOS AirPlay Receiver, so the app uses 5055 or the
    next free port, and never kills other processes holding a port.
  * Launching a second copy just reopens the browser on the running one.

Run from source:  python app_mac.py   (needs: pip install flask rumps)
"""

import base64
import glob
import hashlib
import json
import os
import socket
import sys
import threading
import time
import urllib.request
import subprocess
import webbrowser

from flask import Flask, abort, jsonify, request, send_from_directory

APP_NAME = "HypothesisStudio"


def _setup_log():
    """When launched from Finder there is no terminal: send output to a log file."""
    if getattr(sys, "frozen", False):
        log_dir = os.path.expanduser("~/Library/Logs")
        try:
            os.makedirs(log_dir, exist_ok=True)
            f = open(os.path.join(log_dir, "HypothesisStudio.log"), "a", buffering=1, encoding="utf-8")
            sys.stdout = sys.stderr = f
            print("\n==== start", time.strftime("%Y-%m-%d %H:%M:%S"), "====")
        except Exception:
            pass


def open_in_browser(target):
    """Open a URL or folder with the macOS `open` command. Python's webbrowser
    module silently does nothing in a Finder-launched menu bar app."""
    try:
        subprocess.Popen(["/usr/bin/open", target])
    except Exception as e:
        print("open failed:", e)
        webbrowser.open(target)


_setup_log()
PING_MARKER = "hypothesis-studio-v2"
DEFAULT_PORT = 5055


# ── paths ──────────────────────────────────────────────────────────────────
def resource_path(relative):
    """Path to a bundled resource (PyInstaller) or a file next to this script."""
    if getattr(sys, "frozen", False):
        base = sys._MEIPASS
    else:
        base = os.path.dirname(os.path.abspath(__file__))
    return os.path.join(base, relative)


def app_bundle_parent():
    """Folder that contains HypothesisStudio.app (None when run from source)."""
    if not getattr(sys, "frozen", False):
        return None
    exe = os.path.abspath(sys.executable)  # …/X.app/Contents/MacOS/HypothesisStudio
    marker = ".app/Contents/MacOS"
    idx = exe.find(marker)
    if idx == -1:
        return os.path.dirname(exe)
    return os.path.dirname(exe[: idx + 4])


SUPPORT_DIR = os.path.expanduser(f"~/Library/Application Support/{APP_NAME}")
SETTINGS_PATH = os.path.join(SUPPORT_DIR, "settings.json")
DEFAULT_DATA_DIR = os.path.expanduser("~/Documents/HypothesisStudio_data")


def load_settings():
    try:
        with open(SETTINGS_PATH, encoding="utf-8") as f:
            s = json.load(f)
        return s if isinstance(s, dict) else {}
    except Exception:
        return {}


def save_settings(s):
    os.makedirs(SUPPORT_DIR, exist_ok=True)
    tmp = SETTINGS_PATH + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(s, f, indent=2)
    os.replace(tmp, SETTINGS_PATH)


def _read_config(path):
    try:
        with open(path, encoding="utf-8") as f:
            cfg = json.load(f)
        d = cfg.get("data_dir")
        if d:
            return os.path.expandvars(os.path.expanduser(d))
    except Exception:
        pass
    return None


def find_data_dir():
    """HS_DATA_DIR env → Settings window choice → hs_config.json (next to the
    .app, then Application Support) → ~/Documents/HypothesisStudio_data."""
    if os.environ.get("HS_DATA_DIR"):
        return os.environ["HS_DATA_DIR"]
    if load_settings().get("data_dir"):
        return load_settings()["data_dir"]
    candidates = []
    parent = app_bundle_parent()
    if parent:
        candidates.append(os.path.join(parent, "hs_config.json"))
    candidates.append(os.path.join(SUPPORT_DIR, "hs_config.json"))
    if not getattr(sys, "frozen", False):
        candidates.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "hs_config.json"))
    for c in candidates:
        if os.path.exists(c):
            d = _read_config(c)
            # A Windows path (e.g. C:\Users\…) from a copied config is ignored.
            if d and not (len(d) > 1 and d[1] == ":") and "\\" not in d:
                return d
    return DEFAULT_DATA_DIR


STATIC_DIR = resource_path("dist")
app = Flask(__name__, static_folder=STATIC_DIR, static_url_path="")

DATA_DIR = DEFAULT_DATA_DIR        # set by apply_folder() in main()


def apply_folder(data_dir):
    """Switch the running server to this working folder."""
    global DATA_DIR
    os.makedirs(data_dir, exist_ok=True)
    DATA_DIR = data_dir
    with _cache_lock:
        _cache.clear()
    print(f"[Hypothesis Studio] Working folder: {DATA_DIR}")


# ── storage helpers (same behaviour as the Windows build) ──────────────────
_cache = {}  # path -> (mtime_ns, size, raw)
_cache_lock = threading.Lock()


def _load(path):
    st = os.stat(path)
    key = (st.st_mtime_ns, st.st_size)
    with _cache_lock:
        hit = _cache.get(path)
        if hit and hit[0] == key:
            return hit[1]
    with open(path, encoding="utf-8") as f:
        raw = json.load(f)
    with _cache_lock:
        _cache[path] = (key, raw)
    return raw


def all_hypothesis_files():
    results = []
    for path in sorted(glob.glob(os.path.join(DATA_DIR, "hypothesis_*.json"))):
        try:
            raw = _load(path)
            if raw.get("hypothesis", {}).get("id"):
                results.append((path, raw))
        except Exception:
            pass
    return results


def find_by_id(hid):
    for path, raw in all_hypothesis_files():
        if raw.get("hypothesis", {}).get("id") == hid:
            return path, raw
    return None, None


def safe_id_path(hid):
    safe = "".join(c for c in hid if c.isalnum() or c in "-_")
    return os.path.join(DATA_DIR, f"hypothesis_{safe}.json")


def _write(path, data):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp, path)
    with _cache_lock:
        _cache.pop(path, None)


def _hash(salt, password):
    data = (salt + "\x00" + password).encode("utf-8")
    return base64.b64encode(hashlib.sha256(data).digest()).decode()


def verify_password(access, password):
    if not access.get("enabled"):
        return True
    return _hash(access.get("salt", ""), password) == access.get("hash", "")


# ── static frontend ────────────────────────────────────────────────────────
# Page tweaks injected into the prebuilt web UI (its source isn't available):
#  * hide the sidebar "Download hypothesis" button — every hypothesis is already
#    saved as a JSON file in the working folder;
#  * reword the Story panel step that pointed at that button;
#  * hide the Story panel's bottom "Upload story JSON" button — the green
#    "↑ Story" button at the top runs the same upload — and reword step 3;
#  * the Story panel's "↓ Download" (a .md file) is saved into the working
#    folder instead of the browser's Downloads folder.
PAGE_TWEAKS = r"""<style>.sidebar-download-btn,.narrative-upload-btn{display:none!important}</style>
<script>
(function () {
  var STORY_STEP = 'Find this hypothesis\u2019s JSON file in your working folder ' +
                   '(right-click the HS Dock icon \u2192 Show Working Folder)';
  function fixText(root) {
    var items = (root.querySelectorAll ? root.querySelectorAll('.narrative-howto-steps li') : []);
    for (var i = 0; i < items.length; i++) {
      var t = items[i].textContent;
      if (/^Download this hypothesis using/.test(t)) items[i].textContent = STORY_STEP;
      else if (/upload it below$/.test(t))
        items[i].innerHTML = 'Claude returns a <strong>story_*.json</strong> file \u2014 upload it with ' +
                             '<strong>\u2191 Story</strong> at the top of this panel';
    }
  }
  new MutationObserver(function () { fixText(document); })
    .observe(document.documentElement, {childList: true, subtree: true});

  var blobs = new Map();
  var create = URL.createObjectURL, revoke = URL.revokeObjectURL;
  URL.createObjectURL = function (o) {
    var u = create.call(URL, o);
    if (o instanceof Blob) blobs.set(u, o);
    return u;
  };
  URL.revokeObjectURL = function (u) {
    setTimeout(function () { blobs.delete(u); revoke.call(URL, u); }, 60000);
  };
  function toast(msg, path) {
    var t = document.createElement('div');
    t.textContent = msg;
    t.title = 'Click to show in Finder';
    t.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);' +
      'z-index:2147483647;background:#111827;color:#f9fafb;padding:10px 16px;border-radius:10px;' +
      'font:13px -apple-system,system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);' +
      'max-width:80vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer';
    t.onclick = function () { fetch('/api/_reveal', {method: 'POST', body: path}); };
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 5000);
  }
  var click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    var a = this, name = a.download || '', href = a.href || '';
    if (!/\.md$/i.test(name) || href.indexOf('blob:') !== 0) return click.call(a);
    var b = blobs.get(href);
    (b ? Promise.resolve(b) : fetch(href).then(function (r) { return r.blob(); }))
      .then(function (blob) {
        return fetch('/api/_save_file?name=' + encodeURIComponent(name), {method: 'POST', body: blob});
      })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
      .then(function (j) { toast('Saved ' + j.file + ' to your working folder', j.path); })
      .catch(function () { click.call(a); });
  };
})();
</script>"""


def serve_index():
    with open(os.path.join(app.static_folder, "index.html"), encoding="utf-8") as f:
        html = f.read()
    html = html.replace("</head>", PAGE_TWEAKS + "\n</head>", 1)
    return app.response_class(html, mimetype="text/html",
                              headers={"Cache-Control": "no-store"})


@app.route("/")
def index():
    return serve_index()


@app.route("/assets/<path:filename>")
def assets(filename):
    return send_from_directory(os.path.join(app.static_folder, "assets"), filename)


@app.route("/<path:path>")
def catch_all(path):
    if path.startswith("api/"):
        abort(404)
    full = os.path.join(app.static_folder, path)
    if os.path.exists(full):
        if os.path.basename(path) == "index.html":
            return serve_index()
        return send_from_directory(app.static_folder, path)
    return serve_index()


# ── API ────────────────────────────────────────────────────────────────────
@app.route("/api/_ping")
def ping():
    return jsonify({"app": PING_MARKER, "data_dir": os.path.abspath(DATA_DIR)})


def _unique_path(folder, name):
    base, ext = os.path.splitext(name)
    path, i = os.path.join(folder, name), 1
    while os.path.exists(path):
        path = os.path.join(folder, f"{base} ({i}){ext}")
        i += 1
    return path


@app.route("/api/_save_file", methods=["POST"])
def save_file():
    """Save a Story panel download (.md) into the working folder."""
    name = os.path.basename(request.args.get("name", "") or "story.md")
    name = "".join(c for c in name if c.isalnum() or c in " ._-()") or "story.md"
    if not name.lower().endswith(".md"):
        abort(400)
    path = _unique_path(DATA_DIR, name)
    with open(path, "wb") as f:
        f.write(request.get_data())
    print(f"[Hypothesis Studio] Saved {path}")
    return jsonify({"ok": True, "path": path, "file": os.path.basename(path)})


@app.route("/api/_reveal", methods=["POST"])
def reveal():
    """Show a saved file in Finder (only files inside the working folder)."""
    path = os.path.realpath(request.get_data(as_text=True))
    root = os.path.realpath(DATA_DIR)
    if os.path.commonpath([path, root]) == root and os.path.exists(path):
        subprocess.Popen(["/usr/bin/open", "-R", path])
    return jsonify({"ok": True})


@app.route("/api/hypotheses")
def list_hypotheses():
    out = []
    for path, raw in all_hypothesis_files():
        h = raw.get("hypothesis", {})
        out.append({
            "id": h.get("id"),
            "title": h.get("title", "Untitled"),
            "stage": h.get("stage", "idea"),
            "confidence": h.get("confidence", 0),
            "protected": bool(h.get("access", {}).get("enabled")),
            "file": os.path.basename(path),
        })
    return jsonify(out)


@app.route("/api/hypotheses/<hid>")
def get_hypothesis(hid):
    path, raw = find_by_id(hid)
    if not path:
        abort(404)
    return jsonify(raw)


@app.route("/api/hypotheses/<hid>", methods=["PUT"])
def save_hypothesis(hid):
    data = request.get_json(force=True)
    path, _ = find_by_id(hid)
    if not path:
        path = safe_id_path(hid)
    _write(path, data)
    return jsonify({"ok": True, "file": os.path.basename(path)})


@app.route("/api/hypotheses/<hid>", methods=["DELETE"])
def delete_hypothesis(hid):
    path, _ = find_by_id(hid)
    if path and os.path.exists(path):
        os.remove(path)
        with _cache_lock:
            _cache.pop(path, None)
    return jsonify({"ok": True})


@app.route("/api/hypotheses/<hid>/import", methods=["POST"])
def import_bundle(hid):
    bundle = request.get_json(force=True)
    path, hypo_data = find_by_id(hid)
    if not path:
        abort(404)
    h = hypo_data.get("hypothesis", {})
    sources = h.setdefault("sources", [])
    findings = h.setdefault("findings", [])
    imported_sources = imported_findings = 0

    for digest in bundle.get("digests", []):
        src = digest.get("source", {})
        sid = src.get("source_id")
        if sid and not any(s.get("source_id") == sid for s in sources):
            sources.append(src)
            imported_sources += 1
        for fi in digest.get("findings", []):
            fid = fi.get("finding_id")
            if not fid or any(x.get("finding_id") == fid for x in findings):
                continue
            findings.append({**fi, "source_id": sid})
            imported_findings += 1

    pending = h.setdefault("pendingUpdates", [])
    existing_pids = {p.get("proposal_id") for p in pending}
    imported_proposals = 0
    proposals = list(bundle.get("suggested_model_updates", []))
    for digest in bundle.get("digests", []):
        proposals.extend(digest.get("suggested_model_updates", []))
    for proposal in proposals:
        pid = proposal.get("proposal_id")
        if pid and pid not in existing_pids:
            pending.append({**proposal, "status": "pending"})
            existing_pids.add(pid)
            imported_proposals += 1

    _write(path, hypo_data)
    return jsonify({"ok": True, "sources": imported_sources,
                    "findings": imported_findings, "proposals": imported_proposals})


@app.route("/api/hypotheses/<hid>/unlock", methods=["POST"])
def unlock(hid):
    path, raw = find_by_id(hid)
    if not path:
        abort(404)
    access = raw.get("hypothesis", {}).get("access", {})
    if not access.get("enabled"):
        return jsonify({"ok": True})
    password = (request.get_json(force=True) or {}).get("password", "")
    if verify_password(access, password):
        return jsonify({"ok": True})
    return jsonify({"ok": False, "error": "Wrong password"}), 401


# ── launcher ───────────────────────────────────────────────────────────────
def running_instance(port):
    """True if a Hypothesis Studio server already answers on this port."""
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/_ping", timeout=0.7) as r:
            return json.loads(r.read().decode()).get("app") == PING_MARKER
    except Exception:
        return False


def port_free(port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        try:
            s.bind(("127.0.0.1", port))
            return True
        except OSError:
            return False


def pick_port():
    start = int(os.environ.get("HS_PORT", DEFAULT_PORT))
    for port in range(start, start + 50):
        if running_instance(port):
            return port, True
        if port_free(port):
            return port, False
    raise SystemExit("No free port found between %d and %d" % (start, start + 49))


def serve(port):
    from werkzeug.serving import make_server
    server = make_server("127.0.0.1", port, app, threaded=True)
    server.serve_forever()


def wait_until_up(port, timeout=15.0):
    end = time.time() + timeout
    while time.time() < end:
        if running_instance(port):
            return True
        time.sleep(0.15)
    return False


def _remember(data_dir):
    s = load_settings()
    s.pop("download_dir", None)
    s.update(data_dir=data_dir, setup_done=True)
    save_settings(s)


def open_settings(url):
    """Settings window (from the menu bar icon or the Dock menu)."""
    from setup_window import show_setup_window
    r = show_setup_window(DATA_DIR, first_run=False,
                          icon_path=resource_path("app_icon.png"))
    if not r["saved"]:
        return
    changed = os.path.realpath(r["data_dir"]) != os.path.realpath(DATA_DIR)
    apply_folder(r["data_dir"])
    _remember(r["data_dir"])
    if changed:
        open_in_browser(url)          # reload the list from the new folder


def run_menu_bar(url, on_launched=None):
    import objc
    import rumps
    import rumps.rumps as rumps_core
    from AppKit import NSMenu, NSMenuItem
    from Foundation import NSObject

    def logged(fn):
        def run():
            try:
                print(f"[Hypothesis Studio] menu action: {fn.__name__}")
                fn()
            except Exception:
                import traceback
                traceback.print_exc()
        return run

    def open_ui():
        open_in_browser(url)

    def settings():
        open_settings(url)

    def show_data():
        open_in_browser(os.path.abspath(DATA_DIR))

    actions = {"open": logged(open_ui), "settings": logged(settings),
               "data": logged(show_data)}

    class HSMenuTarget(NSObject):
        def openUI_(self, sender):
            actions["open"]()

        def settings_(self, sender):
            actions["settings"]()

        def showData_(self, sender):
            actions["data"]()

    target = HSMenuTarget.alloc().init()

    # Dock icon: click reopens the browser; right-click menu has Settings…
    # (the menu bar icon can be hidden behind the camera notch).
    class HSAppDelegate(rumps_core.NSApp):
        def applicationDidFinishLaunching_(self, notification):
            # rumps creates the menu bar icon here; afterwards the app is fully
            # launched, so the setup window gets keyboard focus and accessibility.
            objc.super(HSAppDelegate, self).applicationDidFinishLaunching_(notification)
            if on_launched:
                try:
                    on_launched()
                except Exception:
                    import traceback
                    traceback.print_exc()

        def applicationShouldHandleReopen_hasVisibleWindows_(self, app, flag):
            open_in_browser(url)
            return True

        def applicationDockMenu_(self, sender):
            menu = NSMenu.alloc().init()
            for title, sel in [("Open Hypothesis Studio", "openUI:"),
                               ("Settings…", "settings:"),
                               ("Show Working Folder", "showData:")]:
                item = NSMenuItem.alloc().initWithTitle_action_keyEquivalent_(title, sel, "")
                item.setTarget_(target)
                menu.addItem_(item)
            return menu

    rumps_core.NSApp = HSAppDelegate

    icon = resource_path("menubar_icon.png")

    class HSApp(rumps.App):
        def __init__(self):
            super().__init__("Hypothesis Studio",
                             icon=icon if os.path.exists(icon) else None,
                             template=True, quit_button=None)
            if not os.path.exists(icon):
                self.title = "HS"
            self.menu = [
                rumps.MenuItem("Open Hypothesis Studio", callback=lambda _: actions["open"]()),
                rumps.MenuItem("Settings…", callback=lambda _: actions["settings"](), key=","),
                None,
                rumps.MenuItem("Show Working Folder", callback=lambda _: actions["data"]()),
                None,
                rumps.MenuItem(f"Running at {url}"),
                None,
                rumps.MenuItem("Quit Hypothesis Studio", callback=self.quit_app, key="q"),
            ]

        def quit_app(self, _):
            rumps.quit_application()
            os._exit(0)

    HSApp().run()


def main():
    port, already = pick_port()
    url = f"http://localhost:{port}"
    if already:
        print(f"Hypothesis Studio is already running at {url} — opening it.")
        open_in_browser(url)
        return

    headless = os.environ.get("HS_HEADLESS") == "1"
    interactive = os.environ.get("HS_SKIP_SETUP") != "1" and not headless
    started = []

    def start(allow_setup):
        """First-launch setup (if needed), then start the server and browser."""
        if started:
            return
        started.append(True)
        data_dir = find_data_dir()
        if allow_setup and not load_settings().get("setup_done"):
            try:
                from setup_window import show_setup_window
                r = show_setup_window(data_dir, first_run=True,
                                      icon_path=resource_path("app_icon.png"))
                data_dir = r["data_dir"]
                _remember(data_dir)
            except Exception:
                import traceback
                traceback.print_exc()
        apply_folder(data_dir)

        threading.Thread(target=serve, args=(port,), daemon=True).start()
        print("\nHypothesis Studio v2")
        print(f"Running at {url}")
        if os.environ.get("HS_NO_BROWSER") != "1":
            def _open():
                if wait_until_up(port):
                    open_in_browser(url)
            threading.Thread(target=_open, daemon=True).start()

    if headless:
        start(False)
        print("Headless mode — Ctrl+C to stop.\n")
        try:
            while True:
                time.sleep(3600)
        except KeyboardInterrupt:
            return
    try:
        run_menu_bar(url, on_launched=lambda: start(interactive))
    except Exception:
        import traceback
        traceback.print_exc()
        print("Menu bar icon unavailable; server keeps running.")
        start(False)
        while True:
            time.sleep(3600)


if __name__ == "__main__":
    main()
