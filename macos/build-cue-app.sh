#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_NAME="Cue"
APP_BUNDLE="$SCRIPT_DIR/build/$APP_NAME.app"
CONTENTS="$APP_BUNDLE/Contents"
MACOS_DIR="$CONTENTS/MacOS"

rm -rf "$APP_BUNDLE"
mkdir -p "$MACOS_DIR"

echo "Compiling native macOS floating HUD ($APP_NAME.app)..."
mkdir -p /tmp/cue-swift-cache
swiftc \
  -O \
  -parse-as-library \
  -module-cache-path /tmp/cue-swift-cache \
  -framework AppKit \
  -framework WebKit \
  -framework AVFoundation \
  -framework Speech \
  -framework ScreenCaptureKit \
  "$SCRIPT_DIR/CueApp.swift" \
  -o "$MACOS_DIR/$APP_NAME"

cat > "$CONTENTS/Info.plist" << 'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>en</string>
  <key>CFBundleExecutable</key>
  <string>Cue</string>
  <key>CFBundleIdentifier</key>
  <string>dev.openui.cue</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>Cue</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>CFBundleVersion</key>
  <string>1</string>
  <key>LSUIElement</key>
  <true/>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSMicrophoneUsageDescription</key>
  <string>Cue listens hands-free to live call audio to stream interactive OpenUI tools on demand.</string>
  <key>NSSpeechRecognitionUsageDescription</key>
  <string>Cue uses on-device macOS Speech Recognition to trigger floating OpenUI tools without typing.</string>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsLocalNetworking</key>
    <true/>
  </dict>
</dict>
</plist>
EOF

codesign --force --deep --sign - "$APP_BUNDLE"
codesign --verify --deep --strict "$APP_BUNDLE"

echo "Built & signed: $APP_BUNDLE"
ls -lh "$MACOS_DIR/$APP_NAME"
