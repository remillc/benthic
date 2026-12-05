// SPDX-License-Identifier: GPL-2.0
package app.benthicdivelog.core

import android.app.Activity
import android.content.Context
import android.util.Log
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import org.json.JSONObject

/**
 * One purchase as the Benthic server checks it (POST /v1/purchases/google): the purchase token. `transactionId` and
 * `originalTransactionId` are the token too (it names the subscription through its renewals), so that the app's code,
 * written for the App Store's transactions, finishes it by the same id.
 */
data class PlayTransaction(val purchaseToken: String, val productId: String) {
    fun toJson(): JSONObject = JSONObject()
        .put("store", "google")
        .put("transactionId", purchaseToken)
        .put("originalTransactionId", purchaseToken)
        .put("productId", productId)
        .put("purchaseToken", purchaseToken)
        .put("jws", "")
}

/** What the purchase sheet answered. */
sealed class PlayPurchaseOutcome {
    data class Purchased(val transaction: PlayTransaction) : PlayPurchaseOutcome()
    object Cancelled : PlayPurchaseOutcome()
    object Pending : PlayPurchaseOutcome()
    object Unavailable : PlayPurchaseOutcome()
    data class Failed(val message: String) : PlayPurchaseOutcome()
}

/**
 * Benthic+ bought in Google Play (Play Billing Library). Nothing here decides a right: every purchase goes to the Benthic
 * server, which reads it from the Google Play Developer API and grants Benthic+. A purchase is acknowledged only when the app
 * says the server accepted it (`acknowledge`); until then Google Play keeps it in `queryPurchasesAsync` (and refunds it after
 * three days), and the app sends it again at the next launch. The account is put in the purchase as its obfuscated account id
 * (an opaque UUID the server gives; never the e-mail).
 *
 * Google Play's callbacks may come on any thread (the maps are concurrent); each public function answers once through its `done`.
 */
class GooglePlayBilling(context: Context, private val onPurchase: (PlayTransaction) -> Unit) {
    private val app = context.applicationContext
    @Volatile private var purchaseDone: ((PlayPurchaseOutcome) -> Unit)? = null
    /** The product details last read, by product id: launchBillingFlow needs them. */
    private val details = java.util.concurrent.ConcurrentHashMap<String, ProductDetails>()
    /** The purchases handed to the app and not acknowledged yet, by token. */
    private val held = java.util.concurrent.ConcurrentHashMap<String, Purchase>()

    private val listener = PurchasesUpdatedListener { result, purchases -> onPurchasesUpdated(result, purchases) }

    private val clientLazy = lazy {
        BillingClient.newBuilder(app)
            .setListener(listener)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection()
            .build()
    }
    private val client: BillingClient by clientLazy

    /** Runs `then` once connected; `fail` with the setup's answer when Google Play is not there (another store, no Play). */
    private fun connected(fail: (BillingResult) -> Unit, then: () -> Unit) {
        if (client.isReady) { then(); return }
        var answered = false
        client.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) {
                if (answered) return
                answered = true
                if (result.responseCode == BillingClient.BillingResponseCode.OK) then() else fail(result)
            }
            override fun onBillingServiceDisconnected() {
                // enableAutoServiceReconnection reconnects at the next call.
            }
        })
    }

    private fun unavailable(code: Int) = code == BillingClient.BillingResponseCode.BILLING_UNAVAILABLE ||
        code == BillingClient.BillingResponseCode.SERVICE_UNAVAILABLE ||
        code == BillingClient.BillingResponseCode.FEATURE_NOT_SUPPORTED ||
        code == BillingClient.BillingResponseCode.SERVICE_DISCONNECTED

    /** The yearly base plan's offer of a product: its token for the purchase, its price for the offer. */
    private fun basePlan(product: ProductDetails): ProductDetails.SubscriptionOfferDetails? {
        val offers = product.subscriptionOfferDetails ?: return null
        return offers.firstOrNull { it.offerId == null && it.basePlanId == BASE_PLAN } ?: offers.firstOrNull { it.offerId == null }
    }

    /** The price of the base plan in the store's currency and language (« 14,99 $ US »): its last (recurring) phase. */
    private fun displayPrice(product: ProductDetails): String =
        basePlan(product)?.pricingPhases?.pricingPhaseList?.lastOrNull()?.formattedPrice.orEmpty()

    /** The products, with their price. `done(available, [(id, displayPrice, displayName)])`. */
    fun products(ids: List<String>, done: (Boolean, List<Triple<String, String, String>>) -> Unit) {
        connected({ done(false, emptyList()) }) {
            val params = QueryProductDetailsParams.newBuilder().setProductList(ids.map {
                QueryProductDetailsParams.Product.newBuilder().setProductId(it).setProductType(BillingClient.ProductType.SUBS).build()
            }).build()
            client.queryProductDetailsAsync(params) { result, answer ->
                if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                    done(false, emptyList())
                    return@queryProductDetailsAsync
                }
                val list = answer.productDetailsList
                list.forEach { details[it.productId] = it }
                done(true, list.filter { basePlan(it) != null }.map { Triple(it.productId, displayPrice(it), it.name) })
            }
        }
    }

    /** The purchase sheet, with the account's obfuscated id in the purchase. The purchase is not acknowledged here. */
    fun purchase(activity: Activity, productId: String, accountId: String, done: (PlayPurchaseOutcome) -> Unit) {
        if (purchaseDone != null) { done(PlayPurchaseOutcome.Failed("A purchase is already open")); return }
        connected({ done(if (unavailable(it.responseCode)) PlayPurchaseOutcome.Unavailable else PlayPurchaseOutcome.Failed(it.debugMessage)) }) {
            withDetails(productId) { product ->
                val offer = product?.let { basePlan(it) }
                if (product == null || offer == null) { done(PlayPurchaseOutcome.Unavailable); return@withDetails }
                val params = BillingFlowParams.newBuilder()
                    .setProductDetailsParamsList(listOf(
                        BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(product).setOfferToken(offer.offerToken).build()))
                    .setObfuscatedAccountId(accountId)
                    .build()
                purchaseDone = done
                val result = client.launchBillingFlow(activity, params)
                if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                    purchaseDone = null
                    done(outcomeOfError(result))
                }
            }
        }
    }

    private fun withDetails(productId: String, then: (ProductDetails?) -> Unit) {
        details[productId]?.let { then(it); return }
        products(listOf(productId)) { _, _ -> then(details[productId]) }
    }

    private fun outcomeOfError(result: BillingResult): PlayPurchaseOutcome = when {
        result.responseCode == BillingClient.BillingResponseCode.USER_CANCELED -> PlayPurchaseOutcome.Cancelled
        unavailable(result.responseCode) -> PlayPurchaseOutcome.Unavailable
        else -> PlayPurchaseOutcome.Failed("Google Play: ${result.responseCode} ${result.debugMessage}")
    }

    private fun transactionOf(purchase: Purchase): PlayTransaction? {
        val product = purchase.products.firstOrNull() ?: return null
        held[purchase.purchaseToken] = purchase
        return PlayTransaction(purchase.purchaseToken, product)
    }

    /** The answer of the purchase sheet, and the purchases Google Play hands over later (a pending payment that cleared). */
    private fun onPurchasesUpdated(result: BillingResult, purchases: List<Purchase>?) {
        val waiting = purchaseDone
        purchaseDone = null
        val code = result.responseCode
        if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            // Already subscribed on this Google account: its purchase goes to the server, which says whose it is.
            owned { list ->
                val t = list.firstOrNull()
                waiting?.invoke(if (t != null) PlayPurchaseOutcome.Purchased(t) else PlayPurchaseOutcome.Failed("Already owned"))
            }
            return
        }
        if (code != BillingClient.BillingResponseCode.OK) {
            waiting?.invoke(outcomeOfError(result))
            return
        }
        var answered = false
        for (purchase in purchases.orEmpty()) {
            when (purchase.purchaseState) {
                Purchase.PurchaseState.PURCHASED -> {
                    val t = transactionOf(purchase) ?: continue
                    if (waiting != null && !answered) { answered = true; waiting(PlayPurchaseOutcome.Purchased(t)) } else onPurchase(t)
                }
                Purchase.PurchaseState.PENDING -> if (waiting != null && !answered) { answered = true; waiting(PlayPurchaseOutcome.Pending) }
                else -> {}
            }
        }
        if (waiting != null && !answered) waiting(PlayPurchaseOutcome.Failed("No purchase in the answer"))
    }

    /** The subscriptions Google Play holds for this Google account, paid (not pending). */
    private fun owned(done: (List<PlayTransaction>) -> Unit) {
        connected({ done(emptyList()) }) {
            val params = QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build()
            client.queryPurchasesAsync(params) { result, purchases ->
                if (result.responseCode != BillingClient.BillingResponseCode.OK) { done(emptyList()); return@queryPurchasesAsync }
                done(purchases.filter { it.purchaseState == Purchase.PurchaseState.PURCHASED }.mapNotNull { transactionOf(it) })
            }
        }
    }

    /**
     * « Restaurer »: queryPurchasesAsync, every paid subscription of this Google account (acknowledged or not). `done(null)`
     * when Google Play is not there.
     */
    fun restore(done: (List<PlayTransaction>?) -> Unit) {
        connected({ done(null) }) { owned { done(it) } }
    }

    /** The purchases not acknowledged yet: the app sends them to the server at launch. */
    fun unacknowledged(done: (List<PlayTransaction>) -> Unit) {
        owned { list -> done(list.filter { held[it.purchaseToken]?.isAcknowledged == false }) }
    }

    /** Acknowledges a purchase the server accepted. False when it is unknown or was acknowledged already. */
    fun acknowledge(token: String, done: (Boolean) -> Unit) {
        val known = held[token]
        if (known != null && known.isAcknowledged) { held.remove(token); done(false); return }
        connected({ done(false) }) {
            val params = AcknowledgePurchaseParams.newBuilder().setPurchaseToken(token).build()
            client.acknowledgePurchase(params) { result ->
                val ok = result.responseCode == BillingClient.BillingResponseCode.OK
                if (!ok) Log.w(TAG, "acknowledge: ${result.responseCode} ${result.debugMessage}")
                if (ok) held.remove(token)
                done(ok)
            }
        }
    }

    fun close() {
        if (clientLazy.isInitialized()) try { client.endConnection() } catch (_: Exception) {}
    }

    companion object {
        private const val TAG = "GooglePlayBilling"
        /** The base plan of Benthic+ (Play Console › Subscriptions › app.benthicdivelog.plus.yearly). */
        const val BASE_PLAN = "yearly"
    }
}
