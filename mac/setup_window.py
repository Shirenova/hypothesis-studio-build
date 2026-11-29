"""
Native macOS setup / settings window for Hypothesis Studio (AppKit via PyObjC).

show_setup_window(data_dir, first_run) blocks until the user clicks the main
button (or closes the window) and returns {"data_dir": str, "saved": bool}
"saved" is False only when the user cancels the Settings window.
"""
import os

import objc
from AppKit import (
    NSApplication, NSApplicationActivationPolicyRegular, NSBackingStoreBuffered,
    NSBox, NSBoxSeparator, NSButton,
    NSFont, NSImage, NSImageView, NSLineBreakByTruncatingMiddle, NSMakeRect,
    NSModalResponseOK, NSOpenPanel, NSTextField, NSWindow,
    NSWindowStyleMaskClosable, NSWindowStyleMaskTitled,
)
from Foundation import NSObject, NSURL

W, H = 620, 300


def _pretty(path):
    home = os.path.expanduser("~")
    return "~" + path[len(home):] if path.startswith(home) else path


class HSSetupController(NSObject):
    @objc.python_method
    def setupWithState(self, state):
        self.state = state
        self.labels = {}
        return self

    # folder pickers
    @objc.python_method
    def _choose(self, key, title):
        panel = NSOpenPanel.openPanel()
        panel.setCanChooseDirectories_(True)
        panel.setCanChooseFiles_(False)
        panel.setCanCreateDirectories_(True)
        panel.setAllowsMultipleSelection_(False)
        panel.setPrompt_("Choose")
        panel.setMessage_(title)
        start = self.state[key]
        while start and not os.path.isdir(start):
            start = os.path.dirname(start)
        if start:
            panel.setDirectoryURL_(NSURL.fileURLWithPath_(start))
        if panel.runModal() == NSModalResponseOK:
            self.state[key] = str(panel.URLs()[0].path())
            self.labels[key].setStringValue_(_pretty(self.state[key]))
            self.labels[key].setToolTip_(self.state[key])

    def chooseData_(self, sender):
        self._choose("data_dir", "Choose your working folder for Hypothesis Studio")

    def done_(self, sender):
        self.state["saved"] = True
        NSApplication.sharedApplication().stopModal()

    def cancel_(self, sender):
        self.state["saved"] = False
        NSApplication.sharedApplication().stopModal()

    # closing the window with the red button
    def windowWillClose_(self, notification):
        NSApplication.sharedApplication().stopModal()


def _label(text, frame, size=13, bold=False, gray=False, wrap=False):
    f = NSTextField.wrappingLabelWithString_(text) if wrap else NSTextField.labelWithString_(text)
    f.setFrame_(frame)
    f.setFont_(NSFont.boldSystemFontOfSize_(size) if bold else NSFont.systemFontOfSize_(size))
    if gray:
        from AppKit import NSColor
        f.setTextColor_(NSColor.secondaryLabelColor())
    return f


def _path_field(path, frame):
    from AppKit import NSColor
    f = NSTextField.labelWithString_(_pretty(path))
    f.setFrame_(frame)
    f.setFont_(NSFont.monospacedSystemFontOfSize_weight_(12, 0))
    f.setLineBreakMode_(NSLineBreakByTruncatingMiddle)
    f.setSelectable_(True)
    f.setDrawsBackground_(True)
    f.setBackgroundColor_(NSColor.textBackgroundColor())
    f.setBezeled_(True)
    f.setToolTip_(path)
    return f


def show_setup_window(data_dir, first_run=True, icon_path=None):
    app = NSApplication.sharedApplication()
    app.setActivationPolicy_(NSApplicationActivationPolicyRegular)

    state = {"data_dir": data_dir, "saved": False}
    ctl = HSSetupController.alloc().init()
    ctl.setupWithState(state)

    win = NSWindow.alloc().initWithContentRect_styleMask_backing_defer_(
        NSMakeRect(0, 0, W, H), NSWindowStyleMaskTitled | NSWindowStyleMaskClosable,
        NSBackingStoreBuffered, False)
    win.setTitle_("Welcome to Hypothesis Studio" if first_run else "Hypothesis Studio Settings")
    win.setReleasedWhenClosed_(False)
    win.setDelegate_(ctl)
    v = win.contentView()

    y = H - 30
    x0 = 28
    if icon_path and os.path.exists(icon_path):
        img = NSImage.alloc().initWithContentsOfFile_(icon_path)
        iv = NSImageView.imageViewWithImage_(img)
        iv.setFrame_(NSMakeRect(x0, y - 50, 56, 56))
        v.addSubview_(iv)
        tx = x0 + 70
    else:
        tx = x0
    v.addSubview_(_label("Welcome to Hypothesis Studio" if first_run else "Settings",
                         NSMakeRect(tx, y - 20, W - tx - 20, 26), size=20, bold=True))
    v.addSubview_(_label(
        "Choose the folder where Hypothesis Studio keeps your work." if first_run
        else "Change the folder where Hypothesis Studio keeps your work.",
        NSMakeRect(tx, y - 44, W - tx - 20, 20), gray=True))

    y -= 92
    # Working folder
    v.addSubview_(_label("Working folder", NSMakeRect(x0, y, 300, 18), bold=True))
    v.addSubview_(_label("Every hypothesis is saved here as a JSON file. Use a synced folder "
                         "(e.g. OneDrive) to share with your team.",
                         NSMakeRect(x0, y - 36, W - 2 * x0, 34), size=12, gray=True, wrap=True))
    pf = _path_field(data_dir, NSMakeRect(x0, y - 68, W - 2 * x0 - 110, 24))
    ctl.labels["data_dir"] = pf
    v.addSubview_(pf)
    b = NSButton.buttonWithTitle_target_action_("Choose…", ctl, "chooseData:")
    b.setFrame_(NSMakeRect(W - x0 - 100, y - 70, 100, 28))
    v.addSubview_(b)

    sep = NSBox.alloc().initWithFrame_(NSMakeRect(0, 62, W, 1))
    sep.setBoxType_(NSBoxSeparator)
    v.addSubview_(sep)
    v.addSubview_(_label("Change it any time: right-click the Dock icon → Settings…",
                         NSMakeRect(x0, 24, 380, 18), size=11, gray=True))

    ok = NSButton.buttonWithTitle_target_action_("Start" if first_run else "Save", ctl, "done:")
    ok.setKeyEquivalent_("\r")
    ok.setFrame_(NSMakeRect(W - x0 - 96, 16, 96, 32))
    v.addSubview_(ok)
    if not first_run:
        c = NSButton.buttonWithTitle_target_action_("Cancel", ctl, "cancel:")
        c.setKeyEquivalent_("\x1b")
        c.setFrame_(NSMakeRect(W - x0 - 196, 16, 96, 32))
        v.addSubview_(c)

    win.center()
    app.activateIgnoringOtherApps_(True)
    win.makeKeyAndOrderFront_(None)
    app.runModalForWindow_(win)
    win.setDelegate_(None)
    win.orderOut_(None)
    if first_run:
        state["saved"] = True          # closing the welcome window keeps the defaults
    return state
