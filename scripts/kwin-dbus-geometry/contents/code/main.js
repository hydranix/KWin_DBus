var BRIDGE_SERVICE = "org.kde.kwin.Scripted";
var BRIDGE_PATH = "/Bridge";
var BRIDGE_IFACE = "org.kde.kwin.Scripted.Bridge";

// While a window is being dragged/resized, frameGeometryChanged fires every
// frame. Throttle those updates; the final geometry is always sent when the
// interactive move/resize finishes.
var INTERACTIVE_INTERVAL_MS = 33; // ~30 updates/s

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

function connectGeometrySignals(w) {
    var windowId = w.internalId.toString();
    var lastJson = "";
    var lastSent = 0;
    var interactive = false;

    function sendGeometry() {
        var json = serializeGeometry(w);
        if (json === lastJson) return;
        lastJson = json;
        callDBus(BRIDGE_SERVICE, BRIDGE_PATH, BRIDGE_IFACE, "NotifyGeometryChanged", windowId, json);
    }

    w.frameGeometryChanged.connect(function() {
        if (interactive) {
            var now = Date.now();
            if (now - lastSent < INTERACTIVE_INTERVAL_MS) return;
            lastSent = now;
        }
        sendGeometry();
    });

    w.interactiveMoveResizeStarted.connect(function() {
        interactive = true;
        lastSent = 0;
        callDBus(BRIDGE_SERVICE, BRIDGE_PATH, BRIDGE_IFACE, "NotifyWindowPropertyChanged",
            windowId, "interactiveMoveResize", "true");
    });

    w.interactiveMoveResizeFinished.connect(function() {
        interactive = false;
        callDBus(BRIDGE_SERVICE, BRIDGE_PATH, BRIDGE_IFACE, "NotifyWindowPropertyChanged",
            windowId, "interactiveMoveResize", "false");
        sendGeometry();
    });
}

// Connect to existing windows
var windows = workspace.stackingOrder;
for (var i = 0; i < windows.length; i++) {
    connectGeometrySignals(windows[i]);
}

// Connect to newly added windows
workspace.windowAdded.connect(function(w) {
    connectGeometrySignals(w);
});
