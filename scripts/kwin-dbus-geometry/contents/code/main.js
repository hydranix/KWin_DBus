var BRIDGE_SERVICE = "org.kde.kwin.Scripted";
var BRIDGE_PATH = "/Bridge";
var BRIDGE_IFACE = "org.kde.kwin.Scripted.Bridge";

// frameGeometryChanged fires every frame while a window is dragged, resized
// or animated. Changes are coalesced through one shared timer: the first
// change after idle is sent immediately, later ones are batched and the
// latest geometry of each dirty window is sent when the interval ends.
var FLUSH_INTERVAL_MS = 33; // ~30 updates/s

var states = {};  // windowId -> { window, lastJson }
var dirty = {};   // windowId -> true

var timer = new QTimer();
timer.singleShot = true;
timer.interval = FLUSH_INTERVAL_MS;

function serializeGeometry(w) {
    var f = w.frameGeometry;
    var b = w.bufferGeometry;
    return JSON.stringify({
        x: f ? f.x : 0,
        y: f ? f.y : 0,
        width: f ? f.width : 0,
        height: f ? f.height : 0,
        bufferX: b ? b.x : 0,
        bufferY: b ? b.y : 0,
        bufferWidth: b ? b.width : 0,
        bufferHeight: b ? b.height : 0
    });
}

// Returns true if a D-Bus call was made.
function sendGeometry(windowId) {
    var s = states[windowId];
    if (!s) return false;
    var json = serializeGeometry(s.window);
    if (json === s.lastJson) return false;
    s.lastJson = json;
    callDBus(BRIDGE_SERVICE, BRIDGE_PATH, BRIDGE_IFACE, "NotifyGeometryChanged", windowId, json);
    return true;
}

function clearDirty(windowId) {
    delete dirty[windowId];
}

function flush() {
    var sent = false;
    var ids = dirty;
    dirty = {};
    for (var id in ids) {
        if (sendGeometry(id)) sent = true;
    }
    return sent;
}

timer.timeout.connect(function() {
    // Keep pacing while geometry is still changing; go idle once it settles.
    if (flush()) timer.start();
});

function markDirty(windowId) {
    if (!timer.active) {
        // Idle: send right away and open a coalescing window.
        sendGeometry(windowId);
        timer.start();
        return;
    }
    dirty[windowId] = true;
}

function connectGeometrySignals(w) {
    var windowId = w.internalId.toString();
    states[windowId] = { window: w, lastJson: serializeGeometry(w) };

    w.frameGeometryChanged.connect(function() {
        markDirty(windowId);
    });

    w.interactiveMoveResizeStarted.connect(function() {
        callDBus(BRIDGE_SERVICE, BRIDGE_PATH, BRIDGE_IFACE, "NotifyWindowPropertyChanged",
            windowId, "interactiveMoveResize", "true");
    });

    w.interactiveMoveResizeFinished.connect(function() {
        // Send the final geometry now rather than waiting for the timer.
        clearDirty(windowId);
        sendGeometry(windowId);
        callDBus(BRIDGE_SERVICE, BRIDGE_PATH, BRIDGE_IFACE, "NotifyWindowPropertyChanged",
            windowId, "interactiveMoveResize", "false");
    });
}

// Connect to existing windows
var windows = workspace.stackingOrder;
for (var i = 0; i < windows.length; i++) {
    connectGeometrySignals(windows[i]);
}

// Connect to newly added windows
workspace.windowAdded.connect(connectGeometrySignals);

// Drop state for closed windows so they aren't flushed after destruction
workspace.windowRemoved.connect(function(w) {
    var windowId = w.internalId.toString();
    clearDirty(windowId);
    delete states[windowId];
});
