var BRIDGE_SERVICE = "org.kde.kwin.Scripted";
var BRIDGE_PATH = "/Bridge";
var BRIDGE_IFACE = "org.kde.kwin.Scripted.Bridge";

// Time-based throttle: at most one D-Bus call per interval, independent of
// mouse polling rate (a 1000 Hz mouse used to produce ~333 calls/s).
var MIN_INTERVAL_MS = 33; // ~30 updates/s
var lastSent = 0;
var lastX = NaN;
var lastY = NaN;

function sendPosition(pos) {
    if (pos.x === lastX && pos.y === lastY) return;
    lastX = pos.x;
    lastY = pos.y;
    callDBus(BRIDGE_SERVICE, BRIDGE_PATH, BRIDGE_IFACE,
        "NotifyCursorMoved", pos.x, pos.y);
}

workspace.cursorPosChanged.connect(function() {
    var now = Date.now();
    if (now - lastSent < MIN_INTERVAL_MS) return;
    lastSent = now;
    sendPosition(workspace.cursorPos);
});

// Send initial cursor position on load
sendPosition(workspace.cursorPos);
