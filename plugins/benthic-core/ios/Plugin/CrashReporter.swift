// SPDX-License-Identifier: GPL-2.0
import Foundation
import UIKit
import os

/// Error reports (task #102), counterpart of CrashReporter.kt: an uncaught Objective-C exception is written to a file in
/// the app's private storage; at the next launch the web layer reads it (pendingCrashReport) and sends it only with the
/// diver's consent, else forgets it (task 2026-12-06-528); clearCrashReport deletes it. Swift runtime traps and native C++ crashes (signals)
/// are not captured. Nothing leaves the device from here.
enum CrashReporter {
    private static let maxStack = 12000
    private static var previous: (@convention(c) (NSException) -> Void)?

    private static var fileURL: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return base.appendingPathComponent("crash-report.json")
    }

    static func install() {
        previous = NSGetUncaughtExceptionHandler()
        NSSetUncaughtExceptionHandler { exception in
            CrashReporter.write(exception)
            CrashReporter.previous?(exception)
        }
    }

    private static func write(_ exception: NSException) {
        write(message: "\(exception.name.rawValue): \(exception.reason ?? "")",
              stack: String(exception.callStackSymbols.joined(separator: "\n").prefix(maxStack)))
    }

    /// A failure that is not an exception (the web view's content process ended): the report file gets this message and stack.
    static func write(message: String, stack: String) {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let report: [String: String] = [
            "occurredAt": formatter.string(from: Date()),
            "osVersion": "iOS \(UIDevice.current.systemVersion)",
            "device": UIDevice.current.model,
            "message": message,
            "stack": stack,
        ]
        guard let data = try? JSONSerialization.data(withJSONObject: report) else { return }
        try? FileManager.default.createDirectory(at: fileURL.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? data.write(to: fileURL)
    }

    /// The saved crash as JSON text, or an empty string.
    static func pending() -> String {
        guard let data = try? Data(contentsOf: fileURL) else { return "" }
        return String(data: data, encoding: .utf8) ?? ""
    }

    static func clear() {
        try? FileManager.default.removeItem(at: fileURL)
    }

    /// What an error report says of the device (task 2026-12-06-528): free and total memory, free space where the app keeps
    /// its data (bytes), and when the app was installed (the creation date of its Documents folder, made at installation).
    /// A value the system does not give is left out.
    static func deviceInfo() -> [String: Any] {
        var info: [String: Any] = ["memoryTotal": Double(ProcessInfo.processInfo.physicalMemory)]
        let available = os_proc_available_memory()
        if available > 0 { info["memoryFree"] = Double(available) }
        let home = URL(fileURLWithPath: NSHomeDirectory())
        if let values = try? home.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey]),
           let free = values.volumeAvailableCapacityForImportantUsage {
            info["storageFree"] = Double(free)
        }
        if let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first,
           let created = (try? FileManager.default.attributesOfItem(atPath: documents.path))?[.creationDate] as? Date {
            info["installedAt"] = (created.timeIntervalSince1970 * 1000).rounded()
        }
        return info
    }
}
