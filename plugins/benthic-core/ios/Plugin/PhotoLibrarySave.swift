// SPDX-License-Identifier: GPL-2.0
import Foundation
import Photos

/// « Télécharger » of a trip's photo and its « Annuler » (inbox task 2026-12-23-659), in the iOS photo library.
///  - Saving asks for add-only access the first time (NSPhotoLibraryAddUsageDescription); the original is added unchanged.
///  - Deleting needs read access to find the asset again: the system asks for access to the library the first time
///    (NSPhotoLibraryUsageDescription), then always asks the person to confirm the deletion. A refusal is not an error:
///    `deleted` is false.
enum PhotoLibrarySave {
    /// The file added to the library as a photo; `done` gets the new asset's local identifier.
    static func save(file: URL, name: String, done: @escaping (Result<String, Failure>) -> Void) {
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else {
                done(.failure(Failure("DENIED", "No access to the photo library")))
                return
            }
            var identifier: String?
            PHPhotoLibrary.shared().performChanges({
                let request = PHAssetCreationRequest.forAsset()
                let options = PHAssetResourceCreationOptions()
                options.originalFilename = name
                request.addResource(with: .photo, fileURL: file, options: options)
                identifier = request.placeholderForCreatedAsset?.localIdentifier
            }, completionHandler: { ok, _ in
                if ok, let id = identifier {
                    done(.success(id))
                } else {
                    done(.failure(Failure("FAILED")))
                }
            })
        }
    }

    /// The asset `save` made, deleted after the system's confirmation; `done` gets whether it was.
    static func delete(identifier: String, done: @escaping (Result<Bool, Failure>) -> Void) {
        PHPhotoLibrary.requestAuthorization(for: .readWrite) { status in
            guard status == .authorized || status == .limited else {
                done(.success(false))
                return
            }
            let assets = PHAsset.fetchAssets(withLocalIdentifiers: [identifier], options: nil)
            guard assets.count > 0 else {
                done(.success(false))
                return
            }
            PHPhotoLibrary.shared().performChanges({
                PHAssetChangeRequest.deleteAssets(assets)
            }, completionHandler: { ok, _ in
                done(.success(ok))
            })
        }
    }
}
