var BRIDGE_SERVICE = "org.kde.kwin.Scripted";
var BRIDGE_PATH = "/Bridge";
var BRIDGE_IFACE = "org.kde.kwin.Scripted.Bridge";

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

function windowToObject(w) {
    var g = w.frameGeometry;
    return {
        internalId: w.internalId ? w.internalId.toString() : "",
        caption: w.caption || "",
        resourceName: w.resourceName || "",
        resourceClass: w.resourceClass || "",
        windowRole: w.windowRole || "",
        desktopFileName: w.desktopFileName || "",
        pid: w.pid || 0,
        x: g ? g.x : 0,
        y: g ? g.y : 0,
        width: g ? g.width : 0,
        height: g ? g.height : 0,
        opacity: typeof w.opacity === "number" ? w.opacity : 1.0,
        active: !!w.active,
        fullScreen: !!w.fullScreen,
        fullScreenable: !!w.fullScreenable,
        minimized: !!w.minimized,
        minimizable: !!w.minimizable,
        maximizable: !!w.maximizable,
        closeable: !!w.closeable,
        moveable: !!w.moveable,
        resizeable: !!w.resizeable,
        keepAbove: !!w.keepAbove,
        keepBelow: !!w.keepBelow,
        noBorder: !!w.noBorder,
        skipTaskbar: !!w.skipTaskbar,
        skipPager: !!w.skipPager,
        skipSwitcher: !!w.skipSwitcher,
        onAllDesktops: !!w.onAllDesktops,
        shade: !!w.shade,
        normalWindow: !!w.normalWindow,
        dialog: !!w.dialog,
        dock: !!w.dock,
        toolbar: !!w.toolbar,
        menu: !!w.menu,
        splash: !!w.splash,
        utility: !!w.utility,
        notification: !!w.notification,
        specialWindow: !!w.specialWindow,
        desktopWindow: !!w.desktopWindow,
        popupWindow: !!w.popupWindow,
        transient: !!w.transient,
        modal: !!w.modal,
        managed: !!w.managed,
        hidden: !!w.hidden,
        unresponsive: !!w.unresponsive,
        windowType: w.windowType || 0,
        layer: w.layer || 0,
        stackingOrder: w.stackingOrder || 0,
        colorScheme: w.colorScheme || "",
        output: w.output ? w.output.name : "",
        desktops: serializeDesktops(w),
        activities: serializeActivities(w)
    };
}

function serializeWindow(w) {
    return w ? JSON.stringify(windowToObject(w)) : "null";
}

function sendFullWindowList() {
    var windows = workspace.stackingOrder;
    var serialized = [];
    for (var i = 0; i < windows.length; i++) {
        serialized.push(windowToObject(windows[i]));
    }
    var jsonArray = JSON.stringify(serialized);
    callDBus(BRIDGE_SERVICE, BRIDGE_PATH, BRIDGE_IFACE, "UpdateWindowList", jsonArray);
}

workspace.windowAdded.connect(function(w) {
    var json = serializeWindow(w);
    callDBus(BRIDGE_SERVICE, BRIDGE_PATH, BRIDGE_IFACE, "NotifyWindowAdded", json);
});

workspace.windowRemoved.connect(function(w) {
    var windowId = w.internalId ? w.internalId.toString() : "";
    callDBus(BRIDGE_SERVICE, BRIDGE_PATH, BRIDGE_IFACE, "NotifyWindowRemoved", windowId);
});

// Send full window list on script load
sendFullWindowList();
