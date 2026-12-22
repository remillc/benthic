import Foundation
import StoreKit

/// One transaction as the Benthic server checks it: `jws` is StoreKit 2's `jwsRepresentation`, signed by Apple.
struct StoreTransactionInfo {
    let transactionId: String
    let originalTransactionId: String
    let productId: String
    let jws: String

    var dictionary: [String: Any] {
        ["transactionId": transactionId, "originalTransactionId": originalTransactionId, "productId": productId, "jws": jws]
    }
}

/// What the purchase sheet answered.
enum StorePurchaseOutcome {
    case purchased(StoreTransactionInfo)
    case cancelled
    case pending
    case unavailable
    case failed(String)
}

/// What « Restaurer les achats » found.
enum StoreSyncOutcome {
    case done([StoreTransactionInfo])
    case cancelled
    case failed(String)
}

/// Benthic+ bought in the App Store (StoreKit 2, iOS 15). Nothing here decides a right: every transaction goes to the
/// Benthic server (POST /v1/purchases/apple), which verifies Apple's signature and grants Benthic+. A transaction is
/// finished only when the app says the server accepted it (`finish`); until then StoreKit keeps offering it
/// (`Transaction.unfinished`, `Transaction.updates`), and the app sends it again at the next launch.
@available(iOS 15.0, *)
actor StorePurchases {
    static let shared = StorePurchases()

    private var updates: Task<Void, Never>?
    /// The transactions handed to the app and not finished yet, by id.
    private var held: [UInt64: Transaction] = [:]

    /// Listens to `Transaction.updates` from the launch on (Apple asks for it: renewals, Ask to Buy approvals, purchases
    /// made on another device). Each transaction is handed to `deliver`.
    func listen(_ deliver: @escaping (StoreTransactionInfo) -> Void) {
        guard updates == nil else { return }
        updates = Task.detached(priority: .background) {
            for await result in Transaction.updates {
                let info = await StorePurchases.shared.hold(result)
                deliver(info)
            }
        }
    }

    /// Keeps a transaction until it is finished. An unverified one is handed over too: the server's check decides.
    private func hold(_ result: VerificationResult<Transaction>) -> StoreTransactionInfo {
        let transaction = result.unsafePayloadValue
        held[transaction.id] = transaction
        return StoreTransactionInfo(
            transactionId: String(transaction.id),
            originalTransactionId: String(transaction.originalID),
            productId: transaction.productID,
            jws: result.jwsRepresentation)
    }

    /// The products, with their price in the store's currency and language.
    func products(_ ids: [String]) async throws -> [Product] {
        try await Product.products(for: ids)
    }

    /// Any product id goes through: the yearly subscription and the two lifetime non-consumables (app.benthicdivelog.plus.lifetime, and
    /// app.benthicdivelog.plus.lifetime.desktop at 30 % off for Benthic Desktop buyers, task 651) are bought and restored the same way.
    /// The purchase sheet, with the account's appAccountToken in the purchase. The transaction is not finished here.
    func purchase(productId: String, appAccountToken: UUID) async -> StorePurchaseOutcome {
        do {
            guard let product = try await Product.products(for: [productId]).first else { return .unavailable }
            let result = try await product.purchase(options: [.appAccountToken(appAccountToken)])
            switch result {
            case .success(let verification):
                return .purchased(hold(verification))
            case .userCancelled:
                return .cancelled
            case .pending:
                return .pending
            @unknown default:
                return .failed("Unknown purchase result")
            }
        } catch StoreKitError.userCancelled {
            return .cancelled
        } catch {
            return .failed(error.localizedDescription)
        }
    }

    /// Finishes a transaction the server accepted. False when it is neither held nor unfinished.
    func finish(transactionId: UInt64) async -> Bool {
        if let transaction = held.removeValue(forKey: transactionId) {
            await transaction.finish()
            return true
        }
        for await result in Transaction.unfinished {
            let transaction = result.unsafePayloadValue
            if transaction.id == transactionId {
                await transaction.finish()
                return true
            }
        }
        return false
    }

    /// The transactions not finished yet: the app sends them to the server at launch.
    func unfinished() async -> [StoreTransactionInfo] {
        var list: [StoreTransactionInfo] = []
        for await result in Transaction.unfinished {
            list.append(hold(result))
        }
        return list
    }

    /// « Restaurer les achats »: `AppStore.sync()`, then the subscriptions and the lifetime (non-consumable) purchase held now: both appear in
    /// `Transaction.currentEntitlements`. A revoked one does not (its result is still handed over: the server decides).
    func sync() async -> StoreSyncOutcome {
        do {
            try await AppStore.sync()
        } catch StoreKitError.userCancelled {
            return .cancelled
        } catch {
            return .failed(error.localizedDescription)
        }
        var list: [StoreTransactionInfo] = []
        for await result in Transaction.currentEntitlements {
            list.append(hold(result))
        }
        return .done(list)
    }
}
