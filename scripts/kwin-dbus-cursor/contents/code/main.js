var BRIDGE_SERVICE = "org.kde.kwin.Scripted";
var BRIDGE_PATH = "/Bridge";
var BRIDGE_IFACE = "org.kde.kwin.Scripted.Bridge";

// Throttle to at most one D-Bus call per interval, independent of mouse
// polling rate. The first move after idle is sent immediately; moves during
// the interval are coalesced and the latest position is sent when it ends,
// so the final resting position is never dropped.
var MIN_INTERVAL_MS = 33; // ~30 updates/s
var lastX = NaN;
var lastY = NaN;

var timer = new QTimer();
timer.singleShot = true;
timer.interval = MIN_INTERVAL_MS;

// Returns true if a D-Bus call was made.
function sendPosition() {
    var pos = workspace.cursorPos;
    if (pos.x === lastX && pos.y === lastY) return false;
    lastX = pos.x;
    lastY = pos.y;
    callDBus(BRIDGE_SERVICE, BRIDGE_PATH, BRIDGE_IFACE,
        "NotifyCursorMoved", pos.x, pos.y);
    return true;
}

timer.timeout.connect(function() {
    // Keep pacing while the cursor is still moving; go idle once it stops.
    if (sendPosition()) timer.start();
});

workspace.cursorPosChanged.connect(function() {
    if (timer.active) return; // coalesced; flushed on timeout
    sendPosition();
    timer.start();
});

// Send initial cursor position on load
sendPosition();
