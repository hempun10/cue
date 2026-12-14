import AppKit
import AVFoundation
import Foundation
import ScreenCaptureKit
import Speech
import WebKit

// MARK: - Smart Non-Activating Floating HUD Panel
final class CuePanel: NSPanel {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { false }

    init(contentRect: NSRect) {
        super.init(
            contentRect: contentRect,
            styleMask: [.borderless, .nonactivatingPanel, .resizable],
            backing: .buffered,
            defer: false
        )
        self.level = .floating
        self.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
        self.becomesKeyOnlyIfNeeded = true
        self.isFloatingPanel = true
        self.isOpaque = false
        self.backgroundColor = .clear
        self.hasShadow = true
        self.isMovableByWindowBackground = false
        self.minSize = NSSize(width: 360, height: 520)
    }
}

// MARK: - Dedicated Top Drag Strip (prevents slider drags inside WKWebView from moving the window)
final class DragBarView: NSView {
    override func mouseDown(with event: NSEvent) {
        window?.performDrag(with: event)
    }
}

// MARK: - Native Speech Recognizer Service
final class NativeSpeechController: @unchecked Sendable {
    private let audioEngine = AVAudioEngine()
    private var recognitionRequest: SFSpeechAudioBufferRecognitionRequest?
    private var recognitionTask: SFSpeechRecognitionTask?
    private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "en-US"))
    private(set) var isListening = false

    func start(onEvent: @escaping @MainActor (String, Bool) -> Void, onError: @escaping @MainActor (String) -> Void) {
        SFSpeechRecognizer.requestAuthorization { [weak self] authStatus in
            guard let self else { return }
            guard authStatus == .authorized else {
                Task { @MainActor in onError("Speech permission denied — enable in System Settings > Privacy > Speech Recognition.") }
                return
            }
            Task { @MainActor in
                self.beginCapture(onEvent: onEvent, onError: onError)
            }
        }
    }

    @MainActor
    private func beginCapture(onEvent: @escaping @MainActor (String, Bool) -> Void, onError: @escaping @MainActor (String) -> Void) {
        stop()
        guard let recognizer, recognizer.isAvailable else {
            onError("macOS Speech Recognizer unavailable right now.")
            return
        }

        let request = SFSpeechAudioBufferRecognitionRequest()
        request.shouldReportPartialResults = true
        self.recognitionRequest = request

        let inputNode = audioEngine.inputNode
        let format = inputNode.outputFormat(forBus: 0)
        inputNode.removeTap(onBus: 0)
        inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
            request.append(buffer)
        }

        audioEngine.prepare()
        do {
            try audioEngine.start()
            isListening = true
        } catch {
            onError("Microphone failed to start: \(error.localizedDescription)")
            return
        }

        recognitionTask = recognizer.recognitionTask(with: request) { [weak self] result, error in
            if let result {
                let text = result.bestTranscription.formattedString
                let isFinal = result.isFinal
                Task { @MainActor in onEvent(text, isFinal) }
            }
            if error != nil {
                Task { @MainActor in self?.stop() }
            }
        }
    }

    @MainActor
    func stop() {
        if audioEngine.isRunning {
            audioEngine.stop()
            audioEngine.inputNode.removeTap(onBus: 0)
        }
        recognitionRequest?.endAudio()
        recognitionRequest = nil
        recognitionTask?.cancel()
        recognitionTask = nil
        isListening = false
    }
}

// MARK: - Main macOS App Delegate
@MainActor
final class CueAppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKUIDelegate {
    private var panel: CuePanel!
    private var webView: WKWebView!
    private var statusItem: NSStatusItem!
    private let speech = NativeSpeechController()
    private let defaultUrlKey = "CueServerURL"

    private var currentServerURL: String {
        if let idx = CommandLine.arguments.firstIndex(of: "--url"), idx + 1 < CommandLine.arguments.count {
            return CommandLine.arguments[idx + 1]
        }
        if let env = ProcessInfo.processInfo.environment["CUE_URL"], !env.isEmpty {
            return env
        }
        return UserDefaults.standard.string(forKey: defaultUrlKey) ?? "http://localhost:3015"
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)
        setupMenuBar()
        setupFloatingPanel()
        loadConfiguredURL()
        panel.orderFrontRegardless()
    }

    private func setupMenuBar() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let button = statusItem.button {
            button.title = "● Cue"
            button.font = NSFont.monospacedSystemFont(ofSize: 12, weight: .semibold)
        }

        let menu = NSMenu()
        menu.addItem(NSMenuItem(title: "Show / Hide Cue HUD", action: #selector(togglePanel), keyEquivalent: "c"))
        menu.addItem(NSMenuItem(title: "Snap Screen Behind Cue", action: #selector(menuCaptureScreen), keyEquivalent: "s"))
        menu.addItem(NSMenuItem.separator())
        menu.addItem(NSMenuItem(title: "Use Local Dev (localhost:3015)", action: #selector(useLocalURL), keyEquivalent: ""))
        menu.addItem(NSMenuItem(title: "Set Custom Server URL...", action: #selector(promptCustomURL), keyEquivalent: ""))
        menu.addItem(NSMenuItem.separator())
        menu.addItem(NSMenuItem(title: "Quit Cue", action: #selector(quitApp), keyEquivalent: "q"))
        statusItem.menu = menu
    }

    private func setupFloatingPanel() {
        let screenFrame = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        let width: CGFloat = 628
        let height: CGFloat = min(640, screenFrame.height - 80)
        let rect = NSRect(
            x: screenFrame.midX - width / 2,
            y: screenFrame.maxY - height - 18,
            width: width,
            height: height
        )

        panel = CuePanel(contentRect: rect)

        // Translucent macOS HUD vibrancy container
        let effectView = NSVisualEffectView(frame: NSRect(origin: .zero, size: rect.size))
        effectView.material = .hudWindow
        effectView.blendingMode = .behindWindow
        effectView.state = .active
        effectView.wantsLayer = true
        effectView.layer?.cornerRadius = 16
        effectView.layer?.masksToBounds = true
        effectView.layer?.borderWidth = 1
        effectView.layer?.borderColor = NSColor.white.withAlphaComponent(0.14).cgColor
        effectView.autoresizingMask = [.width, .height]

        // 28px native drag strip at top
        let dragHeight: CGFloat = 28
        let dragBar = DragBarView(frame: NSRect(x: 0, y: rect.height - dragHeight, width: rect.width, height: dragHeight))
        dragBar.autoresizingMask = [.width, .minYMargin]
        dragBar.wantsLayer = true
        dragBar.layer?.backgroundColor = NSColor(calibratedRed: 0.06, green: 0.065, blue: 0.085, alpha: 0.94).cgColor

        let gripLabel = NSTextField(labelWithString: "⋮⋮  CUE FLOATING SIDECAR")
        gripLabel.font = NSFont.monospacedSystemFont(ofSize: 10, weight: .semibold)
        gripLabel.textColor = NSColor.white.withAlphaComponent(0.55)
        gripLabel.frame = NSRect(x: 12, y: 6, width: 220, height: 16)
        dragBar.addSubview(gripLabel)

        let closeBtn = NSButton(title: "Hide", target: self, action: #selector(togglePanel))
        closeBtn.bezelStyle = .inline
        closeBtn.font = NSFont.systemFont(ofSize: 10.5, weight: .medium)
        closeBtn.frame = NSRect(x: rect.width - 54, y: 4, width: 44, height: 20)
        closeBtn.autoresizingMask = [.minXMargin]
        dragBar.addSubview(closeBtn)

        // Configure WKWebView + Two-Way JS Bridge
        let config = WKWebViewConfiguration()
        config.userContentController.add(self, name: "cueNative")
        let bootScript = WKUserScript(
            source: "window.__CUE_NATIVE__ = { version: '1.0', platform: 'macos' };",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        config.userContentController.addUserScript(bootScript)

        webView = WKWebView(frame: NSRect(x: 0, y: 0, width: rect.width, height: rect.height - dragHeight), configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.setValue(false, forKey: "drawsBackground")
        webView.uiDelegate = self

        effectView.addSubview(webView)
        effectView.addSubview(dragBar)
        panel.contentView = effectView
    }

    private func loadConfiguredURL() {
        guard let url = URL(string: currentServerURL) else { return }
        webView.load(URLRequest(url: url))
    }

    // Auto-grant microphone capture inside WKWebView when requested
    func webView(
        _ webView: WKWebView,
        requestMediaCapturePermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType,
        decisionHandler: @escaping @MainActor (WKPermissionDecision) -> Void
    ) {
        decisionHandler(.grant)
    }

    // Receive JS -> Swift bridge messages
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let dict = message.body as? [String: Any], let cmd = dict["cmd"] as? String else { return }
        switch cmd {
        case "startSpeech":
            speech.start(
                onEvent: { [weak self] text, isFinal in
                    self?.dispatchToWeb(["type": "transcript", "text": text, "isFinal": isFinal])
                },
                onError: { [weak self] errMsg in
                    self?.dispatchToWeb(["type": "error", "message": errMsg])
                    self?.dispatchToWeb(["type": "status", "status": "stopped"])
                }
            )
            dispatchToWeb(["type": "status", "status": "listening"])
        case "stopSpeech":
            speech.stop()
            dispatchToWeb(["type": "status", "status": "stopped"])
        case "captureScreen":
            Task { await capturePrimaryScreenExcludingCue() }
        case "copyText":
            if let text = dict["text"] as? String {
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(text, forType: .string)
            }
        case "hidePanel":
            panel.orderOut(nil)
        default:
            break
        }
    }

    private func dispatchToWeb(_ payload: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: payload),
              let json = String(data: data, encoding: .utf8) else { return }
        webView.evaluateJavaScript("window.__cueNativeEvent && window.__cueNativeEvent(\(json));")
    }

    // Capture screen behind Cue excluding Cue.app's own floating window using ScreenCaptureKit
    private func capturePrimaryScreenExcludingCue() async {
        do {
            let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
            guard let display = content.displays.first else {
                dispatchToWeb(["type": "error", "message": "No active display found for screen glance."])
                return
            }
            let ownBundle = Bundle.main.bundleIdentifier ?? "dev.openui.cue"
            let excluded = content.windows.filter { $0.owningApplication?.bundleIdentifier == ownBundle }
            let filter = SCContentFilter(display: display, excludingWindows: excluded)
            let cfg = SCStreamConfiguration()
            let scale = min(1.0, 960.0 / Double(max(1, display.width)))
            cfg.width = Int(Double(display.width) * scale)
            cfg.height = Int(Double(display.height) * scale)

            let cgImage = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: cfg)
            let rep = NSBitmapImageRep(cgImage: cgImage)
            guard let jpeg = rep.representation(using: .jpeg, properties: [.compressionFactor: 0.8]) else { return }
            let b64 = "data:image/jpeg;base64," + jpeg.base64EncodedString()
            dispatchToWeb(["type": "screen", "dataUrl": b64])
        } catch {
            dispatchToWeb([
                "type": "error",
                "message": "Enable Screen Recording permission for Cue in System Settings > Privacy & Security."
            ])
        }
    }

    @objc private func togglePanel() {
        if panel.isVisible {
            panel.orderOut(nil)
        } else {
            panel.orderFrontRegardless()
        }
    }

    @objc private func menuCaptureScreen() {
        Task { await capturePrimaryScreenExcludingCue() }
    }

    @objc private func useLocalURL() {
        UserDefaults.standard.set("http://localhost:3015", forKey: defaultUrlKey)
        loadConfiguredURL()
    }

    @objc private func promptCustomURL() {
        let alert = NSAlert()
        alert.messageText = "Set Cue Server URL"
        alert.informativeText = "Enter your local dev or deployed Vercel URL:"
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 300, height: 24))
        field.stringValue = currentServerURL
        alert.accessoryView = field
        alert.addButton(withTitle: "Connect")
        alert.addButton(withTitle: "Cancel")
        NSApp.activate(ignoringOtherApps: true)
        if alert.runModal() == .alertFirstButtonReturn {
            let urlStr = field.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
            if !urlStr.isEmpty {
                UserDefaults.standard.set(urlStr, forKey: defaultUrlKey)
                loadConfiguredURL()
            }
        }
    }

    @objc private func quitApp() {
        speech.stop()
        NSApp.terminate(nil)
    }
}

// MARK: - Entrypoint
@main
struct CueEntrypoint {
    @MainActor
    static func main() {
        let app = NSApplication.shared
        let delegate = CueAppDelegate()
        app.delegate = delegate
        app.run()
    }
}
