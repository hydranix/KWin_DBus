#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KWIN_SCRIPTS_DIR="${HOME}/.local/share/kwin/scripts"
SYSTEMD_USER_DIR="${HOME}/.config/systemd/user"

echo "=== KWin D-Bus Bridge Installer ==="
echo ""

# --- Install bridge service ---
echo "[1/3] Installing bridge service..."
mkdir -p "${SYSTEMD_USER_DIR}"

# Update ExecStart path to actual location
BRIDGE_PATH="${SCRIPT_DIR}/bridge/kwin-dbus-bridge.py"
chmod +x "${BRIDGE_PATH}"

# Generate service file with correct path
cat > "${SYSTEMD_USER_DIR}/kwin-dbus-bridge.service" <<EOF
[Unit]
Description=KWin D-Bus Bridge Service
After=graphical-session.target
PartOf=graphical-session.target

[Service]
Type=simple
ExecStart=${BRIDGE_PATH}
Restart=on-failure
RestartSec=3

[Install]
WantedBy=graphical-session.target
EOF

systemctl --user daemon-reload
systemctl --user enable kwin-dbus-bridge.service
echo "  Bridge service installed and enabled."

# --- Install KWin scripts ---
echo ""
echo "[2/3] Installing KWin scripts..."
mkdir -p "${KWIN_SCRIPTS_DIR}"

SCRIPTS=(
    "kwin-dbus-active-window"
    "kwin-dbus-windows"
    "kwin-dbus-window-properties"
    "kwin-dbus-desktop"
    "kwin-dbus-geometry"
    "kwin-dbus-cursor"
)

for script in "${SCRIPTS[@]}"; do
    src="${SCRIPT_DIR}/scripts/${script}"
    dest="${KWIN_SCRIPTS_DIR}/${script}"
    if [ -d "${src}" ]; then
        rm -rf "${dest}"
        cp -r "${src}" "${dest}"
        echo "  Installed: ${script}"
    else
        echo "  WARNING: ${src} not found, skipping"
    fi
done

# --- Enable scripts via kwriteconfig6 ---
echo ""
echo "[3/3] Enabling KWin scripts..."

for script in "${SCRIPTS[@]}"; do
    # Enable each script in KWin config
    if command -v kwriteconfig6 &>/dev/null; then
        kwriteconfig6 --file kwinrc --group Plugins --key "${script}Enabled" true
    elif command -v kwriteconfig5 &>/dev/null; then
        kwriteconfig5 --file kwinrc --group Plugins --key "${script}Enabled" true
    else
        echo "  WARNING: kwriteconfig not found. Enable scripts manually in System Settings > Window Management > KWin Scripts"
    fi
    echo "  Enabled: ${script}"
done

# --- (Re)start services ---
# restart (not start) so an already-running bridge picks up new code.
echo ""
echo "Restarting bridge service..."
systemctl --user restart kwin-dbus-bridge.service

if command -v qdbus6 &>/dev/null; then
    QDBUS=qdbus6
elif command -v qdbus &>/dev/null; then
    QDBUS=qdbus
else
    QDBUS=""
fi

# Wait for the bridge to own its bus name before scripts push state to it.
for _ in $(seq 1 50); do
    if dbus-send --session --print-reply --dest=org.kde.kwin.Scripted \
        /Bridge org.kde.kwin.Scripted.Bridge.Ping &>/dev/null; then
        break
    fi
    sleep 0.1
done

# A restarted bridge starts empty and the scripts only send their full state
# when they load, so reload them. This also picks up updated script code.
echo ""
echo "Reloading KWin scripts..."
if [ -n "${QDBUS}" ] && ${QDBUS} org.kde.KWin /Scripting &>/dev/null; then
    for script in "${SCRIPTS[@]}"; do
        ${QDBUS} org.kde.KWin /Scripting org.kde.kwin.Scripting.unloadScript "${script}" &>/dev/null || true
    done
    for script in "${SCRIPTS[@]}"; do
        main="${KWIN_SCRIPTS_DIR}/${script}/contents/code/main.js"
        [ -f "${main}" ] || continue
        ${QDBUS} org.kde.KWin /Scripting org.kde.kwin.Scripting.loadScript "${main}" "${script}" &>/dev/null || true
    done
    # loadScript only queues scripts; start() runs them.
    ${QDBUS} org.kde.KWin /Scripting org.kde.kwin.Scripting.start &>/dev/null || true
    for script in "${SCRIPTS[@]}"; do
        loaded=$(${QDBUS} org.kde.KWin /Scripting org.kde.kwin.Scripting.isScriptLoaded "${script}" 2>/dev/null || echo false)
        echo "  ${script}: $([ "${loaded}" = "true" ] && echo loaded || echo "NOT loaded")"
    done
else
    echo "  KWin not reachable over D-Bus; scripts will load on next login (or restart KWin)"
fi

echo ""
echo "=== Installation complete ==="
echo ""
echo "The bridge is running at: org.kde.kwin.Scripted"
echo "Test with: dbus-send --session --print-reply --dest=org.kde.kwin.Scripted /Bridge org.kde.kwin.Scripted.Bridge.Ping"
echo ""
echo "To selectively disable scripts, use System Settings > Window Management > KWin Scripts"
