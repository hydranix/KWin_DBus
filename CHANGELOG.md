# Changelog

## [Unreleased]

### Fixed

- `install.sh` now restarts the bridge (instead of `start`, which left an already-running bridge on old code) and reloads the KWin scripts so the restarted bridge is repopulated and updated scripts take effect without logging out.
- When focus went to no window, the bridge rejected the `null` update and `/ActiveWindow Get()` kept returning the previously active window. It now returns `{}` and emits `Changed("{}")`.

### Performance

- Bridge caches serialized JSON for `GetAll`, active window and desktop queries; caches are rebuilt only after a change.
- Bridge drops no-op property, geometry and cursor updates instead of re-emitting identical signals.
- Cursor script throttles by time (~30 Hz) instead of every 3rd event, so load no longer scales with mouse polling rate; identical positions are skipped.
- Geometry script throttles updates during interactive move/resize (~30 Hz, final geometry always sent) and skips unchanged geometry.
- Window list no longer stringifies, parses and re-stringifies each window.
- Desktop switches no longer resend the full desktop list.
- Cursor and geometry scripts use a `QTimer`-based trailing throttle, so the final cursor position / window geometry is always delivered (the previous leading-edge throttle could drop it).
- Geometry script coalesces all geometry changes (not just interactive move/resize) through one shared timer, and frees per-window state on close.
- Window properties script skips unchanged values before calling D-Bus, coalesces rapid caption changes (~10 Hz), caches window ids, and is table-driven.
- Active window script skips re-sending an unchanged window.

## [1.0.0] - 2026-02-28

### Initial Release

- **Python bridge service** (`bridge/kwin-dbus-bridge.py`) that registers `org.kde.kwin.Scripted` on the D-Bus session bus, caches all state, serves queries, and re-emits signals to external consumers.
- **Modular KWin scripts** — enable only the features you need:
  - `kwin-dbus-active-window` — tracks active window changes
  - `kwin-dbus-windows` — maintains full window list with add/remove lifecycle events
  - `kwin-dbus-window-properties` — tracks 25+ property changes per window
  - `kwin-dbus-desktop` — tracks virtual desktop and activity changes
  - `kwin-dbus-geometry` — tracks window geometry changes (move/resize)
  - `kwin-dbus-cursor` — tracks cursor position (throttled)
- **`install.sh`** — installs the bridge as a systemd user service, copies KWin scripts, enables them in KWin config, and starts everything.
- **`uninstall.sh`** — cleanly removes all installed components.
- **D-Bus API** exposed on `org.kde.kwin.Scripted`:
  - `/ActiveWindow` — `Get()` method and `Changed(json)` signal
  - `/Windows` — `GetAll()`, `GetById()`, `QueryByName()`, `QueryByClass()`, `QueryByPid()` methods; `Added(json)` and `Removed(id)` signals
  - `/Properties` — `Get(id)` method and `Changed(id, property, value)` signal
  - `/Desktop` — `GetCurrent()`, `GetAll()`, `GetCurrentActivity()` methods; `Changed(json)` and `ActivityChanged(id)` signals
  - `/Geometry` — `Get(id)` method and `Changed(id, json)` signal
  - `/Cursor` — `GetPosition()` method and `Moved(x, y)` signal
  - `/Bridge` — internal push interface used by KWin scripts
- Requires KDE Plasma 6 (KWin 6.x), Python 3 with `dbus-python` and `PyGObject`, and `systemd`.
