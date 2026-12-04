// SPDX-License-Identifier: GPL-2.0
import Foundation
import os
import UIKit
import WebKit

/// The web view's content process can be ended by iOS (memory on a small iPhone) or crash: the web view then turns pure
/// white and nothing answers. Capacitor's own handler resets its bridge and reloads the page; this proxy sits in front of it,
/// writes a native crash report first (CrashReporter: the next launch offers it, the diver sends it or not) and then lets
/// Capacitor's handler do its work. Every other navigation message goes straight to Capacitor's handler.
final class WebContentWatch: NSObject, WKNavigationDelegate {
    private let target: WKNavigationDelegate
    private var memoryWarnings = 0
    private var lastWarning: Date?
    private var observer: NSObjectProtocol?

    /// Puts the watch in front of the web view's navigation delegate (once). The web view keeps its delegate weakly: the caller keeps the watch.
    static func install(on webView: WKWebView?) -> WebContentWatch? {
        guard let webView, let target = webView.navigationDelegate, !(target is WebContentWatch) else { return nil }
        let watch = WebContentWatch(target: target)
        webView.navigationDelegate = watch
        return watch
    }

    private init(target: WKNavigationDelegate) {
        self.target = target
        super.init()
        observer = NotificationCenter.default.addObserver(forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: .main) { [weak self] _ in
            self?.memoryWarnings += 1
            self?.lastWarning = Date()
        }
    }

    deinit {
        if let observer { NotificationCenter.default.removeObserver(observer) }
    }

    /// What the report says about the memory: the warnings since launch and what the app may still use.
    func memoryNote() -> String {
        var note = "memory warnings since launch: \(memoryWarnings)"
        if let lastWarning { note += ", last \(Int(Date().timeIntervalSince(lastWarning))) s ago" }
        note += ", available \(os_proc_available_memory() / 1_048_576) MB of \(ProcessInfo.processInfo.physicalMemory / 1_048_576) MB"
        return note
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        CrashReporter.write(message: "WebContent process terminated", stack: memoryNote())
        target.webViewWebContentProcessDidTerminate?(webView)
    }

    // Everything else is Capacitor's handler's.
    override func responds(to selector: Selector!) -> Bool {
        super.responds(to: selector) || target.responds(to: selector)
    }

    override func forwardingTarget(for selector: Selector!) -> Any? {
        target.responds(to: selector) ? target : super.forwardingTarget(for: selector)
    }
}
