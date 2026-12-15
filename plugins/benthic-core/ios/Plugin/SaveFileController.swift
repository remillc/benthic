import UIKit

/// « Exporter ce carnet » (inbox task 2026-12-15-603): the system's document picker in export mode, for one file. The person
/// picks a folder (On My iPhone, iCloud Drive, another provider) and the picker copies the file there. Calls `done` once
/// with the name kept, or nil when the picker was closed.
final class SaveFileController: NSObject, UIDocumentPickerDelegate {
    let viewController: UIDocumentPickerViewController
    private let done: (String?) -> Void
    private var finished = false
    /// Keeps this controller alive while the picker is shown (the delegate is weak).
    private var selfRetain: SaveFileController?

    init(file: URL, done: @escaping (String?) -> Void) {
        viewController = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
        self.done = done
        super.init()
        selfRetain = self
        viewController.delegate = self
    }

    private func finish(_ name: String?) {
        guard !finished else { return }
        finished = true
        done(name)
        selfRetain = nil
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        finish(urls.first?.lastPathComponent ?? "")
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        finish(nil)
    }
}
