// SPDX-License-Identifier: GPL-2.0
import AVFoundation
import Capacitor
import Foundation
import Network
import StoreKit
import UIKit
import WebKit

/// A call to reject with a given code (the JavaScript branches on the codes).
struct Failure: Error {
    let code: String
    let message: String

    init(_ code: String, _ message: String? = nil) {
        self.code = code
        self.message = message ?? code
    }
}

/// The iOS side of the plugin whose contract is Benthic's core-api.js, under
/// the same name as the Android one.
@objc(BenthicCorePlugin)
public class BenthicCorePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BenthicCorePlugin"
    public let jsName = "BenthicCore"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "importSample", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "healthDives", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listDives", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getDive", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "plannerSetup", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "planDive", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getPrefs", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPrefs", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cylinderTypes", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "weightTypes", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "configureCloud", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "probeCloud", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listCloudDives", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "alphaCache", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "history", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pendingChanges", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "signOut", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "deleteAccount", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "createAccount", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "gitCheck", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bgitClone", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bgitPull", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bgitCommit", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bgitPush", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bgitStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bgitUnpushed", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bgitHead", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bgitListFiles", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bgitWrite", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bgitRead", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bgitDiff", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bgitDeletedPaths", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bgitFiles", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bgitRemove", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bgitCancel", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "gitConfig", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "serverSessionSave", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "serverSessionInfo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "serverSessionAccess", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "serverSessionClear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pushStreamOpen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pushStreamClose", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "devResetApp", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "dataKeyRead", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "dataKeyWrite", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "gitConnect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "resendCode", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "verifyPin", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "divelogsDownload", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "divelogsCheck", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stageImport", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "importCount", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "discardImport", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "createIcloudLogbook", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "createLog", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "editDive", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getTrip", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "tripAction", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "undo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "syncChanges", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listLoadedDives", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveLocal", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "toolQuery", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "siteQuery", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "filterQuery", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "createDive", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "placesSearch", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pendingCrashReport", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearCrashReport", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reportDeviceInfo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "networkStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "contrastLevel", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelConflictResolution", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "diveComputers", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "diveComputerAction", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listPlans", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "savePlan", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "deleteDive", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "renumberDives", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "mergeDives", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "mergeNotedDives", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "editDives", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "shiftTime", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "benthicIds", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "importDives", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "importCsv", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "importDivesFiles", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "deviceLog", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "filterPresets", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "syncConflicts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "resolveConflicts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "statsQuery", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "siteAction", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bluetoothStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestBluetoothPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "enableBluetooth", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openAppSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "permissionStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestAppPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "currentPosition", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "gaugeCamera", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "qrScan", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scanDocument", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "appleSignIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "googleSignIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "storeProducts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "storePurchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "storeFinish", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "storeSync", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "storeUnfinished", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "keepScreenAwake", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "captureScreen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "statusBarStyle", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "gestureExclusion", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "installSource", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestReview", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openStorePage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "contentShown", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readSharedFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stageSharedFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelStage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readFileChunk", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "mediaAdopt", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "mediaPutBytes", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "mediaStat", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "mediaUpload", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "mediaDownload", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "mediaDelete", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "assembleFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startBluetoothScan", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopBluetoothScan", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bluetoothModels", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "downloadDives", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "downloadPartial", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelDownload", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "writeShareFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "grantShareFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveVisibleFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveFileAs", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "savePhoto", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "deleteSavedPhoto", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "exportDives", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "htmlToPdf", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openNotificationSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pushAvailable", returnType: CAPPluginReturnPromise),
    ]

    /// The core is not reentrant: only this queue calls it.
    private let coreQueue = DispatchQueue(label: "app.benthicdivelog.core")
    /// Network only (probeCloud, gitCheck): runs while the core queue loads the log.
    private let networkQueue = DispatchQueue(label: "app.benthicdivelog.core.network")
    /// Released once the core and the certificates are set up.
    private let setupDone = DispatchGroup()

    private let resources = Bundle(for: BenthicCorePlugin.self)

    private let home: URL = {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }()

    private let cacheDir: URL = {
        let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }()

    private var repoDir: URL { home.appendingPathComponent("carnet") }
    private var repo: String { repoDir.path + "[main]" }

    private let credentials = CredentialStore()
    private let gitStore = GitRemoteStore()
    /// The Benthic server's session (release edition).
    private let serverStore = ServerSessionStore()

    /// An account being created or signed in to whose logbook does not exist yet:
    /// in memory only, stored once its logbook is created. Core queue only.
    private var pendingAccount: (email: String, password: String)?

    private let bluetoothState = BluetoothState()
    /// The position buttons (task 2026-12-26-679): created on the main thread, at the first use.
    private lazy var deviceLocation = DeviceLocation()
    private let stateLock = NSLock()
    private var scan: ODBluetoothScan?
    /// Main thread only.
    private var pdfRenderers: [HtmlPdfRenderer] = []

    private let importPrefix = "import-"
    /// In front of Capacitor's navigation delegate: records the end of the web view's content process (WebContentWatch).
    private var webContentWatch: WebContentWatch?

    override public func load() {
        CrashReporter.install()
        // The App Store's transactions (StorePurchases): listened to from the launch on, each one handed to the app,
        // which sends it to the Benthic server. Kept for a listener that attaches later.
        if #available(iOS 15.0, *) {
            Task { [weak self] in
                await StorePurchases.shared.listen { info in
                    self?.notifyListeners("storeTransaction", data: info.dictionary, retainUntilConsumed: true)
                }
            }
        }
        // The regions of the removed offline maps: their files go.
        DispatchQueue.global(qos: .utility).async { LegacyOfflineMaps.remove() }
        DispatchQueue.main.async { [weak self] in
            self?.webContentWatch = WebContentWatch.install(on: self?.webView)
            LaunchCover.show(over: self?.bridge?.viewController?.view, webView: self?.webView,
                             viewProvider: { [weak self] in self?.bridge?.viewController?.view })
        }
        setupDone.enter()
        coreQueue.async { [self] in
            defer { setupDone.leave() }
            do {
                try BenthicNative.initialize(withHome: home.path)
            } catch {
                CAPLog.print("Benthic: cannot start the core: \(error.localizedDescription)")
            }
            // The messages of the cloud log's git work, while it syncs.
            BenthicNative.setSyncProgress { [weak self] message in
                self?.notifyListeners("syncProgress", data: ["message": message])
            }
            // The pieces of a big file the core reads for an import.
            BenthicNative.setImportProgress { [weak self] done, total in
                self?.notifyListeners("importProgress", data: ["done": done, "total": total])
            }
            // iOS cannot export its trust store: the Mozilla bundle ships with the plugin.
            if let certificates = resources.path(forResource: "cacert", ofType: "pem") {
                if !BenthicNative.setCaFile(certificates) {
                    CAPLog.print("Benthic: certificate authorities rejected by libgit2")
                }
            } else {
                CAPLog.print("Benthic: cacert.pem is missing from the plugin's resources")
            }
            if let root = resources.resourcePath {
                BenthicNative.setXsltDir(root + "/xslt")
            }
        }
    }

    // MARK: - Helpers

    private func reject(_ call: CAPPluginCall, _ error: Error) {
        if let failure = error as? Failure {
            call.reject(failure.message, failure.code)
        } else {
            // The core's error text, "CODE: details"; the JavaScript reads the code in it.
            call.reject(error.localizedDescription, "CORE_ERROR")
        }
    }

    /// `afterSetup` false: the call neither reaches the network nor needs the
    /// stylesheets (the core's own set-up is always done first on this queue).
    private func onCoreThread(_ call: CAPPluginCall, afterSetup: Bool = true, _ block: @escaping () throws -> Void) {
        coreQueue.async { [self] in
            if afterSetup { setupDone.wait() }
            do {
                try block()
            } catch {
                reject(call, error)
            }
        }
    }

    private func onNetworkThread(_ call: CAPPluginCall, _ block: @escaping () throws -> Void) {
        networkQueue.async { [self] in
            setupDone.wait()
            do {
                try block()
            } catch {
                reject(call, error)
            }
        }
    }

    private func jsonText(_ object: JSObject) -> String? {
        guard let data = try? JSONSerialization.data(withJSONObject: object) else { return nil }
        return String(data: data, encoding: .utf8)
    }

    private func parseObject(_ json: String) -> [String: Any] {
        guard let any = try? JSONSerialization.jsonObject(with: Data(json.utf8)),
              let object = any as? [String: Any]
        else { return [:] }
        return object
    }

    private func resolveObject(_ call: CAPPluginCall, _ json: String) {
        call.resolve(JSTypes.coerceDictionaryToJSObject(parseObject(json)) ?? [:])
    }

    private func numbers(_ values: [Int]) -> [NSNumber] {
        values.map { NSNumber(value: $0) }
    }

    private func intList(_ call: CAPPluginCall, _ key: String) -> [Int]? {
        guard let array = call.options[key] as? [Any] else { return nil }
        return array.compactMap { ($0 as? NSNumber)?.intValue }
    }

    /// A site uuid is an unsigned 32-bit number: read any number.
    private func int64(_ call: CAPPluginCall, _ key: String) -> Int64 {
        (call.options[key] as? NSNumber)?.int64Value ?? 0
    }

    /// The five strings per rule that the native side takes: type, string mode,
    /// range mode, negate ("1" or "0"), data.
    private func flatRules(_ call: CAPPluginCall) -> [String] {
        guard let rules = call.options["rules"] as? [[String: Any]] else { return [] }
        var flat: [String] = []
        for rule in rules {
            flat.append(rule["type"] as? String ?? "")
            flat.append(rule["stringMode"] as? String ?? "")
            flat.append(rule["rangeMode"] as? String ?? "")
            flat.append((rule["negate"] as? Bool) == true ? "1" : "0")
            flat.append(rule["data"] as? String ?? "")
        }
        return flat
    }

    private func timestamp() -> Int {
        Int(Date().timeIntervalSince1970 * 1000)
    }

    private var shareDir: URL {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("share")
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    /// The cloud-test.env file of the home directory, as on Android: the one account
    /// the cloud write lock lets write. Without the file, no cloud account can be written.
    private func readTestEmail() -> String {
        let prefix = "BENTHIC_CLOUD_TEST_EMAIL="
        guard let text = try? String(contentsOf: home.appendingPathComponent("cloud-test.env"), encoding: .utf8) else { return "" }
        for line in text.split(whereSeparator: { $0.isNewline }) {
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            if trimmed.hasPrefix(prefix) { return String(trimmed.dropFirst(prefix.count)) }
        }
        return ""
    }

    /// After a failed sign-in: the account of this device again, if any.
    private func configureStoredAccount() {
        let stored = credentials.read()
        _ = try? BenthicNative.cloudConfigure(email: stored?.email ?? "", password: stored?.password ?? "")
    }

    /// Downloads waiting for the account's first logbook (app cache, deleted after use).
    private func stagedImport(_ path: String) -> URL? {
        let file = URL(fileURLWithPath: path)
        let parent = file.deletingLastPathComponent().resolvingSymlinksInPath().path
        guard parent == cacheDir.resolvingSymlinksInPath().path, file.lastPathComponent.hasPrefix(importPrefix) else {
            return nil
        }
        return file
    }

    // MARK: - Logbook

    @objc func importSample(_ call: CAPPluginCall) {
        onCoreThread(call) { [self] in
            guard let sample = resources.path(forResource: "SampleDivesV2", ofType: "ssrf") else {
                call.reject("Sample log not found", "FAILED")
                return
            }
            var error: NSError?
            let count = BenthicNative.importFile(sample, repo: repo, error: &error)
            if let error { throw error }
            call.resolve(["count": count])
        }
    }

    /// The core's JSON goes through as a string and is parsed once, in JavaScript.
    @objc func listDives(_ call: CAPPluginCall) {
        onCoreThread(call) { [self] in
            let exists = BenthicNative.logExists(repo)
            let json = exists ? try BenthicNative.listDives(repo) : "[]"
            call.resolve(["exists": exists, "json": json])
        }
    }

    @objc func getDive(_ call: CAPPluginCall) {
        guard let id = call.getInt("id") else {
            call.reject("Missing dive id", "BAD_ARGUMENT")
            return
        }
        onCoreThread(call) { [self] in
            // The text as the core wrote it, parsed in JavaScript (parsing it here was most of the call: start-up measures, 27 November 2026).
            call.resolve(["json": try BenthicNative.getDive(id)])
        }
    }

    @objc func plannerSetup(_ call: CAPPluginCall) {
        onCoreThread(call) {
            call.resolve(["json": BenthicNative.plannerSetup()])
        }
    }

    @objc func planDive(_ call: CAPPluginCall) {
        guard let request = call.getObject("request"), let text = jsonText(request) else {
            call.reject("Missing plan request", "BAD_ARGUMENT")
            return
        }
        onCoreThread(call) {
            call.resolve(["json": try BenthicNative.planDive(text)])
        }
    }

    @objc func getPrefs(_ call: CAPPluginCall) {
        onCoreThread(call, afterSetup: false) {
            call.resolve(["json": BenthicNative.getPrefs()])
        }
    }

    @objc func setPrefs(_ call: CAPPluginCall) {
        guard let changes = call.getObject("changes"), let text = jsonText(changes) else {
            call.reject("Missing changes", "BAD_ARGUMENT")
            return
        }
        onCoreThread(call, afterSetup: false) {
            try BenthicNative.setPrefs(text)
            call.resolve()
        }
    }

    @objc func cylinderTypes(_ call: CAPPluginCall) {
        let action = call.getString("action") ?? ""
        let name = call.getString("name") ?? ""
        let value = call.getString("value") ?? ""
        let ml = call.getInt("ml") ?? 0
        let mbar = call.getInt("mbar") ?? 0
        onCoreThread(call, afterSetup: false) {
            let json = try BenthicNative.cylinderTypes(action: action, name: name, value: value, ml: ml, mbar: mbar)
            call.resolve(["json": json])
        }
    }

    @objc func weightTypes(_ call: CAPPluginCall) {
        let action = call.getString("action") ?? ""
        let name = call.getString("name") ?? ""
        let value = call.getString("value") ?? ""
        onCoreThread(call, afterSetup: false) {
            let json = try BenthicNative.weightTypes(action: action, name: name, value: value)
            call.resolve(["json": json])
        }
    }

    @objc func listPlans(_ call: CAPPluginCall) {
        onCoreThread(call) {
            call.resolve(["json": BenthicNative.listPlans()])
        }
    }

    @objc func savePlan(_ call: CAPPluginCall) {
        guard let request = call.getObject("request"), let text = jsonText(request) else {
            call.reject("Missing request", "BAD_ARGUMENT")
            return
        }
        let replaceId = call.getInt("replaceId") ?? 0
        let title = call.getString("title") ?? ""
        onCoreThread(call) {
            call.resolve(["json": try BenthicNative.savePlan(text, replaceId: replaceId, title: title)])
        }
    }

    @objc func editDive(_ call: CAPPluginCall) {
        guard let id = call.getInt("id"), let changes = call.getObject("changes"), let text = jsonText(changes) else {
            call.reject("Missing id or changes", "BAD_ARGUMENT")
            return
        }
        onCoreThread(call) {
            call.resolve(["json": try BenthicNative.editDive(id, changes: text)])
        }
    }

    @objc func getTrip(_ call: CAPPluginCall) {
        let tripId = call.getInt("tripId") ?? 0
        onCoreThread(call) {
            call.resolve(["json": BenthicNative.getTrip(tripId)])
        }
    }

    @objc func tripAction(_ call: CAPPluginCall) {
        let action = call.getString("action") ?? ""
        let tripId = call.getInt("tripId") ?? 0
        let diveId = call.getInt("diveId") ?? 0
        let otherId = call.getInt("otherId") ?? 0
        let diveIds = intList(call, "diveIds").map(numbers)
        let value = call.getString("value") ?? ""
        onCoreThread(call) {
            let json = try BenthicNative.tripAction(
                action, tripId: tripId, diveId: diveId, otherId: otherId, diveIds: diveIds, value: value
            )
            call.resolve(["json": json])
        }
    }

    @objc func undo(_ call: CAPPluginCall) {
        let redo = call.getBool("redo", false)
        onCoreThread(call) {
            call.resolve(["json": try BenthicNative.undo(redo: redo)])
        }
    }

    /// Local save, then for a cloud log the sync of Subsurface-mobile (fetch, merge, push).
    @objc func syncChanges(_ call: CAPPluginCall) {
        onCoreThread(call) {
            call.resolve(["json": try BenthicNative.sync()])
        }
    }

    @objc func listLoadedDives(_ call: CAPPluginCall) {
        onCoreThread(call) {
            call.resolve(["json": BenthicNative.listLoadedDives()])
        }
    }

    @objc func saveLocal(_ call: CAPPluginCall) {
        onCoreThread(call) {
            try BenthicNative.saveLocal()
            call.resolve()
        }
    }

    @objc func toolQuery(_ call: CAPPluginCall) {
        let kind = call.getString("kind") ?? ""
        onCoreThread(call) {
            let json = try BenthicNative.toolQuery(kind: kind)
            call.resolve(["json": json])
        }
    }

    @objc func siteQuery(_ call: CAPPluginCall) {
        let kind = call.getString("kind") ?? ""
        let uuid = int64(call, "uuid")
        let lat = call.getInt("lat") ?? 0
        let lon = call.getInt("lon") ?? 0
        let a = call.getInt("a") ?? 0
        let b = call.getInt("b") ?? 0
        let text = call.getString("text") ?? ""
        onCoreThread(call) {
            let json = BenthicNative.siteQuery(kind: kind, uuid: uuid, lat: lat, lon: lon, a: a, b: b, text: text)
            call.resolve(["json": json])
        }
    }

    @objc func filterQuery(_ call: CAPPluginCall) {
        let kind = call.getString("kind") ?? ""
        let fulltext = call.getString("fulltext") ?? ""
        let mode = call.getString("mode") ?? ""
        let rules = flatRules(call)
        onCoreThread(call) {
            let json = try BenthicNative.filterQuery(kind: kind, fulltext: fulltext, mode: mode, rules: rules)
            call.resolve(["json": json])
        }
    }

    @objc func createDive(_ call: CAPPluginCall) {
        guard let fields = call.getObject("fields"), let text = jsonText(fields) else {
            call.reject("Missing fields", "BAD_ARGUMENT")
            return
        }
        onCoreThread(call) {
            call.resolve(["json": try BenthicNative.createDive(text)])
        }
    }

    @objc func deleteDive(_ call: CAPPluginCall) {
        // One dive ("id") or several ("ids"), one undoable step.
        var ids = intList(call, "ids")
        if ids == nil, let id = call.getInt("id") { ids = [id] }
        guard let list = ids, !list.isEmpty else {
            call.reject("Missing id", "BAD_ARGUMENT")
            return
        }
        onCoreThread(call) { [self] in
            call.resolve(["json": try BenthicNative.deleteDives(numbers(list))])
        }
    }

    @objc func mergeDives(_ call: CAPPluginCall) {
        guard let ids = intList(call, "ids"), ids.count >= 2 else {
            call.reject("Missing ids", "BAD_ARGUMENT")
            return
        }
        onCoreThread(call) { [self] in
            call.resolve(["json": try BenthicNative.mergeDives(numbers(ids))])
        }
    }

    @objc func mergeNotedDives(_ call: CAPPluginCall) {
        guard let ids = intList(call, "ids"), !ids.isEmpty, ids.count % 2 == 0 else {
            call.reject("Missing ids", "BAD_ARGUMENT")
            return
        }
        onCoreThread(call) { [self] in
            call.resolve(["json": try BenthicNative.mergeNotedDives(numbers(ids))])
        }
    }

    @objc func editDives(_ call: CAPPluginCall) {
        guard let ids = intList(call, "ids"), !ids.isEmpty, let changes = call.getObject("changes"),
              let text = jsonText(changes) else {
            call.reject("Missing ids or changes", "BAD_ARGUMENT")
            return
        }
        onCoreThread(call) { [self] in
            call.resolve(["json": try BenthicNative.editDives(numbers(ids), changes: text)])
        }
    }

    @objc func shiftTime(_ call: CAPPluginCall) {
        guard let ids = intList(call, "ids"), !ids.isEmpty, let seconds = call.getInt("seconds") else {
            call.reject("Missing ids or seconds", "BAD_ARGUMENT")
            return
        }
        onCoreThread(call) { [self] in
            call.resolve(["json": try BenthicNative.shiftTime(numbers(ids), seconds: seconds)])
        }
    }

    @objc func benthicIds(_ call: CAPPluginCall) {
        guard let action = call.getString("action"), action == "audit" || action == "assign" else {
            call.reject("Missing action", "BAD_ARGUMENT")
            return
        }
        let assignments = call.getString("assignments") ?? "{}"
        onCoreThread(call) { [self] in
            call.resolve(["json": try BenthicNative.benthicIds(action, assignments: assignments)])
        }
    }

    @objc func renumberDives(_ call: CAPPluginCall) {
        guard let start = call.getInt("start") else {
            call.reject("Missing start", "BAD_ARGUMENT")
            return
        }
        let ids = intList(call, "ids") ?? []
        let renumbers = intList(call, "numbers") ?? []
        onCoreThread(call) { [self] in
            let json = try BenthicNative.renumberDives(ids: numbers(ids), start: start, numbers: numbers(renumbers))
            call.resolve(["json": json])
        }
    }

    /// A file imported by the core. Either `path`, a file staged in the cache (stageImport, stageSharedFile,
    /// assembleFile, exportDives with `stage`): the core reads it where it is, and it is deleted afterwards; or,
    /// for a small file, `data` in base64, written to a temporary file with the original name (the core reads
    /// the format from it), imported, then the copy is deleted. A logbook is never sent as `data`.
    @objc func importDives(_ call: CAPPluginCall) {
        var name = ((call.getString("name") ?? "") as NSString).lastPathComponent
        if name.isEmpty { name = "import.xml" }
        if let staged = call.getString("path") {
            let importName = name
            onCoreThread(call) { [self] in
                guard let file = stagedImport(staged), FileManager.default.fileExists(atPath: file.path) else {
                    throw Failure("BAD_REQUEST")
                }
                defer { try? FileManager.default.removeItem(at: file) }
                call.resolve(["json": try BenthicNative.importDives(file: file.path, source: importName)])
            }
            return
        }
        guard let data = call.getString("data") else {
            call.reject("Missing data", "BAD_ARGUMENT")
            return
        }
        let importName = name
        onCoreThread(call) { [self] in
            let dir = cacheDir.appendingPathComponent("import")
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            let file = dir.appendingPathComponent(importName)
            defer { try? FileManager.default.removeItem(at: file) }
            guard let bytes = Data(base64Encoded: data, options: .ignoreUnknownCharacters) else {
                throw Failure("CORE_ERROR", "Invalid base64 data")
            }
            try bytes.write(to: file)
            call.resolve(["json": try BenthicNative.importDives(file: file.path, source: importName)])
        }
    }

    /// A CSV file with the column mapping chosen in the web layer (import_csv in benthic.h). `path` and
    /// `companionPath` (Poseidon MkVI: the .txt of the dive) are files staged with stageImport; `params` is the
    /// mapping as JSON text. With `dryRun` nothing is added and the answer is the preview; otherwise the dives
    /// are imported, one undoable step.
    @objc func importCsv(_ call: CAPPluginCall) {
        let path = call.getString("path") ?? ""
        let companionPath = call.getString("companionPath") ?? ""
        let params = call.getString("params") ?? ""
        let dryRun = call.getBool("dryRun") ?? true
        var name = ((call.getString("name") ?? "") as NSString).lastPathComponent
        if name.isEmpty { name = "import.csv" }
        let importName = name
        onCoreThread(call) { [self] in
            guard let file = stagedImport(path), companionPath.isEmpty || stagedImport(companionPath) != nil else {
                call.reject("BAD_REQUEST", "BAD_REQUEST")
                return
            }
            let companion = companionPath.isEmpty ? "" : (stagedImport(companionPath)?.path ?? "")
            call.resolve(["json": try BenthicNative.importCsv(file: file.path, companion: companion, params: params, source: importName, dryRun: dryRun)])
        }
    }

    /// Several files chosen together: "files" is a list of {name, data} (base64, original name).
    /// They go to one temporary folder, so that a Suunto app .json and the .fit with the same
    /// base name are read as one dive; the other files are read on their own.
    @objc func importDivesFiles(_ call: CAPPluginCall) {
        guard let items = call.getArray("files") as? [[String: Any]], !items.isEmpty else {
            call.reject("Missing files", "BAD_ARGUMENT")
            return
        }
        onCoreThread(call) { [self] in
            let dir = cacheDir.appendingPathComponent("import").appendingPathComponent(UUID().uuidString)
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            defer { try? FileManager.default.removeItem(at: dir) }
            var paths: [String] = []
            for (i, item) in items.enumerated() {
                var name = ((item["name"] as? String ?? "") as NSString).lastPathComponent
                if name.isEmpty { name = "import-\(i).xml" }
                guard let data = item["data"] as? String,
                      let bytes = Data(base64Encoded: data, options: .ignoreUnknownCharacters) else {
                    throw Failure("CORE_ERROR", "Invalid base64 data")
                }
                let file = dir.appendingPathComponent(name)
                try bytes.write(to: file)
                paths.append(file.path)
            }
            let source = paths.count == 1 ? (paths[0] as NSString).lastPathComponent : "multiple files"
            call.resolve(["json": try BenthicNative.importDivesFiles(files: paths, source: source)])
        }
    }

    /// The dives logged on this device without an account, once an account is used:
    /// "count" reads them apart; "import" adds them to the account's log in memory.
    /// When the device's logbook last changed (ms since 1970, 0 when unknown): every save is a commit, which rewrites the
    /// branch's reference (or its reflog), so the newest of those files is the last change.
    private func deviceLogChanged() -> Double {
        let names = ["refs/heads/main", "packed-refs", "logs/HEAD", "logs/refs/heads/main"]
        var newest: Double = 0
        for name in names {
            for path in [repoDir.appendingPathComponent(name), repoDir.appendingPathComponent(".git").appendingPathComponent(name)] {
                if let date = (try? FileManager.default.attributesOfItem(atPath: path.path))?[.modificationDate] as? Date {
                    newest = max(newest, (date.timeIntervalSince1970 * 1000).rounded())
                }
            }
        }
        return newest
    }

    @objc func deviceLog(_ call: CAPPluginCall) {
        let action = call.getString("action")
        onCoreThread(call) { [self] in
            let exists = BenthicNative.logExists(repo)
            switch action {
            case "exists":
                // `changed`: when the logbook last changed (ms), for « Dernière modification » (inbox task 2026-12-15-603).
                call.resolve(["exists": exists, "changed": exists ? deviceLogChanged() : 0])
            case "count":
                let count = exists ? try BenthicNative.countDives(repo).intValue : 0
                call.resolve(["count": count])
            case "import":
                if !exists {
                    call.reject("NO_DIVES", "NO_DIVES")
                    return
                }
                call.resolve(["json": try BenthicNative.importDives(file: repo, source: "this device")])
            case "remove":
                // « Quel carnet gardez-vous ? », the account's (to-do #347): the web layer calls it only once the device's
                // logbook is written to a .benthic file and the account's logbook is on the device.
                if FileManager.default.fileExists(atPath: repoDir.path) {
                    do {
                        try FileManager.default.removeItem(at: repoDir)
                    } catch {
                        call.reject("FAILED", "FAILED")
                        return
                    }
                }
                call.resolve(["removed": exists])
            case "keepOpen":
                // « Se déconnecter » of Benthic+, the copy kept (15 December 2026): the account's logbook in memory becomes
                // this device's own, saved apart (carnet.new, then moved). The account's local copy is not touched. A device
                // logbook already there is replaced only when the web layer says so, and is moved aside, never deleted.
                if exists && !call.getBool("replace", false) {
                    call.reject("EXISTS", "EXISTS")
                    return
                }
                let fileManager = FileManager.default
                let kept = home.appendingPathComponent("carnet.new")
                if fileManager.fileExists(atPath: kept.path) { try? fileManager.removeItem(at: kept) }
                try BenthicNative.keepOpenLog(kept.path + "[main]")
                do {
                    if fileManager.fileExists(atPath: repoDir.path) {
                        try fileManager.moveItem(at: repoDir, to: home.appendingPathComponent("carnet.before-\(timestamp())"))
                    }
                    try fileManager.moveItem(at: kept, to: repoDir)
                } catch {
                    try? fileManager.removeItem(at: kept)
                    call.reject("FAILED", "FAILED")
                    return
                }
                call.resolve(["kept": true])
            default:
                call.reject("BAD_REQUEST", "BAD_REQUEST")
            }
        }
    }

    @objc func filterPresets(_ call: CAPPluginCall) {
        let action = call.getString("action") ?? ""
        let name = call.getString("name") ?? ""
        let fulltext = call.getString("fulltext") ?? ""
        let mode = call.getString("mode") ?? ""
        let rules = flatRules(call)
        let index = call.getInt("index") ?? -1
        onCoreThread(call) {
            let json = try BenthicNative.filterPresets(
                action: action, name: name, fulltext: fulltext, mode: mode, rules: rules, index: index
            )
            call.resolve(["json": json])
        }
    }

    @objc func syncConflicts(_ call: CAPPluginCall) {
        onCoreThread(call, afterSetup: false) {
            call.resolve(["json": try BenthicNative.syncConflicts()])
        }
    }

    @objc func resolveConflicts(_ call: CAPPluginCall) {
        guard let choices = call.getObject("choices"), let text = jsonText(choices) else {
            call.reject("Missing choices", "BAD_ARGUMENT")
            return
        }
        onCoreThread(call) {
            try BenthicNative.resolveConflicts(text)
            call.resolve()
        }
    }

    @objc func cancelConflictResolution(_ call: CAPPluginCall) {
        onCoreThread(call) {
            try BenthicNative.cancelConflictResolution()
            call.resolve()
        }
    }

    /// kind "stats" with `criteria` ({field: [values]}), or "values" with `field`.
    @objc func statsQuery(_ call: CAPPluginCall) {
        let kind = call.getString("kind") ?? ""
        let text: String
        if kind == "values" {
            text = call.getString("field") ?? ""
        } else {
            text = call.getObject("criteria").flatMap { jsonText($0) } ?? "{}"
        }
        onCoreThread(call) {
            call.resolve(["json": try BenthicNative.statsQuery(kind: kind, text: text)])
        }
    }

    @objc func siteAction(_ call: CAPPluginCall) {
        let action = call.getString("action") ?? ""
        let uuid = int64(call, "uuid")
        let other = int64(call, "other")
        let uuids: [NSNumber]? = (call.options["uuids"] as? [Any])?.compactMap { $0 as? NSNumber }
        let field = call.getString("field") ?? ""
        let value = call.getString("value") ?? ""
        let lat = call.getInt("lat") ?? 0
        let lon = call.getInt("lon") ?? 0
        let country = call.getString("country") ?? ""
        let region = call.getString("region") ?? ""
        let county = call.getString("county") ?? ""
        let city = call.getString("city") ?? ""
        onCoreThread(call) {
            let json = try BenthicNative.siteAction(
                action, uuid: uuid, other: other, uuids: uuids, field: field, value: value, lat: lat, lon: lon,
                country: country, region: region, county: county, city: city
            )
            call.resolve(["json": json])
        }
    }

    @objc func diveComputers(_ call: CAPPluginCall) {
        onCoreThread(call) {
            call.resolve(["json": BenthicNative.diveComputers()])
        }
    }

    @objc func diveComputerAction(_ call: CAPPluginCall) {
        let action = call.getString("action") ?? ""
        let model = call.getString("model") ?? ""
        let serial = call.getString("serial") ?? ""
        let value = call.getString("value") ?? ""
        let intoModel = call.getString("intoModel") ?? ""
        let intoSerial = call.getString("intoSerial") ?? ""
        onCoreThread(call) {
            let json = try BenthicNative.diveComputerAction(
                action, model: model, serial: serial, value: value, intoModel: intoModel, intoSerial: intoSerial
            )
            call.resolve(["json": json])
        }
    }

    // MARK: - Cloud account and own git repository

    /// The user's own git repository when one was connected (it takes the place of
    /// the cloud account; `email` is then the user name), else the stored account.
    @objc func configureCloud(_ call: CAPPluginCall) {
        onCoreThread(call, afterSetup: false) { [self] in
            if let remote = gitStore.read() {
                do {
                    try BenthicNative.gitConfigure(
                        url: remote.address, username: remote.username, token: remote.token, branch: remote.branch
                    )
                    var repository = remote.address
                    if let range = repository.range(of: "://") { repository = String(repository[range.upperBound...]) }
                    call.resolve([
                        "available": true, "email": remote.username, "mode": "git", "repository": repository,
                    ])
                    return
                } catch {
                    CAPLog.print("Benthic: the stored repository cannot be used: \(error.localizedDescription)")
                }
            }
            let stored = credentials.read()
            if let stored { try BenthicNative.cloudConfigure(email: stored.email, password: stored.password) }
            // Write lock: writing to the cloud is allowed only for the test account.
            BenthicNative.setCloudTestEmail(readTestEmail())
            // The account email is shown on the Account screen; the password never leaves the plugin.
            call.resolve(["available": stored != nil, "email": stored?.email ?? ""])
        }
    }

    @objc func probeCloud(_ call: CAPPluginCall) {
        onNetworkThread(call) {
            call.resolve(["json": try BenthicNative.cloudProbe()])
        }
    }

    /// `cached: true` reads the device's copy only, without network (after configureCloud);
    /// `json` is then empty when there is no copy yet.
    @objc func listCloudDives(_ call: CAPPluginCall) {
        let cached = call.getBool("cached", false)
        onCoreThread(call, afterSetup: !cached) { [self] in
            let json: String
            if cached {
                json = try BenthicNative.cloudListCachedDives()
            } else if gitStore.read() != nil {
                // Own git repository, set by configureCloud: the arguments are ignored.
                json = try BenthicNative.cloudListDives(email: "", password: "")
            } else {
                guard let stored = credentials.read() else {
                    call.resolve(["available": false])
                    return
                }
                json = try BenthicNative.cloudListDives(email: stored.email, password: stored.password)
            }
            call.resolve(["available": true, "json": json])
        }
    }

    /// The previous version's cloud cache (`<Documents>/.subsurface/cloudstorage/<folder>`), read-only, without network or
    /// credentials. action "list": the folders; action "open" (id): loads that folder's logbook, without address.
    @objc func alphaCache(_ call: CAPPluginCall) {
        let action = call.getString("action", "list")
        let id = call.getString("id", "")
        onCoreThread(call, afterSetup: false) {
            let json = action == "open" ? try BenthicNative.alphaCacheOpen(id) : BenthicNative.alphaCacheList()
            call.resolve(["json": json])
        }
    }

    /// The versions of the configured logbook (benthic.h, history_call): `action` and `args` (strings). "adopt" always
    /// reads this device's own logbook folder, whatever the page passes.
    @objc func history(_ call: CAPPluginCall) {
        let action = call.getString("action", "")
        let args = action == "adopt" ? [repoDir.path] : (call.getArray("args") ?? []).compactMap { $0 as? String }
        onCoreThread(call) {
            call.resolve(["json": try BenthicNative.history(action, args: args)])
        }
    }

    @objc func pendingChanges(_ call: CAPPluginCall) {
        onCoreThread(call, afterSetup: false) {
            call.resolve(["json": BenthicNative.pendingChanges()])
        }
    }

    @objc func signOut(_ call: CAPPluginCall) {
        let deleteCopy = call.getBool("deleteCopy", false)
        onCoreThread(call) { [self] in
            try BenthicNative.cloudSignOut(deleteCopy: deleteCopy)
            credentials.delete()
            gitStore.delete()  // the token is erased from this device
            pendingAccount = nil
            call.resolve()
        }
    }

    /// With keepDives, the dives are first saved as a new log without account; once
    /// the server confirms, it becomes the device's log and the previous one is kept aside.
    @objc func deleteAccount(_ call: CAPPluginCall) {
        let password = call.getString("password") ?? ""
        let keepDives = call.getBool("keepDives", true)
        onCoreThread(call) { [self] in
            let fileManager = FileManager.default
            let kept = home.appendingPathComponent("carnet.new")
            if fileManager.fileExists(atPath: kept.path) { try? fileManager.removeItem(at: kept) }
            let json = try BenthicNative.cloudDeleteAccount(
                password: password, keepDivesIn: keepDives ? kept.path + "[main]" : ""
            )
            let deleted = parseObject(json)["deleted"] as? Bool ?? false
            if deleted {
                credentials.delete()
                if keepDives {
                    if fileManager.fileExists(atPath: repoDir.path) {
                        let aside = home.appendingPathComponent("carnet.before-\(timestamp())")
                        try? fileManager.moveItem(at: repoDir, to: aside)
                    }
                    try? fileManager.moveItem(at: kept, to: repoDir)
                }
            } else if fileManager.fileExists(atPath: kept.path) {
                try? fileManager.removeItem(at: kept)
            }
            call.resolve(["json": json])
        }
    }

    /// The account is set, then the server is asked for its log branch (cloud_probe),
    /// which checks the password. Rejects with INCORRECT or NETWORK; the previous
    /// account is then set again. With a logbook on the server, the credentials are
    /// stored; without one they wait in memory for createLog. Never logged.
    @objc func signIn(_ call: CAPPluginCall) {
        // "email address MUST be lower case" (Subsurface-mobile).
        let email = (call.getString("email") ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let password = call.getString("password") ?? ""
        onCoreThread(call) { [self] in
            BenthicNative.setCloudTestEmail(readTestEmail())
            try BenthicNative.cloudConfigure(email: email, password: password)
            let json: String
            do {
                json = try BenthicNative.cloudProbe()
            } catch {
                configureStoredAccount()
                let code = error.localizedDescription.contains("Credentials rejected") ? "INCORRECT" : "NETWORK"
                call.reject(code, code)
                return
            }
            let exists = parseObject(json)["exists"] as? Bool ?? false
            if exists {
                try credentials.write(email, password)
                pendingAccount = nil
            } else {
                pendingAccount = (email, password)
            }
            call.resolve(["exists": exists, "email": email])
        }
    }

    /// New account, step 1 (a cloud write, under the write lock). "need_pin": the
    /// server mailed a code, the credentials wait in memory for verifyPin.
    @objc func createAccount(_ call: CAPPluginCall) {
        let email = (call.getString("email") ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let password = call.getString("password") ?? ""
        onCoreThread(call) { [self] in
            BenthicNative.setCloudTestEmail(readTestEmail())
            let json = try BenthicNative.cloudCreateAccount(email: email, password: password)
            let status = parseObject(json)["status"] as? String ?? ""
            if status == "need_pin" { pendingAccount = (email, password) }
            call.resolve(["status": status, "email": email])
        }
    }

    /// The same request as createAccount, for the account waiting for its code.
    @objc func resendCode(_ call: CAPPluginCall) {
        onCoreThread(call) { [self] in
            guard let account = pendingAccount else {
                call.reject("NO_ACCOUNT", "NO_ACCOUNT")
                return
            }
            BenthicNative.setCloudTestEmail(readTestEmail())
            let json = try BenthicNative.cloudCreateAccount(email: account.email, password: account.password)
            call.resolve(["status": parseObject(json)["status"] as? String ?? ""])
        }
    }

    /// The confirmation code of the new account. "verified": the account is set (in memory).
    @objc func verifyPin(_ call: CAPPluginCall) {
        let pin = (call.getString("pin") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        onCoreThread(call) { [self] in
            guard let account = pendingAccount else {
                call.reject("NO_ACCOUNT", "NO_ACCOUNT")
                return
            }
            BenthicNative.setCloudTestEmail(readTestEmail())
            let json = try BenthicNative.cloudVerifyPin(email: account.email, password: account.password, pin: pin)
            let status = parseObject(json)["status"] as? String ?? ""
            if status == "verified" {
                try BenthicNative.cloudConfigure(email: account.email, password: account.password)
            }
            call.resolve(["status": status])
        }
    }

    /// Asks a repository server for its references: anonymous, or, with a token, as
    /// for a push. With `useStored` and no token typed, the stored one. Network only.
    @objc func gitCheck(_ call: CAPPluginCall) {
        let url = call.getString("url") ?? ""
        let typedUser = (call.getString("username") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let typedToken = (call.getString("token") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let useStored = call.getBool("useStored", false)
        networkQueue.async { [self] in
            setupDone.wait()
            var username = typedUser
            var token = typedToken
            if useStored && token.isEmpty, let stored = gitStore.read() {
                username = stored.username
                token = stored.token
            }
            do {
                call.resolve(["json": try BenthicNative.gitCheck(url: url, username: username, token: token)])
            } catch {
                // BAD_ADDRESS or BAD_CREDENTIALS, from the core.
                let message = error.localizedDescription
                call.reject(message, message.components(separatedBy: ":")[0])
            }
        }
    }

    // MARK: Git on the device (bgit.h)

    /// Git work runs on its own queue: it never waits for the core, and a long clone does not hold the others.
    private let gitQueue = DispatchQueue(label: "app.benthicdivelog.core.git")

    /// The working copies: `<Documents>/bgit/<dir>`. NOT BUILT OR TESTED YET (no Mac): this must be the folder
    /// @capacitor/filesystem calls `Directory.Data` + `bgit/<dir>` (check which folder Directory.Data is on iOS).
    private let bgitRoot: URL = {
        let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let root = documents.appendingPathComponent("bgit")
        // The folder was `odgit` before the rename to Benthic (22 November 2026): renamed once, on first use.
        let legacy = documents.appendingPathComponent("odgit")
        if FileManager.default.fileExists(atPath: legacy.path) && !FileManager.default.fileExists(atPath: root.path) {
            try? FileManager.default.moveItem(at: legacy, to: root)
        }
        return root
    }()

    /// Runs one git call off the main thread and resolves `json`; rejects with the error code (UNREACHABLE, REFUSED,
    /// REJECTED, CANCELLED, ...). Progress goes out as "gitProgress" events ({dir, phase, done, total}).
    private func bgit(_ call: CAPPluginCall, _ operation: String) {
        let name = call.getString("dir") ?? ""
        if operation != "cancel" && (name.isEmpty || name.hasPrefix("/") || name.contains("..") || name.contains("\\")) {
            call.reject("BAD_PATH", "BAD_PATH")
            return
        }
        var args: [String: Any] = [:]
        for key in ["url", "branch", "username", "token", "message", "mergeParent", "prefix", "authorName", "authorEmail", "fromCommit", "toCommit"] {
            if let value = call.getString(key) { args[key] = value }
        }
        args["paths"] = (call.getArray("paths") ?? call.getArray("prefixes") ?? []).compactMap { $0 as? String }
        // bgitWrite: [{path, text|null}] as parallel arrays; "" in `removed` marks a deleted file (text null).
        var writePaths: [String] = []
        var writeTexts: [String] = []
        var writeRemoved: [Bool] = []
        for item in (call.getArray("files") ?? []) {
            guard let file = item as? [String: Any] else { continue }
            writePaths.append(file["path"] as? String ?? "")
            let text = file["text"] as? String
            writeTexts.append(text ?? "")
            writeRemoved.append(text == nil)
        }
        args["filePaths"] = writePaths
        args["fileTexts"] = writeTexts
        args["fileRemoved"] = writeRemoved
        args["dir"] = bgitRoot.appendingPathComponent(name).path
        #if DEBUG
        args["allowHttp"] = true // the development server is plain http
        #endif
        let run = { [self] in
            setupDone.wait()
            do {
                let json = try BenthicNative.bgit(operation, args: args, progress: { [weak self] progress in
                    guard let self else { return }
                    var data = self.parseObject(progress)
                    data["dir"] = name
                    self.notifyListeners("gitProgress", data: data)
                })
                call.resolve(["json": json])
            } catch {
                let message = error.localizedDescription
                call.reject(message, message.components(separatedBy: ":")[0])
            }
        }
        // Cancelling must not wait behind the call it stops.
        if operation == "cancel" { run() } else { gitQueue.async(execute: run) }
    }

    @objc func bgitClone(_ call: CAPPluginCall) { bgit(call, "clone") }
    @objc func bgitPull(_ call: CAPPluginCall) { bgit(call, "pull") }
    @objc func bgitCommit(_ call: CAPPluginCall) { bgit(call, "commit") }
    @objc func bgitPush(_ call: CAPPluginCall) { bgit(call, "push") }
    @objc func bgitStatus(_ call: CAPPluginCall) { bgit(call, "status") }
    @objc func bgitUnpushed(_ call: CAPPluginCall) { bgit(call, "unpushed") }
    @objc func bgitHead(_ call: CAPPluginCall) { bgit(call, "head") }
    @objc func bgitListFiles(_ call: CAPPluginCall) { bgit(call, "listFiles") }
    @objc func bgitWrite(_ call: CAPPluginCall) { bgit(call, "write") }
    @objc func bgitRead(_ call: CAPPluginCall) { bgit(call, "read") }
    @objc func bgitDiff(_ call: CAPPluginCall) { bgit(call, "diff") }
    @objc func bgitDeletedPaths(_ call: CAPPluginCall) { bgit(call, "deletedPaths") }
    @objc func bgitFiles(_ call: CAPPluginCall) { bgit(call, "files") }
    @objc func bgitRemove(_ call: CAPPluginCall) { bgit(call, "remove") }
    @objc func bgitCancel(_ call: CAPPluginCall) { bgit(call, "cancel") }

    /// Keeps the Benthic server's session (release edition) in the Keychain.
    @objc func serverSessionSave(_ call: CAPPluginCall) {
        let session = ServerSession(
            email: call.getString("email") ?? "",
            sessionToken: call.getString("sessionToken") ?? "",
            repositoryUrl: call.getString("repositoryUrl") ?? "",
            branch: call.getString("branch") ?? "",
            gitUsername: call.getString("gitUsername") ?? "",
            gitToken: call.getString("gitToken") ?? ""
        )
        do {
            try serverStore.write(session)
            call.resolve()
        } catch {
            let message = error.localizedDescription
            call.reject(message, message.components(separatedBy: ":")[0])
        }
    }

    /// Who is signed in to the Benthic server, without any token.
    @objc func serverSessionInfo(_ call: CAPPluginCall) {
        let stored = serverStore.read()
        call.resolve([
            "signedIn": stored != nil,
            "email": stored?.email ?? "",
            "repositoryUrl": stored?.repositoryUrl ?? "",
            "branch": stored?.branch ?? "",
        ])
    }

    /// The access to the repository, for the download only.
    @objc func serverSessionAccess(_ call: CAPPluginCall) {
        guard let stored = serverStore.read() else {
            call.reject("NOT_SIGNED_IN", "NOT_SIGNED_IN")
            return
        }
        call.resolve([
            "repositoryUrl": stored.repositoryUrl,
            "branch": stored.branch,
            "username": stored.gitUsername,
            "token": stored.gitToken,
            "sessionToken": stored.sessionToken,
        ])
    }

    /// The device's data keys for the sensitive items (section 11.5 of the architecture): base64 (one key, or the JSON keyring of
    /// lib/secret-box.js), or "" when there is none.
    @objc func dataKeyRead(_ call: CAPPluginCall) {
        call.resolve(["key": KeychainText(account: "data-key").read() ?? ""])
    }

    @objc func dataKeyWrite(_ call: CAPPluginCall) {
        let key = call.getString("key") ?? ""
        guard key.count >= 16, key.count <= 16384, key.range(of: "^[A-Za-z0-9+/=]+$", options: .regularExpression) != nil else {
            call.reject("BAD_ARGUMENT", "BAD_ARGUMENT")
            return
        }
        do {
            try KeychainText(account: "data-key").write(key)
            call.resolve()
        } catch {
            call.reject("CREDENTIALS_NOT_SAVED", "CREDENTIALS_NOT_SAVED")
        }
    }

    /// DEVELOPMENT ONLY (debug builds; refused otherwise): « Rejouer le premier lancement » as a full reset. The core closes
    /// its log; the device logbook, the server's working copies, the credentials and the data key, the staged files go.
    /// Kept: the alpha's cache (`.subsurface`, unless keepAlpha is false), the development authority and the maps.
    @objc func devResetApp(_ call: CAPPluginCall) {
        #if DEBUG
        let keepAlpha = call.getBool("keepAlpha", true)
        onCoreThread(call) { [self] in
            try BenthicNative.cloudSignOut(deleteCopy: false)
            credentials.delete()
            gitStore.delete()
            serverStore.delete()
            KeychainText(account: "data-key").delete()
            pendingAccount = nil
            let fileManager = FileManager.default
            for item in (try? fileManager.contentsOfDirectory(atPath: home.path)) ?? [] {
                let device = item == "carnet" || item.hasPrefix("carnet.") || item == "bgit"
                let alpha = item == ".subsurface" && !keepAlpha
                if device || alpha { try? fileManager.removeItem(at: home.appendingPathComponent(item)) }
            }
            try? fileManager.removeItem(at: bgitRoot)
            for item in (try? fileManager.contentsOfDirectory(atPath: cacheDir.path)) ?? [] where item.hasPrefix("import") || item == "exports" {
                try? fileManager.removeItem(at: cacheDir.appendingPathComponent(item))
            }
            call.resolve()
        }
        #else
        call.reject("NOT_DEBUG", "NOT_DEBUG")
        #endif
    }

    /// Signs out of the Benthic server: the tokens are erased from this device.
    @objc func serverSessionClear(_ call: CAPPluginCall) {
        pushStream.close()
        serverStore.delete()
        call.resolve()
    }

    /// The push channel (lib/push-events.js): its lines and endings reach the page as `pushStream` events.
    private lazy var pushStream = PushStream { [weak self] id, kind, line, status, message in
        var data: [String: Any] = ["id": id, "kind": kind, "status": status]
        if let line = line { data["line"] = line }
        if let message = message { data["message"] = message }
        self?.notifyListeners("pushStream", data: data)
    }

    /// Opens the Server-Sent Events stream and returns at once (`id`, `url`, `token`).
    @objc func pushStreamOpen(_ call: CAPPluginCall) {
        guard let id = call.getInt("id"), let address = call.getString("url"), let url = URL(string: address),
              url.scheme == "https" || url.scheme == "http", let token = call.getString("token"), !token.isEmpty else {
            call.reject("An id, an address and a token are needed", "BAD_ARGUMENT")
            return
        }
        pushStream.open(id: id, url: url, token: token)
        call.resolve()
    }

    @objc func pushStreamClose(_ call: CAPPluginCall) {
        pushStream.close(id: call.getInt("id"))
        call.resolve()
    }

    /// The stored repository without its token, for the form that edits it.
    @objc func gitConfig(_ call: CAPPluginCall) {
        let stored = gitStore.read()
        call.resolve([
            "url": stored?.address ?? "",
            "username": stored?.username ?? "",
            "branch": stored?.branch ?? "",
        ])
    }

    /// Uses the repository for the logbook: sets it in the core, asks the server for
    /// the log branch and, for a repository that holds no reference (`empty`), creates
    /// it. The access is then stored in the Keychain. On any failure the previous
    /// repository (or account) is set again and nothing is stored. The token is never logged.
    @objc func gitConnect(_ call: CAPPluginCall) {
        let url = call.getString("url") ?? ""
        let username = (call.getString("username") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let branch = (call.getString("branch") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let typedToken = (call.getString("token") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let empty = call.getBool("empty", false)
        onCoreThread(call) { [self] in
            let previous = gitStore.read()
            // The form that edits the repository leaves the token empty to keep it.
            let token = typedToken.isEmpty ? (previous?.token ?? "") : typedToken
            do {
                try BenthicNative.gitConfigure(url: url, username: username, token: token, branch: branch)
                var created = false
                let probe = try BenthicNative.cloudProbe()
                if !(parseObject(probe)["exists"] as? Bool ?? false) {
                    if !empty { throw Failure("NO_LOG") }
                    _ = try BenthicNative.gitCreateLog()
                    created = true
                }
                var address = url.trimmingCharacters(in: .whitespacesAndNewlines)
                while address.hasSuffix("/") { address.removeLast() }
                try gitStore.write(GitRemote(url: "\(address)[\(branch)]", username: username, branch: branch, token: token))
                call.resolve(["created": created])
            } catch {
                if let failure = error as? Failure, failure.message == GitRemoteStore.invalidMessage { throw failure }
                restoreAfterFailedGitConnect(previous)
                let message = (error as? Failure)?.message ?? error.localizedDescription
                var code = message.components(separatedBy: ":")[0]
                if message.contains("Credentials rejected") {
                    code = "DENIED"
                } else if code.isEmpty {
                    code = "CORE_ERROR"
                }
                // NETWORK only when the server could not be reached (the core's raw libgit2 message); a server that answered
                // with an error is SERVER_ERROR, any other failure of the core CORE_ERROR (as gitFailureCode on Android).
                let known: Set<String> = [
                    "BAD_ADDRESS", "BAD_CREDENTIALS", "BAD_BRANCH", "DENIED", "NO_LOG", "CREATE_FAILED", "LOG_EXISTS", "NOT_EMPTY",
                    "LOCAL_COPY_EXISTS", "NO_REPOSITORY", "SERVER_ERROR",
                ]
                let isCode = code.count > 1 && code.allSatisfy { ($0 >= "A" && $0 <= "Z") || $0 == "_" }
                let final = known.contains(code) ? code
                    : code == "SERVER" ? "SERVER_ERROR"
                    : code != "NETWORK" && isCode ? "CORE_ERROR"
                    : "NETWORK"
                call.reject(final, final)
            }
        }
    }

    /// After a refused connection: the repository (or cloud account) the device had is set again.
    private func restoreAfterFailedGitConnect(_ previous: GitRemote?) {
        if let previous {
            _ = try? BenthicNative.gitConfigure(
                url: previous.address, username: previous.username, token: previous.token, branch: previous.branch
            )
        } else {
            configureStoredAccount()
        }
    }

    // MARK: - Import (divelogs.de, files) and the account's first logbook

    /// Import, step 1: downloads the divelogs.de logbook once into the app's cache.
    /// The credentials are only passed to the core, never kept or logged. `ids` (optional): one batch of the list
    /// divelogsCheck gave, the app's download batch by batch (its progress).
    @objc func divelogsDownload(_ call: CAPPluginCall) {
        let user = call.getString("user") ?? ""
        let password = call.getString("password") ?? ""
        let ids = (call.getArray("ids") ?? []).compactMap { $0 as? String }.joined(separator: ",")
        onCoreThread(call) { [self] in
            let target = cacheDir.appendingPathComponent("\(importPrefix)\(timestamp()).dld")
            do {
                let json = try BenthicNative.divelogsDownload(user: user, password: password, ids: ids, outPath: target.path)
                let dives = parseObject(json)["dives"] as? Int ?? 0
                call.resolve(["dives": dives, "path": dives > 0 ? target.path : ""])
            } catch {
                try? FileManager.default.removeItem(at: target)
                throw error
            }
        }
    }

    @objc func divelogsCheck(_ call: CAPPluginCall) {
        let user = call.getString("user") ?? ""
        let password = call.getString("password") ?? ""
        onCoreThread(call) { [self] in
            resolveObject(call, try BenthicNative.divelogsCheck(user: user, password: password))
        }
    }

    /// A file picked in the web layer written to the app's cache for the import steps (importCount, createLog,
    /// importDives); {path}. A big file comes in pieces, never as one string: the first call (`name`, base64
    /// `data` of the first piece) creates the file, the next ones give `path` and `append: true`.
    @objc func stageImport(_ call: CAPPluginCall) {
        if call.getBool("append", false) {
            guard let data = call.getString("data"), let path = call.getString("path") else {
                call.reject("BAD_REQUEST", "BAD_REQUEST")
                return
            }
            onCoreThread(call) { [self] in
                guard let file = stagedImport(path), FileManager.default.fileExists(atPath: file.path),
                      let bytes = Data(base64Encoded: data, options: .ignoreUnknownCharacters) else {
                    throw Failure("BAD_REQUEST")
                }
                let handle = try FileHandle(forWritingTo: file)
                defer { try? handle.close() }
                try handle.seekToEnd()
                try handle.write(contentsOf: bytes)
                call.resolve(["path": file.path])
            }
            return
        }
        var name = ((call.getString("name") ?? "") as NSString).lastPathComponent
        name = name.replacingOccurrences(of: "[^A-Za-z0-9._-]", with: "_", options: .regularExpression)
        if name.isEmpty { name = "import.xml" }
        let fileName = name
        guard let data = call.getString("data") else {
            call.reject("BAD_REQUEST", "BAD_REQUEST")
            return
        }
        onCoreThread(call) { [self] in
            let file = cacheDir.appendingPathComponent("\(importPrefix)\(timestamp())-\(fileName)")
            guard let bytes = Data(base64Encoded: data, options: .ignoreUnknownCharacters) else {
                throw Failure("CORE_ERROR", "Invalid base64 data")
            }
            try bytes.write(to: file)
            call.resolve(["path": file.path])
        }
    }

    // MARK: - Dive photos and videos (DiveMedia.swift; docs/architecture.md, 11.6)

    private let diveMedia = DiveMedia()

    @objc func mediaAdopt(_ call: CAPPluginCall) {
        let path = call.getString("path") ?? ""
        onNetworkThread(call) { [self] in
            guard let staged = stagedImport(path) else { throw Failure("BAD_REQUEST") }
            let (hash, size) = try diveMedia.adopt(staged)
            call.resolve(["hash": hash, "size": size])
        }
    }

    @objc func mediaPutBytes(_ call: CAPPluginCall) {
        let data = call.getString("data") ?? ""
        onNetworkThread(call) { [self] in
            let (hash, size) = try diveMedia.putBytes(data)
            call.resolve(["hash": hash, "size": size])
        }
    }

    @objc func mediaStat(_ call: CAPPluginCall) {
        let hash = call.getString("hash")
        onNetworkThread(call) { [self] in
            let file = try diveMedia.stat(hash)
            let size = (try? file.flatMap { try FileManager.default.attributesOfItem(atPath: $0.path)[.size] as? Int64 }) ?? nil
            call.resolve(["exists": file != nil, "size": size ?? 0, "path": file?.path ?? ""])
        }
    }

    @objc func mediaUpload(_ call: CAPPluginCall) {
        let hash = call.getString("hash")
        let url = call.getString("url") ?? ""
        let headers = (call.getObject("headers") as? [String: String]) ?? [:]
        onNetworkThread(call) { [self] in
            call.resolve(["status": try diveMedia.upload(hash, url: url, headers: headers)])
        }
    }

    @objc func mediaDownload(_ call: CAPPluginCall) {
        let hash = call.getString("hash")
        let url = call.getString("url") ?? ""
        onNetworkThread(call) { [self] in
            call.resolve(["size": try diveMedia.download(hash, url: url)])
        }
    }

    @objc func mediaDelete(_ call: CAPPluginCall) {
        let hash = call.getString("hash")
        onNetworkThread(call) { [self] in
            try diveMedia.delete(hash)
            call.resolve()
        }
    }

    @objc func importCount(_ call: CAPPluginCall) {
        let path = call.getString("path") ?? ""
        onCoreThread(call) { [self] in
            guard let file = stagedImport(path) else {
                call.reject("BAD_REQUEST", "BAD_REQUEST")
                return
            }
            resolveObject(call, try BenthicNative.importCount(file.path))
        }
    }

    @objc func discardImport(_ call: CAPPluginCall) {
        let path = call.getString("path") ?? ""
        onCoreThread(call) { [self] in
            if let file = stagedImport(path) { try? FileManager.default.removeItem(at: file) }
            call.resolve()
        }
    }

    /// iCloud Drive (task 2026-11-16-261; UNTESTED: written without a Mac, to be run on a device signed in to
    /// iCloud). Creates `<name>` in the folder of the app's ubiquity container, so that it shows in the
    /// Files app under iCloud Drive › Benthic. No sign-in: the container belongs to the device's Apple account.
    /// `url(forUbiquityContainerIdentifier:)` may block, so it runs off the main thread; it returns nil when iCloud
    /// Drive is off, the account is signed out, or the iCloud entitlement is missing (NOT_AVAILABLE).
    @objc func createIcloudLogbook(_ call: CAPPluginCall) {
        let name = (call.getString("name") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        networkQueue.async { [self] in
            do {
                // A file name only: no path separator, no hidden file.
                guard !name.isEmpty, !name.contains("/"), !name.contains(":"), !name.hasPrefix(".") else {
                    throw Failure("BAD_REQUEST")
                }
                guard let container = FileManager.default.url(forUbiquityContainerIdentifier: nil) else {
                    throw Failure("NOT_AVAILABLE")
                }
                // `Documents` is the part of the container the Files app shows.
                let folder = container.appendingPathComponent("Documents", isDirectory: true)
                    .appendingPathComponent("Benthic", isDirectory: true)
                    .appendingPathComponent(name, isDirectory: true)
                let existed = FileManager.default.fileExists(atPath: folder.path)
                if !existed {
                    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
                }
                call.resolve(["path": folder.path, "created": !existed])
            } catch {
                reject(call, error)
            }
        }
    }

    /// First logbook of the account just created or signed in to (the only step that
    /// writes to the account): "empty"; "import", the file of divelogsDownload or
    /// stageImport (`path`, deleted afterwards); or "device", the logbook of this
    /// device. The account's credentials are then stored.
    @objc func createLog(_ call: CAPPluginCall) {
        let source = call.getString("source") ?? ""
        let path = call.getString("path") ?? ""
        onCoreThread(call) { [self] in
            guard let account = pendingAccount else {
                call.reject("NO_ACCOUNT", "NO_ACCOUNT")
                return
            }
            BenthicNative.setCloudTestEmail(readTestEmail())
            try BenthicNative.cloudConfigure(email: account.email, password: account.password)
            var download: URL?
            let importPath: String
            switch source {
            case "import":
                guard let file = stagedImport(path) else {
                    call.reject("BAD_REQUEST", "BAD_REQUEST")
                    return
                }
                download = file
                importPath = file.path
            case "device":
                importPath = BenthicNative.logExists(repo) ? repo : ""
            case "empty":
                importPath = ""
            default:
                call.reject("BAD_REQUEST", "BAD_REQUEST")
                return
            }
            defer {
                if let download { try? FileManager.default.removeItem(at: download) }
            }
            let json = try BenthicNative.cloudCreateLog(importPath: importPath)
            try credentials.write(account.email, account.password)
            pendingAccount = nil
            call.resolve(["json": json])
        }
    }

    // MARK: - Network

    /// A Nominatim request, sent with the app's identification (its usage policy).
    @objc func placesSearch(_ call: CAPPluginCall) {
        guard let address = call.getString("url"),
              address.hasPrefix("https://nominatim.openstreetmap.org/"),
              let url = URL(string: address)
        else {
            call.reject("Bad address", "BAD_ARGUMENT")
            return
        }
        var request = URLRequest(url: url, timeoutInterval: 15)
        request.setValue(Self.userAgent, forHTTPHeaderField: "User-Agent")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        URLSession.shared.dataTask(with: request) { data, response, error in
            guard let http = response as? HTTPURLResponse else {
                call.reject(error?.localizedDescription ?? "Cannot reach the server", "NETWORK")
                return
            }
            let body = (200...299).contains(http.statusCode) ? String(data: data ?? Data(), encoding: .utf8) ?? "" : ""
            call.resolve(["status": http.statusCode, "body": body])
        }.resume()
    }

    /// Whether the device is on Wi-Fi or Ethernet.
    /// Error reports (task #102): the crash saved before the app died, as JSON text (empty when none). Nothing is sent from here.
    @objc func pendingCrashReport(_ call: CAPPluginCall) {
        call.resolve(["json": CrashReporter.pending()])
    }

    @objc func clearCrashReport(_ call: CAPPluginCall) {
        CrashReporter.clear()
        call.resolve()
    }

    /// Error reports (task 2026-12-06-528): memory, free storage and install time, for the web layer's report.
    @objc func reportDeviceInfo(_ call: CAPPluginCall) {
        call.resolve(CrashReporter.deviceInfo())
    }

    @objc func networkStatus(_ call: CAPPluginCall) {
        let monitor = NWPathMonitor()
        var answered = false
        monitor.pathUpdateHandler = { path in
            if answered { return }
            answered = true
            monitor.cancel()
            let wifi = path.status == .satisfied && (path.usesInterfaceType(.wifi) || path.usesInterfaceType(.wiredEthernet))
            call.resolve(["wifi": wifi])
        }
        monitor.start(queue: DispatchQueue(label: "app.benthicdivelog.core.path"))
    }

    /// The system contrast, as Android's level (task 2026-11-14-149): 1 with « Augmenter
    /// le contraste » on, else 0. The WebView also reports it as prefers-contrast: more.
    @objc func contrastLevel(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(["level": UIAccessibility.isDarkerSystemColorsEnabled ? 1.0 : 0.0])
        }
    }

    /// Whether this build can register for push notifications. iOS registers with APNs directly (no Firebase): always true.
    @objc func pushAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": true])
    }

    /// Opens the system's notification settings for Benthic (iOS 16 and later: the app's notification page; before: the app's page in
    /// Settings), where the diver turns notifications back on after refusing them (inbox task 2026-11-23-356, part 4).
    @objc func openNotificationSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let address: String
            if #available(iOS 16.0, *) {
                address = UIApplication.openNotificationSettingsURLString
            } else {
                address = UIApplication.openSettingsURLString
            }
            if let url = URL(string: address) {
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
            }
            call.resolve()
        }
    }

    /// `Benthic/<version> (dive log app; <repository>)`: no personal data.
    private static var userAgent: String {
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "unknown"
        return "Benthic/\(version) (dive log app; https://github.com/remillc/benthic)"
    }

    // MARK: - Bluetooth and download from a dive computer

    private func bluetoothStatus(_ call: CAPPluginCall, prompting: Bool) {
        bluetoothState.current(prompting: prompting) { state in
            call.resolve(["bluetooth": state, "permission": ODBluetoothScan.permissionState()])
        }
    }

    @objc func bluetoothStatus(_ call: CAPPluginCall) {
        bluetoothStatus(call, prompting: false)
    }

    /// The permission is asked at the first use of CoreBluetooth: creating the
    /// manager makes iOS show the prompt; resolves once it is answered.
    @objc func requestBluetoothPermission(_ call: CAPPluginCall) {
        bluetoothStatus(call, prompting: ODBluetoothScan.permissionState() != "granted")
    }

    /// An app cannot turn Bluetooth on on iOS: the status as it is.
    @objc func enableBluetooth(_ call: CAPPluginCall) {
        bluetoothStatus(call, prompting: false)
    }

    /// The first screen is drawn (Android splash gate): nothing to do here.
    /// The first screen is drawn: the launch screen goes (LaunchCover).
    @objc func contentShown(_ call: CAPPluginCall) {
        DispatchQueue.main.async { LaunchCover.hide() }
        call.resolve()
    }

    /// The gauge camera (GaugeCameraController): reads cylinder pressures from a photo. The options carry every
    /// visible text and `nothingRead` (open on the alert). Resolves with {action: "cancelled"}, {action: "manual"} or
    /// {action: "photo", thumbnail (base64 JPEG), blocks: [{text, left, top, right, bottom, confidence}]}, as on Android.
    @objc func gaugeCamera(_ call: CAPPluginCall) {
        let options = call.options as? [String: Any] ?? [:]
        DispatchQueue.main.async { [self] in
            guard let host = bridge?.viewController else {
                call.reject("No screen to show the camera", "FAILED")
                return
            }
            let camera = GaugeCameraController(options: options) { result in call.resolve(result) }
            host.present(camera, animated: true)
        }
    }

    /// The QR scanner (QrScanController): the codes of a dive or a plan from another phone.
    /// Resolves with {action: "cancelled"} or {action: "done", codes: [...]}.
    @objc func qrScan(_ call: CAPPluginCall) {
        let options = call.options as? [String: Any] ?? [:]
        DispatchQueue.main.async { [self] in
            guard let host = bridge?.viewController else {
                call.reject("No screen to show the camera", "FAILED")
                return
            }
            let scanner = QrScanController(options: options) { codes in
                if let codes {
                    call.resolve(["action": "done", "codes": codes])
                } else {
                    call.resolve(["action": "cancelled"])
                }
            }
            host.present(scanner, animated: true)
        }
    }

    /// Sign in with Apple (AppleSignIn): Apple's sheet, with the SHA-256 of the app's nonce in the request.
    /// Resolves with {action: "cancelled"}, {action: "failed", message} or {action: "done", identityToken, ...}.
    @objc func appleSignIn(_ call: CAPPluginCall) {
        guard let nonceHash = call.getString("nonceHash"), !nonceHash.isEmpty else {
            call.reject("nonceHash is required", "BAD_ARGUMENT")
            return
        }
        DispatchQueue.main.async { [self] in
            guard let window = bridge?.viewController?.view.window else {
                call.reject("No screen to show the sign-in", "FAILED")
                return
            }
            AppleSignIn(anchor: window) { result in call.resolve(result) }.start(nonceHash: nonceHash)
        }
    }

    /// Sign in with Google (GoogleWebSignIn.swift: the system web sign-in session and PKCE, no SDK). `clientId` is the Google iOS client
    /// id; `nonce` the raw nonce. Resolves {action: "done", idToken, email, name}, "cancelled", "unavailable" (no client id) or
    /// {action: "failed", message}.
    @objc func googleSignIn(_ call: CAPPluginCall) {
        guard let nonce = call.getString("nonce"), nonce.count >= 16 else {
            call.reject("nonce is required", "BAD_ARGUMENT")
            return
        }
        guard let clientId = call.getString("clientId"), !clientId.isEmpty else {
            call.resolve(["action": "unavailable"])
            return
        }
        DispatchQueue.main.async { [self] in
            guard let window = bridge?.viewController?.view.window else {
                call.reject("No screen to show the sign-in", "FAILED")
                return
            }
            GoogleWebSignIn(anchor: window) { result in call.resolve(result) }.start(clientId: clientId, nonce: nonce)
        }
    }

    /// The store's products (StorePurchases): {available, products: [{id, displayPrice, displayName}]}.
    @objc func storeProducts(_ call: CAPPluginCall) {
        let ids = (call.getArray("productIds") ?? []).compactMap { $0 as? String }
        guard #available(iOS 15.0, *), !ids.isEmpty else {
            call.resolve(["available": false, "products": []])
            return
        }
        Task {
            do {
                let products = try await StorePurchases.shared.products(ids)
                call.resolve(["available": true, "products": products.map {
                    ["id": $0.id, "displayPrice": $0.displayPrice, "displayName": $0.displayName]
                }])
            } catch {
                call.resolve(["available": false, "products": []])
            }
        }
    }

    /// Buys a subscription with the account's appAccountToken. Resolves with {action: "purchased", transactionId,
    /// originalTransactionId, productId, jws} (not finished: storeFinish once the server accepted it), "cancelled",
    /// "pending", "unavailable" or {action: "failed", message}.
    @objc func storePurchase(_ call: CAPPluginCall) {
        guard let productId = call.getString("productId"), !productId.isEmpty,
              let token = call.getString("appAccountToken").flatMap({ UUID(uuidString: $0) }) else {
            call.reject("productId and appAccountToken (a UUID) are required", "BAD_ARGUMENT")
            return
        }
        guard #available(iOS 15.0, *) else {
            call.resolve(["action": "unavailable"])
            return
        }
        Task {
            switch await StorePurchases.shared.purchase(productId: productId, appAccountToken: token) {
            case .purchased(let info):
                var data = info.dictionary
                data["action"] = "purchased"
                call.resolve(data)
            case .cancelled:
                call.resolve(["action": "cancelled"])
            case .pending:
                call.resolve(["action": "pending"])
            case .unavailable:
                call.resolve(["action": "unavailable"])
            case .failed(let message):
                call.resolve(["action": "failed", "message": message])
            }
        }
    }

    /// Finishes a transaction the Benthic server accepted: {finished}.
    @objc func storeFinish(_ call: CAPPluginCall) {
        guard let id = call.getString("transactionId").flatMap({ UInt64($0) }) else {
            call.reject("transactionId is required", "BAD_ARGUMENT")
            return
        }
        guard #available(iOS 15.0, *) else {
            call.resolve(["finished": false])
            return
        }
        Task {
            call.resolve(["finished": await StorePurchases.shared.finish(transactionId: id)])
        }
    }

    /// « Restaurer les achats »: {action: "done", transactions}, "cancelled", "unavailable" or {action: "failed", message}.
    @objc func storeSync(_ call: CAPPluginCall) {
        guard #available(iOS 15.0, *) else {
            call.resolve(["action": "unavailable"])
            return
        }
        Task {
            switch await StorePurchases.shared.sync() {
            case .done(let list):
                call.resolve(["action": "done", "transactions": list.map { $0.dictionary }])
            case .cancelled:
                call.resolve(["action": "cancelled"])
            case .failed(let message):
                call.resolve(["action": "failed", "message": message])
            }
        }
    }

    /// The transactions not finished yet: {transactions}.
    @objc func storeUnfinished(_ call: CAPPluginCall) {
        guard #available(iOS 15.0, *) else {
            call.resolve(["transactions": []])
            return
        }
        Task {
            let list = await StorePurchases.shared.unfinished()
            call.resolve(["transactions": list.map { $0.dictionary }])
        }
    }

    /// The document scanner (DocumentScanController: VisionKit, then Vision text recognition).
    /// Resolves with {action: "cancelled"}, {action: "unavailable"} or {action: "done", image (base64 JPEG), text}.
    @objc func scanDocument(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [self] in
            guard let host = bridge?.viewController else {
                call.reject("No screen to show the scanner", "FAILED")
                return
            }
            guard DocumentScanController.isSupported else {
                call.resolve(["action": "unavailable"])
                return
            }
            let scanner = DocumentScanController { result in
                call.resolve(result)
            }
            host.present(scanner.viewController, animated: true)
        }
    }

    /// The brightness the screen had before keepScreenAwake raised it.
    private var savedBrightness: CGFloat?

    /// The sending screen of a QR share: no auto-lock and full brightness while `on`; both
    /// restored when it is off.
    @objc func keepScreenAwake(_ call: CAPPluginCall) {
        let on = call.getBool("on", false)
        DispatchQueue.main.async { [self] in
            if on {
                if savedBrightness == nil { savedBrightness = UIScreen.main.brightness }
                UIApplication.shared.isIdleTimerDisabled = true
                UIScreen.main.brightness = 1
            } else {
                UIApplication.shared.isIdleTimerDisabled = false
                if let saved = savedBrightness { UIScreen.main.brightness = saved }
                savedBrightness = nil
            }
            call.resolve()
        }
    }

    /// White status bar icons over the blue band of the four sections (task 2026-12-05-516); the system's own style
    /// (dark on paper, white in dark mode) everywhere else. The page decides from what lies under the icons.
    @objc func statusBarStyle(_ call: CAPPluginCall) {
        let light = call.getBool("light", false)
        bridge?.statusBarStyle = light ? .lightContent : .default
        call.resolve()
    }

    /// Android's edge gestures given way to the app in some areas: iOS has no system Back gesture in the web view, nothing
    /// to do; answered so that the contract is the same on every platform.
    @objc func gestureExclusion(_ call: CAPPluginCall) {
        call.resolve()
    }

    /// A picture of what the app shows now, for a beta tester's feedback (task 2026-12-11-579): the web view's snapshot,
    /// answered as a base64 JPEG whose long side is at most `maxSide` pixels, with its size.
    @objc func captureScreen(_ call: CAPPluginCall) {
        let maxSide = CGFloat(min(4000, max(200, call.getInt("maxSide") ?? 1600)))
        DispatchQueue.main.async { [weak self] in
            guard let webView = self?.bridge?.webView else {
                call.reject("No web view to capture", "UNAVAILABLE")
                return
            }
            let config = WKSnapshotConfiguration()
            config.afterScreenUpdates = true
            webView.takeSnapshot(with: config) { image, _ in
                guard let image = image else {
                    call.reject("The screen could not be captured", "CAPTURE_FAILED")
                    return
                }
                let pixels = CGSize(width: image.size.width * image.scale, height: image.size.height * image.scale)
                let scale = min(1, maxSide / max(pixels.width, pixels.height, 1))
                let target = CGSize(width: max(1, (pixels.width * scale).rounded()), height: max(1, (pixels.height * scale).rounded()))
                let format = UIGraphicsImageRendererFormat()
                format.scale = 1
                let resized = UIGraphicsImageRenderer(size: target, format: format).image { _ in
                    image.draw(in: CGRect(origin: .zero, size: target))
                }
                guard let data = resized.jpegData(compressionQuality: 0.85) else {
                    call.reject("The screen could not be captured", "CAPTURE_FAILED")
                    return
                }
                call.resolve(["image": data.base64EncodedString(), "width": Int(target.width), "height": Int(target.height)])
            }
        }
    }

    /// True for an App Store install: neither TestFlight (sandbox receipt) nor a development build (no receipt).
    @objc func installSource(_ call: CAPPluginCall) {
        let receipt = Bundle.main.appStoreReceiptURL?.lastPathComponent
        call.resolve(["store": receipt == "receipt", "installer": ""])
    }

    /// The system review dialog; the App Store decides whether it shows.
    @objc func requestReview(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let scene = UIApplication.shared.connectedScenes.first(where: { $0.activationState == .foregroundActive }) as? UIWindowScene {
                SKStoreReviewController.requestReview(in: scene)
                call.resolve(["requested": true])
            } else {
                call.resolve(["requested": false])
            }
        }
    }

    /// The App Store page, on its review form. The numeric Apple ID is the Info.plist key ODAppStoreId.
    @objc func openStorePage(_ call: CAPPluginCall) {
        guard let id = Bundle.main.object(forInfoDictionaryKey: "ODAppStoreId") as? String, !id.isEmpty,
              let url = URL(string: "https://apps.apple.com/app/id(id)?action=write-review") else {
            call.reject("No App Store identifier", "NO_STORE_ID")
            return
        }
        DispatchQueue.main.async {
            UIApplication.shared.open(url) { _ in call.resolve() }
        }
    }

    // MARK: - Permissions asked at first use (task 2026-12-26-679)

    private static func cameraState() -> String {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: return "granted"
        case .notDetermined: return "prompt"
        default: return "denied"
        }
    }

    /// {name: "camera"|"location"} → {state: "granted"|"denied"|"prompt"}. Never asks.
    @objc func permissionStatus(_ call: CAPPluginCall) {
        let name = call.getString("name") ?? ""
        DispatchQueue.main.async { [self] in
            switch name {
            case "camera": call.resolve(["state": Self.cameraState()])
            case "location": call.resolve(["state": deviceLocation.state])
            default: call.reject("Unknown permission: \(name)", "UNKNOWN_PERMISSION")
            }
        }
    }

    /// {name: "camera"|"location"} → {state}: iOS's request, once Benthic's explanation was accepted.
    @objc func requestAppPermission(_ call: CAPPluginCall) {
        let name = call.getString("name") ?? ""
        DispatchQueue.main.async { [self] in
            switch name {
            case "camera":
                guard Self.cameraState() == "prompt" else { return call.resolve(["state": Self.cameraState()]) }
                AVCaptureDevice.requestAccess(for: .video) { granted in
                    call.resolve(["state": granted ? "granted" : "denied"])
                }
            case "location":
                deviceLocation.requestAuthorization { state in call.resolve(["state": state]) }
            default:
                call.reject("Unknown permission: \(name)", "UNKNOWN_PERMISSION")
            }
        }
    }

    /// {highAccuracy?, timeoutMs?, maximumAgeMs?} → {latUdeg, lonUdeg} (micro-degrees); rejects with NO_POSITION without the
    /// permission or a fix in time. Never asks.
    @objc func currentPosition(_ call: CAPPluginCall) {
        let highAccuracy = call.getBool("highAccuracy") ?? true
        let timeout = Double(call.getInt("timeoutMs") ?? 15_000) / 1000
        let maximumAge = Double(call.getInt("maximumAgeMs") ?? 0) / 1000
        DispatchQueue.main.async { [self] in
            deviceLocation.current(highAccuracy: highAccuracy, timeout: timeout, maximumAge: maximumAge) { location in
                guard let location else { return call.reject("No position", "NO_POSITION") }
                call.resolve([
                    "latUdeg": Int((location.coordinate.latitude * 1e6).rounded()),
                    "lonUdeg": Int((location.coordinate.longitude * 1e6).rounded()),
                ])
            }
        }
    }

    @objc func openAppSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString) {
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
            }
            call.resolve()
        }
    }

    private func currentScan() -> ODBluetoothScan {
        stateLock.lock()
        defer { stateLock.unlock() }
        if let scan { return scan }
        let created = ODBluetoothScan(
            computerForName: { name in BenthicNative.dcFromBluetoothName(name) },
            onDevice: { [weak self] event in self?.notifyListeners("bluetoothDevice", data: event) },
            onStopped: { [weak self] in self?.notifyListeners("bluetoothScanStopped", data: [:]) }
        )
        scan = created
        return created
    }

    private func existingScan() -> ODBluetoothScan? {
        stateLock.lock()
        defer { stateLock.unlock() }
        return scan
    }

    /// Looks for dive computers for `durationMs` (default 60 s): "bluetoothDevice"
    /// events, then "bluetoothScanStopped". Rejects with NO_BLUETOOTH, BLUETOOTH_OFF, PERMISSION.
    @objc func startBluetoothScan(_ call: CAPPluginCall) {
        let duration = (call.options["durationMs"] as? NSNumber)?.intValue ?? 60_000
        currentScan().start(withDurationMs: duration) { code in
            // CANCELLED: the diver stopped the scan before Bluetooth answered.
            if let code, code != "CANCELLED" {
                call.reject(code, code)
            } else {
                call.resolve()
            }
        }
    }

    @objc func stopBluetoothScan(_ call: CAPPluginCall) {
        existingScan()?.stop()
        call.resolve()
    }

    /// Models that download over Bluetooth, for a device whose name says nothing.
    @objc func bluetoothModels(_ call: CAPPluginCall) {
        DispatchQueue.global(qos: .userInitiated).async {
            call.resolve(["json": BenthicNative.dcBluetoothModels()])
        }
    }

    private func keepScreenOn(_ on: Bool) {
        DispatchQueue.main.async {
            UIApplication.shared.isIdleTimerDisabled = on
        }
    }

    /// Downloads the new dives of a dive computer and adds them to the logbook as one
    /// undoable step: {vendor, product, address ("LE:" + MAC), name, forceDownload,
    /// defaultSalinity, syncTime (set the computer's clock after the download)}. Progress comes as "downloadProgress" events ({json}). There is
    /// no Bluetooth Classic on iOS: `classicAddress` is never passed on.
    @objc func downloadDives(_ call: CAPPluginCall) {
        let request: [String: Any] = [
            "vendor": call.getString("vendor") ?? "",
            "product": call.getString("product") ?? "",
            "address": call.getString("address") ?? "",
            "name": call.getString("name") ?? "",
            "forceDownload": call.getBool("forceDownload", false),
            "defaultSalinity": call.getInt("defaultSalinity") ?? 0,
            "syncTime": call.getBool("syncTime", false),
            "logFile": home.appendingPathComponent("libdivecomputer.log").path,
        ]
        guard let data = try? JSONSerialization.data(withJSONObject: request),
              let text = String(data: data, encoding: .utf8)
        else {
            call.reject("Bad request", "BAD_ARGUMENT")
            return
        }
        bluetoothState.current(prompting: false) { [self] state in
            if state == "none" { return call.reject("NO_BLUETOOTH", "NO_BLUETOOTH") }
            if ODBluetoothScan.permissionState() != "granted" { return call.reject("PERMISSION", "PERMISSION") }
            if state == "off" { return call.reject("BLUETOOTH_OFF", "BLUETOOTH_OFF") }
            // As Subsurface: the scan stops before connecting.
            existingScan()?.stop()
            BenthicNative.resetBluetoothTransport()
            keepScreenOn(true)
            coreQueue.async { [self] in
                defer { keepScreenOn(false) }
                do {
                    let json = try BenthicNative.downloadDives(request: text) { [weak self] progress in
                        self?.notifyListeners("downloadProgress", data: ["json": progress])
                    }
                    call.resolve(["json": json])
                } catch {
                    reject(call, error)
                }
            }
        }
    }

    /// The dives received before a download failed or was cancelled: "count", "keep"
    /// (one undoable step, the object of downloadDives) or "discard".
    @objc func downloadPartial(_ call: CAPPluginCall) {
        let action = call.getString("action") ?? ""
        onCoreThread(call) {
            call.resolve(["json": try BenthicNative.downloadPartial(action)])
        }
    }

    /// Stops the running download (off the core queue, which is busy with it).
    @objc func cancelDownload(_ call: CAPPluginCall) {
        BenthicNative.downloadCancel()
        call.resolve()
    }

    // MARK: - A file sent to the app (deep links, "Open in Benthic")

    /// A file another app handed over (a file:// URL of the Inbox or of a provider), copied in pieces of
    /// 64 KB into the app's cache: {name, size, path}. Only the path crosses the bridge (a logbook of 100 MB as
    /// one base64 string is too much for the Android twin of this call, and for the WebView). Rejects TOO_BIG
    /// above 2 GB, NOT_FOUND, FAILED.
    @objc func stageSharedFile(_ call: CAPPluginCall) {
        guard let text = call.getString("uri"), !text.isEmpty else {
            call.reject("Missing uri", "BAD_ARGUMENT")
            return
        }
        guard let url = URL(string: text), url.isFileURL else {
            call.reject("Not a file", "BAD_ARGUMENT")
            return
        }
        DispatchQueue.global(qos: .userInitiated).async { [self] in
            // A file opened in place (outside the app) needs its security scope.
            let scoped = url.startAccessingSecurityScopedResource()
            defer { if scoped { url.stopAccessingSecurityScopedResource() } }
            var target: URL?
            do {
                let clean = url.lastPathComponent.replacingOccurrences(of: "[^A-Za-z0-9._-]", with: "_", options: .regularExpression)
                let file = cacheDir.appendingPathComponent("\(importPrefix)\(timestamp())-\(clean.isEmpty ? "import.xml" : clean)")
                target = file
                let input = try FileHandle(forReadingFrom: url)
                defer { try? input.close() }
                FileManager.default.createFile(atPath: file.path, contents: nil)
                let output = try FileHandle(forWritingTo: file)
                defer { try? output.close() }
                let expected = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
                stageLock.lock(); cancelledStages.remove(text); stageLock.unlock()
                var size = 0
                var reported = 0
                var reportedAt = Date.distantPast
                while let piece = try input.read(upToCount: 64 * 1024), !piece.isEmpty {
                    try output.write(contentsOf: piece)
                    size += piece.count
                    if size > 2 * 1024 * 1024 * 1024 { throw Failure("TOO_BIG") }
                    stageLock.lock(); let stop = cancelledStages.contains(text); stageLock.unlock()
                    if stop { throw Failure("CANCELLED") }
                    // Progress for the web layer: at most every 100 ms, and at least 256 KB apart.
                    if Date().timeIntervalSince(reportedAt) >= 0.1 && size - reported >= 256 * 1024 {
                        reported = size
                        reportedAt = Date()
                        notifyListeners("stageProgress", data: ["uri": text, "done": size, "total": max(expected, size)])
                    }
                }
                notifyListeners("stageProgress", data: ["uri": text, "done": size, "total": size])
                call.resolve(["name": url.lastPathComponent, "size": size, "path": file.path])
            } catch let error as Failure where error.code == "TOO_BIG" {
                if let target { try? FileManager.default.removeItem(at: target) }
                call.reject("The file is too big", "TOO_BIG")
            } catch let error as Failure where error.code == "CANCELLED" {
                if let target { try? FileManager.default.removeItem(at: target) }
                call.reject("Cancelled", "CANCELLED")
            } catch let error as NSError where error.code == NSFileReadNoSuchFileError {
                call.reject("Cannot open the file", "NOT_FOUND")
            } catch {
                if let target { try? FileManager.default.removeItem(at: target) }
                call.reject("Cannot read the file", "FAILED")
            }
        }
    }

    /// The addresses whose copy (stageSharedFile) the diver cancelled; the copy stops at its next piece and rejects CANCELLED.
    private var cancelledStages = Set<String>()
    private let stageLock = NSLock()

    /// "Annuler" on the import progress: stops the copy of `uri` and deletes the partial file.
    @objc func cancelStage(_ call: CAPPluginCall) {
        if let text = call.getString("uri"), !text.isEmpty {
            stageLock.lock(); cancelledStages.insert(text); stageLock.unlock()
        }
        call.resolve()
    }

    /// Up to 4 MB of a staged file, base64, with the file's size ({data, size}).
    @objc func readFileChunk(_ call: CAPPluginCall) {
        guard let path = call.getString("path") else {
            call.reject("BAD_REQUEST", "BAD_REQUEST")
            return
        }
        let offset = UInt64(max(0, call.getInt("offset") ?? 0))
        let length = min(4 * 1024 * 1024, max(0, call.getInt("length") ?? 65536))
        onCoreThread(call) { [self] in
            guard let file = stagedImport(path), FileManager.default.fileExists(atPath: file.path) else {
                throw Failure("BAD_REQUEST")
            }
            let handle = try FileHandle(forReadingFrom: file)
            defer { try? handle.close() }
            let size = try handle.seekToEnd()
            try handle.seek(toOffset: min(offset, size))
            let bytes = try handle.read(upToCount: length) ?? Data()
            call.resolve(["data": bytes.base64EncodedString(), "size": Int(size)])
        }
    }

    /// A new staged file made of pieces: `parts` is a list of {path, start, end} (a byte range of a staged
    /// file) and {text} (literal text, UTF-8), copied in order. {path}.
    @objc func assembleFile(_ call: CAPPluginCall) {
        guard let parts = call.getArray("parts") as? [[String: Any]], !parts.isEmpty else {
            call.reject("BAD_REQUEST", "BAD_REQUEST")
            return
        }
        var name = ((call.getString("name") ?? "") as NSString).lastPathComponent
        name = name.replacingOccurrences(of: "[^A-Za-z0-9._-]", with: "_", options: .regularExpression)
        if name.isEmpty { name = "import.xml" }
        let fileName = name
        onCoreThread(call) { [self] in
            let target = cacheDir.appendingPathComponent("\(importPrefix)\(timestamp())-\(fileName)")
            FileManager.default.createFile(atPath: target.path, contents: nil)
            do {
                let output = try FileHandle(forWritingTo: target)
                defer { try? output.close() }
                for part in parts {
                    if let text = part["text"] as? String {
                        try output.write(contentsOf: Data(text.utf8))
                        continue
                    }
                    guard let path = part["path"] as? String, let source = stagedImport(path),
                          let start = (part["start"] as? NSNumber)?.uint64Value,
                          let end = (part["end"] as? NSNumber)?.uint64Value, end >= start else {
                        throw Failure("BAD_REQUEST")
                    }
                    let input = try FileHandle(forReadingFrom: source)
                    defer { try? input.close() }
                    try input.seek(toOffset: start)
                    var left = Int(end - start)
                    while left > 0, let piece = try input.read(upToCount: min(64 * 1024, left)), !piece.isEmpty {
                        try output.write(contentsOf: piece)
                        left -= piece.count
                    }
                }
            } catch {
                try? FileManager.default.removeItem(at: target)
                throw Failure("BAD_REQUEST")
            }
            call.resolve(["path": target.path])
        }
    }

    /// Small files only (at most 8 MB, as base64 in the answer; a bigger one rejects TOO_BIG): a file another
    /// app handed over, its name, its size and its contents. The shared logbooks go through stageSharedFile.
    @objc func readSharedFile(_ call: CAPPluginCall) {
        guard let text = call.getString("uri"), !text.isEmpty else {
            call.reject("Missing uri", "BAD_ARGUMENT")
            return
        }
        guard let url = URL(string: text), url.isFileURL else {
            call.reject("Not a file", "BAD_ARGUMENT")
            return
        }
        DispatchQueue.global(qos: .userInitiated).async {
            // A file opened in place (outside the app) needs its security scope.
            let scoped = url.startAccessingSecurityScopedResource()
            defer { if scoped { url.stopAccessingSecurityScopedResource() } }
            do {
                let size = (try url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
                if size > 8 * 1024 * 1024 {
                    call.reject("The file is too big", "TOO_BIG")
                    return
                }
                let bytes = try Data(contentsOf: url)
                call.resolve([
                    "name": url.lastPathComponent,
                    "size": bytes.count,
                    "data": bytes.base64EncodedString(),
                ])
            } catch let error as NSError where error.code == NSFileReadNoSuchFileError {
                call.reject("Cannot open the file", "NOT_FOUND")
            } catch {
                call.reject("Cannot read the file", "FAILED")
            }
        }
    }

    // MARK: - Sharing and export

    /// A file to share (the profile image), written in the temporary directory; its file URL.
    @objc func writeShareFile(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), !name.isEmpty, let base64 = call.getString("base64") else {
            call.reject("Missing name or data", "BAD_ARGUMENT")
            return
        }
        DispatchQueue.global(qos: .userInitiated).async { [self] in
            do {
                guard let bytes = Data(base64Encoded: base64, options: .ignoreUnknownCharacters) else {
                    throw Failure("FAILED")
                }
                let file = shareDir.appendingPathComponent((name as NSString).lastPathComponent)
                try bytes.write(to: file)
                call.resolve(["uri": file.absoluteString])
            } catch {
                call.reject("Cannot write the file", "FAILED")
            }
        }
    }

    /// A file of the app's cache copied to the app's Documents folder, which the Files app shows as « Benthic »
    /// (UIFileSharingEnabled and LSSupportsOpeningDocumentsInPlace in Info.plist; to-do #347: the device's logbook written
    /// to a .benthic file before the account's replaces it). A taken name becomes « name (2).ext »… Resolves
    /// { name, place: "files" }; rejects BAD_ARGUMENT or FAILED.
    @objc func saveVisibleFile(_ call: CAPPluginCall) {
        let source = call.getString("uri") ?? ""
        let name = ((call.getString("name") ?? "") as NSString).lastPathComponent
        DispatchQueue.global(qos: .userInitiated).async {
            let fm = FileManager.default
            let url = (source.hasPrefix("file:") ? URL(string: source) : URL(fileURLWithPath: source))?.standardizedFileURL.resolvingSymlinksInPath()
            let caches = fm.urls(for: .cachesDirectory, in: .userDomainMask)[0].standardizedFileURL.resolvingSymlinksInPath().path + "/"
            let temporary = fm.temporaryDirectory.standardizedFileURL.resolvingSymlinksInPath().path + "/"
            guard let file = url, !name.isEmpty, fm.fileExists(atPath: file.path),
                  file.path.hasPrefix(caches) || file.path.hasPrefix(temporary) else {
                call.reject("Not a file of the app's cache", "BAD_ARGUMENT")
                return
            }
            do {
                let documents = fm.urls(for: .documentDirectory, in: .userDomainMask)[0]
                try fm.createDirectory(at: documents, withIntermediateDirectories: true)
                let ext = (name as NSString).pathExtension
                let stem = (name as NSString).deletingPathExtension
                var chosen = name
                var n = 2
                while fm.fileExists(atPath: documents.appendingPathComponent(chosen).path) {
                    chosen = ext.isEmpty ? "\(stem) (\(n))" : "\(stem) (\(n)).\(ext)"
                    n += 1
                }
                try fm.copyItem(at: file, to: documents.appendingPathComponent(chosen))
                call.resolve(["name": chosen, "place": "files"])
            } catch {
                call.reject("FAILED", "FAILED")
            }
        }
    }

    /// « Télécharger » of a trip's photo (inbox task 2026-12-23-659): a file of the app's cache (writeShareFile) added, unchanged,
    /// to the photo library (add-only access, asked the first time). Resolves { id (the asset's local identifier, for
    /// deleteSavedPhoto), place: "photos", name }; rejects BAD_ARGUMENT, DENIED (access refused) or FAILED.
    @objc func savePhoto(_ call: CAPPluginCall) {
        let source = call.getString("uri") ?? ""
        let name = ((call.getString("name") ?? "") as NSString).lastPathComponent
        let mime = call.getString("mime") ?? "image/jpeg"
        let fm = FileManager.default
        let url = (source.hasPrefix("file:") ? URL(string: source) : URL(fileURLWithPath: source))?.standardizedFileURL.resolvingSymlinksInPath()
        let caches = fm.urls(for: .cachesDirectory, in: .userDomainMask)[0].standardizedFileURL.resolvingSymlinksInPath().path + "/"
        let temporary = fm.temporaryDirectory.standardizedFileURL.resolvingSymlinksInPath().path + "/"
        guard let file = url, !name.isEmpty, mime.hasPrefix("image/"), fm.fileExists(atPath: file.path),
              file.path.hasPrefix(caches) || file.path.hasPrefix(temporary) else {
            call.reject("Not a file of the app's cache", "BAD_ARGUMENT")
            return
        }
        PhotoLibrarySave.save(file: file, name: name) { result in
            switch result {
            case .success(let id): call.resolve(["id": id, "place": "photos", "name": name])
            case .failure(let failure): call.reject(failure.message, failure.code)
            }
        }
    }

    /// « Annuler » after savePhoto: the asset it added, deleted. The system asks for access to the library the first time,
    /// then asks to confirm the deletion; { deleted: false } when the person refuses either. Rejects BAD_ARGUMENT.
    @objc func deleteSavedPhoto(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), !id.isEmpty else {
            call.reject("Missing id", "BAD_ARGUMENT")
            return
        }
        PhotoLibrarySave.delete(identifier: id) { result in
            switch result {
            case .success(let deleted): call.resolve(["deleted": deleted])
            case .failure(let failure): call.reject(failure.message, failure.code)
            }
        }
    }

    /// « Exporter ce carnet » (inbox task 2026-12-15-603): the system's document picker (export mode) for a file of the app's
    /// cache, offered under `name`. The file is first copied under that name to a folder of its own in the temporary directory
    /// (the picker names the copy after the file), removed once the picker closes. Resolves { saved: false } when the picker is
    /// closed, { saved: true, name } with the name kept; rejects BAD_ARGUMENT or FAILED. The cache file stays.
    @objc func saveFileAs(_ call: CAPPluginCall) {
        let source = call.getString("uri") ?? ""
        let name = ((call.getString("name") ?? "") as NSString).lastPathComponent
        let fm = FileManager.default
        let url = (source.hasPrefix("file:") ? URL(string: source) : URL(fileURLWithPath: source))?.standardizedFileURL.resolvingSymlinksInPath()
        let caches = fm.urls(for: .cachesDirectory, in: .userDomainMask)[0].standardizedFileURL.resolvingSymlinksInPath().path + "/"
        let temporary = fm.temporaryDirectory.standardizedFileURL.resolvingSymlinksInPath().path + "/"
        guard let file = url, !name.isEmpty, fm.fileExists(atPath: file.path),
              file.path.hasPrefix(caches) || file.path.hasPrefix(temporary) else {
            call.reject("Not a file of the app's cache", "BAD_ARGUMENT")
            return
        }
        let folder = fm.temporaryDirectory.appendingPathComponent("save-\(UUID().uuidString)", isDirectory: true)
        let named = folder.appendingPathComponent(name)
        do {
            try fm.createDirectory(at: folder, withIntermediateDirectories: true)
            try fm.copyItem(at: file, to: named)
        } catch {
            try? fm.removeItem(at: folder)
            call.reject("FAILED", "FAILED")
            return
        }
        DispatchQueue.main.async { [self] in
            guard let host = bridge?.viewController else {
                try? fm.removeItem(at: folder)
                call.reject("No screen to show the picker", "FAILED")
                return
            }
            let picker = SaveFileController(file: named) { kept in
                try? fm.removeItem(at: folder)
                if let kept {
                    call.resolve(["saved": true, "name": kept.isEmpty ? name : kept])
                } else {
                    call.resolve(["saved": false])
                }
            }
            host.present(picker.viewController, animated: true)
        }
    }

    /// Android grants read access to the apps that can receive the file; the iOS
    /// share sheet hands the file over itself, so there is nothing to grant.
    @objc func grantShareFile(_ call: CAPPluginCall) {
        guard call.getString("uri") != nil else {
            call.reject("Missing uri", "BAD_ARGUMENT")
            return
        }
        call.resolve(["apps": 0])
    }

    /// The dives exported by the core into the temporary directory, shared from there.
    @objc func exportDives(_ call: CAPPluginCall) {
        let ids = intList(call, "ids") ?? []
        let format = call.getString("format") ?? ""
        let name = call.getString("name") ?? ""
        let anonymize = call.getBool("anonymize", false)
        if ids.isEmpty || format.isEmpty || name.isEmpty {
            call.reject("Missing ids, format or name", "BAD_ARGUMENT")
            return
        }
        onCoreThread(call) { [self] in
            if call.getBool("stage", false) {
                // Written where the import calls read it (a staged file): the core writes the file and only its
                // path comes back. The caller imports it, reads it in pieces or deletes it (discardImport).
                let clean = (name as NSString).lastPathComponent.replacingOccurrences(of: "[^A-Za-z0-9._-]", with: "_", options: .regularExpression)
                let staged = cacheDir.appendingPathComponent("\(importPrefix)\(timestamp())-\(clean)")
                try BenthicNative.exportDives(ids: numbers(ids), format: format, anonymize: anonymize, path: staged.path)
                var result: [String: Any] = ["uri": "", "path": staged.path]
                if call.getBool("deflate", false) {
                    // The file becomes its raw DEFLATE stream (a ZIP entry as it is); size is then the compressed size.
                    let info = parseObject(try BenthicNative.deflateFile(path: staged.path))
                    result["deflated"] = true
                    result["uncompressedSize"] = info["size"] ?? 0
                    result["crc32"] = info["crc32"] ?? 0
                    result["sha256"] = info["sha256"] ?? ""
                }
                result["size"] = (try? staged.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
                call.resolve(JSTypes.coerceDictionaryToJSObject(result) ?? [:])
                return
            }
            let file = shareDir.appendingPathComponent((name as NSString).lastPathComponent)
            try BenthicNative.exportDives(ids: numbers(ids), format: format, anonymize: anonymize, path: file.path)
            if call.getBool("text", false) {
                // The contents come back in the answer (the QR share, a few dives): the file is not kept. A big
                // export never goes through the bridge as a string.
                let size = (try? file.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
                if size > 8 * 1024 * 1024 {
                    try? FileManager.default.removeItem(at: file)
                    throw Failure("TOO_BIG", "The export is too big to be returned as text")
                }
                let text = try String(contentsOf: file, encoding: .utf8)
                try? FileManager.default.removeItem(at: file)
                call.resolve(["uri": "", "text": text])
                return
            }
            call.resolve(["uri": file.absoluteString])
        }
    }

    /// A page of HTML (the dive sheet) rendered to a PDF in the temporary directory by
    /// an offscreen WKWebView, without network or dialog; US Letter or A4.
    @objc func htmlToPdf(_ call: CAPPluginCall) {
        guard let html = call.getString("html"), let name = call.getString("name"), !name.isEmpty else {
            call.reject("Missing html or name", "BAD_ARGUMENT")
            return
        }
        let letter = call.getBool("letter", false)
        DispatchQueue.main.async { [self] in
            var renderer: HtmlPdfRenderer?
            renderer = HtmlPdfRenderer(html: html, letter: letter) { [self] data in
                pdfRenderers.removeAll { $0 === renderer }
                guard let data else {
                    call.reject("Cannot render the PDF", "FAILED")
                    return
                }
                do {
                    let file = shareDir.appendingPathComponent((name as NSString).lastPathComponent)
                    try data.write(to: file)
                    call.resolve(["uri": file.absoluteString])
                } catch {
                    call.reject("Cannot render the PDF", "FAILED")
                }
            }
            if let renderer { pdfRenderers.append(renderer) }
        }
    }
}
