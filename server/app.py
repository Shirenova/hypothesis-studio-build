"""
Hypothesis Studio v2 — local server
Run: python app.py  (or py app.py on Windows)
Opens at http://localhost:5000
"""
import json, os, glob, hashlib, base64, webbrowser, threading, platform
from flask import Flask, jsonify, request, send_from_directory, abort

import sys

def resource_path(relative):
    """Get absolute path — works both in dev and when frozen by PyInstaller."""
    if getattr(sys, 'frozen', False):
        # Running as PyInstaller bundle: files are in sys._MEIPASS
        base = sys._MEIPASS
    else:
        base = os.path.dirname(os.path.abspath(__file__))
    return os.path.join(base, relative)

STATIC_DIR = resource_path("dist")
app = Flask(__name__, static_folder=STATIC_DIR, static_url_path="")

def find_data_dir():
    # 1. Environment variable
    if os.environ.get("HS_DATA_DIR"):
        return os.environ["HS_DATA_DIR"]
    # 2. hs_config.json next to the exe (or next to app.py in dev)
    if getattr(sys, 'frozen', False):
        config_base = os.path.dirname(sys.executable)
    else:
        config_base = os.path.dirname(os.path.abspath(__file__))
    config_path = os.path.join(config_base, "hs_config.json")
    if os.path.exists(config_path):
        try:
            with open(config_path, encoding="utf-8") as f:
                cfg = json.load(f)
            if cfg.get("data_dir"):
                return os.path.expandvars(os.path.expanduser(cfg["data_dir"]))
        except Exception:
            pass
    # 3. Default fallback
    if getattr(sys, 'frozen', False):
        return os.path.join(os.path.dirname(sys.executable), "HypothesisStudio_data")
    return os.path.join(os.path.dirname(__file__), "..", "data")

def get_config_path():
    if getattr(sys, 'frozen', False):
        base = os.path.dirname(sys.executable)
    else:
        base = os.path.dirname(os.path.abspath(__file__))
    return os.path.join(base, "hs_config.json")

def save_config(data_dir):
    cfg = {"data_dir": data_dir}
    with open(get_config_path(), "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=2)

def is_first_launch():
    """True if no config file exists yet (never chosen a folder)."""
    config_path = get_config_path()
    if not os.path.exists(config_path):
        return True
    try:
        with open(config_path, encoding="utf-8") as f:
            cfg = json.load(f)
        return not cfg.get("data_dir")
    except Exception:
        return True

DATA_DIR = find_data_dir()
if not is_first_launch():
    os.makedirs(DATA_DIR, exist_ok=True)
print(f"[Hypothesis Studio] Data folder: {os.path.abspath(DATA_DIR)}")

def all_hypothesis_files():
    results = []
    for path in sorted(glob.glob(os.path.join(DATA_DIR, "hypothesis_*.json"))):
        try:
            with open(path, encoding="utf-8") as f:
                raw = json.load(f)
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

def verify_password(access, password):
    """Match Eitan's format: base64(SHA-256(salt + '\0' + password))"""
    if not access.get("enabled"):
        return True
    salt = access.get("salt", "")
    stored = access.get("hash", "")
    # Eitan's exact format: SHA-256(salt_string + null_byte + password)
    data = (salt + "\x00" + password).encode("utf-8")
    digest = hashlib.sha256(data).digest()
    attempt = base64.b64encode(digest).decode()
    return attempt == stored

# ── serve React app ──────────────────────────────────────────────────────────
@app.route("/")
def index():
    return send_from_directory(app.static_folder, "index.html")

@app.route("/assets/<path:filename>")
def assets(filename):
    return send_from_directory(os.path.join(app.static_folder, "assets"), filename)

@app.route("/<path:path>")
def catch_all(path):
    # Only serve index.html for non-API, non-asset routes
    if path.startswith("api/"):
        abort(404)
    full = os.path.join(app.static_folder, path)
    if os.path.exists(full):
        return send_from_directory(app.static_folder, path)
    return send_from_directory(app.static_folder, "index.html")

# ── API: setup / first launch ────────────────────────────────────────────────
@app.route("/api/setup/status")
def setup_status():
    return jsonify({
        "firstLaunch": is_first_launch(),
        "dataDir": os.path.abspath(DATA_DIR),
    })

@app.route("/api/setup/pick-folder", methods=["POST"])
def pick_folder():
    """Open a native folder picker dialog and save the chosen path."""
    global DATA_DIR
    chosen = None

    system = platform.system()
    try:
        if system == "Darwin":
            # macOS: use osascript (no extra deps)
            import subprocess
            script = 'tell application "Finder" to set f to choose folder with prompt "Choose where to store your hypotheses:"\nreturn POSIX path of f'
            result = subprocess.run(
                ["osascript", "-e", script],
                capture_output=True, text=True, timeout=60
            )
            if result.returncode == 0:
                chosen = result.stdout.strip().rstrip("/")
        elif system == "Windows":
            # Windows: use tkinter folder dialog
            import tkinter as tk
            from tkinter import filedialog
            root = tk.Tk()
            root.withdraw()
            root.wm_attributes("-topmost", True)
            chosen = filedialog.askdirectory(title="Choose where to store your hypotheses")
            root.destroy()
        else:
            # Linux fallback: use zenity if available
            import subprocess
            result = subprocess.run(
                ["zenity", "--file-selection", "--directory",
                 "--title=Choose where to store your hypotheses"],
                capture_output=True, text=True, timeout=60
            )
            if result.returncode == 0:
                chosen = result.stdout.strip()
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500

    if not chosen:
        return jsonify({"ok": False, "error": "No folder selected"}), 400

    # Create a HypothesisStudio subfolder inside the chosen location
    data_dir = os.path.join(chosen, "HypothesisStudio")
    os.makedirs(data_dir, exist_ok=True)
    save_config(data_dir)
    DATA_DIR = data_dir
    return jsonify({"ok": True, "dataDir": os.path.abspath(data_dir)})

@app.route("/api/setup/use-default", methods=["POST"])
def use_default():
    """Use ~/Documents/HypothesisStudio as the data folder."""
    global DATA_DIR
    docs = os.path.expanduser("~/Documents")
    if not os.path.exists(docs):
        docs = os.path.expanduser("~")
    data_dir = os.path.join(docs, "HypothesisStudio")
    os.makedirs(data_dir, exist_ok=True)
    save_config(data_dir)
    DATA_DIR = data_dir
    return jsonify({"ok": True, "dataDir": os.path.abspath(data_dir)})

# ── API: list hypotheses ─────────────────────────────────────────────────────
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
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    return jsonify({"ok": True, "file": os.path.basename(path)})

@app.route("/api/hypotheses/<hid>", methods=["DELETE"])
def delete_hypothesis(hid):
    path, _ = find_by_id(hid)
    if path and os.path.exists(path):
        os.remove(path)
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
            if fid and not any(x.get("finding_id") == fid for x in findings):
                findings.append({**fi, "source_id": sid})
                imported_findings += 1
    # Import node proposals: add to canvas immediately + add to pendingUpdates
    pending = h.setdefault("pendingUpdates", [])
    nodes = h.setdefault("nodes", [])
    existing_pids = {p.get("proposal_id") for p in pending}
    existing_labels = {n.get("label") for n in nodes}
    imported_proposals = 0

    import random, string
    def new_node_id():
        chars = string.ascii_lowercase + string.digits
        return "n_" + "".join(random.choices(chars, k=8))

    def add_proposal(proposal, finding_ids):
        pid = proposal.get("proposal_id")
        if not pid or pid in existing_pids:
            return
        p = proposal.get("proposal", proposal)  # handle both wrapped and flat formats
        label = p.get("label", "")
        # Add node to canvas if not already there
        if label and label not in existing_labels:
            node = {
                "id": new_node_id(),
                "label": label,
                "kind": p.get("kind", "mechanism"),
                "x": p.get("x", 200),
                "y": p.get("y", 200),
                "status": "proposed",
                "canvas_role": p.get("canvas_role", "mechanistic"),
                "confidence": p.get("confidence", 60),
                "notes": p.get("notes", ""),
                "evidenceLinks": finding_ids or [],
                "localization": p.get("localization", "extracellular"),
                "process_scope": p.get("process_scope", "systemic"),
                "anatomyId": p.get("anatomyId", ""),
                "cellId": p.get("cellId", ""),
            }
            nodes.append(node)
            existing_labels.add(label)
        # Add to pendingUpdates so it shows in Updates panel
        pending.append({
            "action": "add_node",
            "proposal_id": pid,
            "finding_ids": finding_ids or [],
            "proposal": p,
            "status": "pending",
        })
        existing_pids.add(pid)
        imported_proposals += 1 # noqa — closure write

    # Walk both top-level and per-digest suggested_model_updates
    all_proposals = []
    for proposal in bundle.get("suggested_model_updates", []):
        all_proposals.append((proposal, proposal.get("finding_ids", [])))
    for digest in bundle.get("digests", []):
        for proposal in digest.get("suggested_model_updates", []):
            all_proposals.append((proposal, proposal.get("finding_ids", [])))

    for proposal, fids in all_proposals:
        pid = proposal.get("proposal_id")
        if not pid or pid in existing_pids:
            continue
        p = proposal.get("proposal", proposal)
        label = p.get("label", "")
        if label and label not in existing_labels:
            node = {
                "id": new_node_id(),
                "label": label,
                "kind": p.get("kind", "mechanism"),
                "x": p.get("x", 200),
                "y": p.get("y", 200),
                "status": "proposed",
                "canvas_role": p.get("canvas_role", "mechanistic"),
                "confidence": p.get("confidence", 60),
                "notes": p.get("notes", ""),
                "evidenceLinks": fids or [],
                "localization": p.get("localization", "extracellular"),
                "process_scope": p.get("process_scope", "systemic"),
                "anatomyId": p.get("anatomyId", ""),
                "cellId": p.get("cellId", ""),
            }
            nodes.append(node)
            existing_labels.add(label)
        pending.append({
            "action": "add_node",
            "proposal_id": pid,
            "finding_ids": fids or [],
            "proposal": p,
            "status": "pending",
        })
        existing_pids.add(pid)
        imported_proposals += 1
    with open(path, "w", encoding="utf-8") as f:
        json.dump(hypo_data, f, ensure_ascii=False, indent=2)
    return jsonify({"ok": True, "sources": imported_sources, "findings": imported_findings, "proposals": imported_proposals})

@app.route("/api/hypotheses/<hid>/unlock", methods=["POST"])
def unlock(hid):
    path, raw = find_by_id(hid)
    if not path:
        abort(404)
    access = raw.get("hypothesis", {}).get("access", {})
    if not access.get("enabled"):
        return jsonify({"ok": True})
    password = request.get_json(force=True).get("password", "")
    if verify_password(access, password):
        return jsonify({"ok": True})
    # Debug: return what we computed vs what's stored
    salt = access.get("salt", "")
    stored = access.get("hash", "")
    data = (salt + "\x00" + password).encode("utf-8")
    computed = base64.b64encode(hashlib.sha256(data).digest()).decode()
    return jsonify({"ok": False, "error": "Wrong password", "debug_computed": computed, "debug_stored": stored}), 401

if __name__ == "__main__":
    import socket, signal

    def kill_port(port):
        """Kill any process already listening on this port (Windows + Mac/Linux)."""
        import platform
        try:
            if platform.system() == "Windows":
                import subprocess
                # Find PID using the port
                result = subprocess.run(
                    f'netstat -ano | findstr :{port}',
                    shell=True, capture_output=True, text=True
                )
                for line in result.stdout.strip().splitlines():
                    parts = line.split()
                    if len(parts) >= 5 and f':{port}' in parts[1] and parts[3] == 'LISTENING':
                        pid = int(parts[4])
                        if pid != os.getpid():
                            subprocess.run(f'taskkill /F /PID {pid}', shell=True,
                                           capture_output=True)
                            print(f"✓ Stopped previous instance (PID {pid})")
            else:
                import subprocess
                result = subprocess.run(['lsof', '-ti', f'tcp:{port}'],
                                        capture_output=True, text=True)
                for pid_str in result.stdout.strip().splitlines():
                    pid = int(pid_str)
                    if pid != os.getpid():
                        os.kill(pid, signal.SIGTERM)
                        print(f"✓ Stopped previous instance (PID {pid})")
        except Exception:
            pass  # Best-effort — if it fails we still try to start

    PORT = int(os.environ.get("HS_PORT", "5000"))

    # Kill anything on port 5000 first
    kill_port(PORT)

    # Small wait to let the old process release the port
    import time
    time.sleep(0.5)

    # Verify port is now free; if not, try 5001
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if s.connect_ex(("localhost", PORT)) == 0:
            PORT = 5001
            kill_port(PORT)
            time.sleep(0.5)
            print(f"⚠ Port 5000 still busy, using port {PORT}")

    url = f"http://localhost:{PORT}"

    # ── System tray icon ────────────────────────────────────────────────────
    def run_tray(url):
        try:
            import pystray
            from PIL import Image, ImageDraw

            # Draw a simple icon (blue circle with H)
            img = Image.new('RGBA', (64, 64), (0, 0, 0, 0))
            draw = ImageDraw.Draw(img)
            draw.ellipse([4, 4, 60, 60], fill='#4a6cf7')
            draw.text((20, 16), 'HS', fill='white')

            def on_open(icon, item):
                webbrowser.open(url)

            def on_quit(icon, item):
                icon.stop()
                os._exit(0)

            menu = pystray.Menu(
                pystray.MenuItem('Open Hypothesis Studio', on_open, default=True),
                pystray.MenuItem('Quit', on_quit),
            )
            icon = pystray.Icon('HypothesisStudio', img, 'Hypothesis Studio v2', menu)
            icon.run()
        except Exception:
            # pystray not available — run without tray (dev mode)
            pass

    # Open browser after short delay
    threading.Timer(1.2, lambda: webbrowser.open(url)).start()

    # Start tray icon in background thread
    tray_thread = threading.Thread(target=run_tray, args=(url,), daemon=True)
    tray_thread.start()

    print("\nHypothesis Studio v2")
    print("Data folder:", os.path.abspath(DATA_DIR))
    print(f"Running at {url}")
    print("Right-click the tray icon to Quit.\n")
    app.run(port=PORT, debug=False)
