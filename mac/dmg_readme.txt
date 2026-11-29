HYPOTHESIS STUDIO v2 — macOS
============================

WHAT YOU NEED
  - A Mac with macOS 11 Big Sur or newer (Apple Silicon or Intel).
  - A web browser (Safari, Chrome, Firefox…) — the app opens in it.
  Nothing else. Everything the app needs is built in: you do NOT need to
  install Python, Node.js, Homebrew or anything else. It works offline;
  internet is only needed to open citation links (PubMed, DOI).

INSTALL
  Drag "HypothesisStudio" onto the "Applications" folder in this window,
  then eject the "Hypothesis Studio" disk.

FIRST LAUNCH (one time only)
  The app is not notarized by Apple, so macOS blocks it the first time.

  macOS 15 Sequoia and newer:
    1. Double-click HypothesisStudio in Applications.
       macOS says it cannot be opened / was blocked. Click Done
       (do NOT click Move to Trash).
    2. Open System Settings → Privacy & Security.
    3. Scroll to the bottom: "HypothesisStudio was blocked…" → Open Anyway.
    4. Confirm with your password or Touch ID → Open Anyway.

  macOS 14 Sonoma and older:
    Right-click (or Control-click) HypothesisStudio → Open → Open.

  After that it opens with a normal double-click.

WELCOME WINDOW (first launch)
  Choose your working folder — where every hypothesis is saved as a JSON file.
  Default: Documents/HypothesisStudio_data. Pick a synced folder (e.g. OneDrive)
  to share with your team. Click Start; Hypothesis Studio opens in your browser.
  The app starts empty: click + to create a hypothesis, or "Import hypothesis"
  to bring in a JSON file.

USING IT
  - Click the "HS" icon in the Dock to bring the browser tab back.
  - Right-click the Dock icon for: Open Hypothesis Studio, Settings…,
    Show Working Folder, Quit.
  - The same items are in the "HS" menu bar icon (top right). On MacBooks
    with a camera notch it may be hidden; the Dock icon always works.
  - Settings… changes the working folder at any time.

YOUR FILES
  Everything lives in the working folder:
  - each hypothesis is one file, hypothesis_<id>.json, updated every time you
    click Save — the same format as the Windows version;
  - stories downloaded from the Story panel are saved there too (.md).
  To share a hypothesis, send its JSON file from the working folder.
  To add someone's hypothesis, use "Import hypothesis", or copy their JSON
  file into the working folder and reload the browser page.

UNINSTALL
  Quit the app (right-click the Dock icon → Quit), then drag
  Applications/HypothesisStudio to the Trash. Your working folder and its
  files are not touched. Settings live in
  ~/Library/Application Support/HypothesisStudio (safe to delete).

TROUBLESHOOTING
  - Nothing opens in the browser: click the HS Dock icon.
  - Log file: ~/Library/Logs/HypothesisStudio.log
    (Finder → Go → Go to Folder… → ~/Library/Logs)
