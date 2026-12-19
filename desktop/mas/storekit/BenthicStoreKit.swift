// SPDX-License-Identifier: GPL-2.0
// benthic-storekit: the signed App Store transactions of the Mac App Store build of Benthic (tasks 2026-12-12-586 and 587).
//
// The Benthic server grants Benthic Bureau only from StoreKit 2's `jwsRepresentation` (signed by Apple), which Electron's
// `inAppPurchase` does not give. This program lives next to the app's executable (Contents/MacOS/benthic-storekit), so that
// `Bundle.main` is the app; desktop/mas-store.cjs runs it once per question and reads one JSON object on stdout:
//
//   benthic-storekit entitlements [<productId>]   what the Apple account holds now (Transaction.currentEntitlements)
//   benthic-storekit all [<productId>]            every transaction, refunded ones included (Transaction.all)
//
//   -> {"transactions":[{"transactionId":"…","originalTransactionId":"…","productId":"…","jws":"…","revoked":false}]}
//   -> {"error":"…"} and exit code 1
//
// It decides nothing and finishes nothing: the purchase, the restore and finishing go through Electron's inAppPurchase.
import Foundation
import StoreKit

struct Line: Encodable {
    let transactionId: String
    let originalTransactionId: String
    let productId: String
    let jws: String
    let revoked: Bool
}

struct Answer: Encodable {
    let transactions: [Line]
}

func line(_ result: VerificationResult<Transaction>) -> Line {
    // An unverified transaction is given too: the server's check of Apple's signature decides.
    let t = result.unsafePayloadValue
    return Line(
        transactionId: String(t.id),
        originalTransactionId: String(t.originalID),
        productId: t.productID,
        jws: result.jwsRepresentation,
        revoked: t.revocationDate != nil)
}

func write(_ data: Data) {
    FileHandle.standardOutput.write(data)
    FileHandle.standardOutput.write("\n".data(using: .utf8)!)
}

func fail(_ message: String) -> Never {
    let text = (try? JSONSerialization.data(withJSONObject: ["error": message])) ?? Data()
    write(text)
    exit(1)
}

@main
struct BenthicStoreKit {
    static func main() async {
        let args = Array(CommandLine.arguments.dropFirst())
        guard let command = args.first else { fail("usage: benthic-storekit entitlements|all [productId]") }
        let product = args.count > 1 ? args[1] : ""
        var lines: [Line] = []
        switch command {
        case "entitlements":
            for await result in Transaction.currentEntitlements { lines.append(line(result)) }
        case "all":
            for await result in Transaction.all { lines.append(line(result)) }
        default:
            fail("unknown command \(command)")
        }
        if !product.isEmpty { lines = lines.filter { $0.productId == product } }
        do {
            write(try JSONEncoder().encode(Answer(transactions: lines)))
        } catch {
            fail("\(error)")
        }
    }
}
