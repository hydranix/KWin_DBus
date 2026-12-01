var BRIDGE_SERVICE = "org.kde.kwin.Scripted";
var BRIDGE_PATH = "/Bridge";
var BRIDGE_IFACE = "org.kde.kwin.Scripted.Bridge";

// Some apps (terminals, browsers, progress indicators) rewrite their caption
// many times per second. Caption updates are coalesced per window and the
// latest value is sent when the interval ends.
var CAPTION_INTERVAL_MS = 100;

function serializeDesktops(w) {
    var arr = [];
    var ds = w.desktops;
    if (ds) {
        for (var i = 0; i < ds.length; i++) {
            arr.push({
                id: ds[i].id || "",
                name: ds[i].name || "",
                x11DesktopNumber: ds[i].x11DesktopNumber || 0
            });
        }
    }
    return arr;
}

function serializeActivities(w) {
    var arr = [];
    var acts = w.activities;
    if (acts) {
        for (var i = 0; i < acts.length; i++) arr.push(acts[i]);
    }
    return arr;
}

function bool(name) {
    return function(w) { return !!w[name]; };
}

function str(name) {
    return function(w) { return w[name] || ""; };
}

// [signal, property name reported to the bridge, value getter]
var PROPERTIES = [
    ["captionChanged", "caption", str("caption")],
    ["minimizedChanged", "minimized", bool("minimized")],
    ["fullScreenChanged", "fullScreen", bool("fullScreen")],
    ["maximizedChanged", "maximized", function(w) {
        return {
            horizontally: !!w.maximizedHorizontally,
            vertically: !!w.maximizedVertically
        };
    }],
    ["activeChanged", "active", bool("active")],
    ["keepAboveChanged", "keepAbove", bool("keepAbove")],
    ["keepBelowChanged", "keepBelow", bool("keepBelow")],
    ["shadeChanged", "shade", bool("shade")],
    ["opacityChanged", "opacity", function(w) {
        return typeof w.opacity === "number" ? w.opacity : 1.0;
    }],
    ["desktopsChanged", "desktops", serializeDesktops],
    ["activitiesChanged", "activities", serializeActivities],
    ["skipTaskbarChanged", "skipTaskbar", bool("skipTaskbar")],
    ["skipPagerChanged", "skipPager", bool("skipPager")],
    ["skipSwitcherChanged", "skipSwitcher", bool("skipSwitcher")],
    ["windowClassChanged", "resourceClass", str("resourceClass")],
    ["windowRoleChanged", "windowRole", str("windowRole")],
    ["noBorderChanged", "noBorder", bool("noBorder")],
    ["hiddenChanged", "hidden", bool("hidden")],
    ["unresponsiveChanged", "unresponsive", bool("unresponsive")],
    ["outputChanged", "output", function(w) { return w.output ? w.output.name : ""; }],
    ["desktopFileNameChanged", "desktopFileName", str("desktopFileName")],
    ["tileChanged", "tile", function(w) {
        var t = w.tile;
        return t ? {
            x: t.x || 0,
            y: t.y || 0,
            width: t.width || 0,
            height: t.height || 0
        } : null;
    }],
    ["colorSchemeChanged", "colorScheme", str("colorScheme")],
    ["decorationChanged", "decoration", bool("decoration")],
    ["closeableChanged", "closeable", bool("closeable")]
];

var states = {};          // windowId -> { window, last: { prop: json } }
var pendingCaptions = {}; // windowId -> true

var captionTimer = new QTimer();
captionTimer.singleShot = true;
captionTimer.interval = CAPTION_INTERVAL_MS;

// Send a property only if its serialized value differs from the last one
// sent for this window. Returns true if a D-Bus call was made.
function sendProperty(windowId, propertyName, getter) {
    var s = states[windowId];
    if (!s) return false;
    var json = JSON.stringify(getter(s.window));
    if (s.last[propertyName] === json) return false;
    s.last[propertyName] = json;
    callDBus(BRIDGE_SERVICE, BRIDGE_PATH, BRIDGE_IFACE,
        "NotifyWindowPropertyChanged", windowId, propertyName, json);
    return true;
}

var captionGetter = str("caption");

captionTimer.timeout.connect(function() {
    var ids = pendingCaptions;
    pendingCaptions = {};
    var sent = false;
    for (var id in ids) {
        if (sendProperty(id, "caption", captionGetter)) sent = true;
    }
    // Keep pacing while captions are still changing.
    if (sent) captionTimer.start();
});

function onCaptionChanged(windowId) {
    if (!captionTimer.active) {
        sendProperty(windowId, "caption", captionGetter);
        captionTimer.start();
        return;
    }
    pendingCaptions[windowId] = true;
}

function connectWindowSignals(w) {
    if (!w.internalId) return;
    var windowId = w.internalId.toString();
    var s = { window: w, last: {} };
    states[windowId] = s;

    PROPERTIES.forEach(function(p) {
        var signalName = p[0];
        var propertyName = p[1];
        var getter = p[2];
        var sig;
        try {
            sig = w[signalName];
        } catch (e) {
            return;
        }
        // Signal may not exist on this KWin version
        if (!sig || typeof sig.connect !== "function") return;

        // Seed with the current value so the first notification is only
        // sent if something actually changed.
        try {
            s.last[propertyName] = JSON.stringify(getter(w));
        } catch (e) {
            // leave unseeded
        }

        if (propertyName === "caption") {
            sig.connect(function() { onCaptionChanged(windowId); });
        } else {
            sig.connect(function() { sendProperty(windowId, propertyName, getter); });
        }
    });
}

// Connect signals on all existing windows
var windows = workspace.stackingOrder;
for (var i = 0; i < windows.length; i++) {
    connectWindowSignals(windows[i]);
}

// Connect signals on newly added windows
workspace.windowAdded.connect(connectWindowSignals);

// Drop state for closed windows
workspace.windowRemoved.connect(function(w) {
    if (!w.internalId) return;
    var windowId = w.internalId.toString();
    delete pendingCaptions[windowId];
    delete states[windowId];
});
