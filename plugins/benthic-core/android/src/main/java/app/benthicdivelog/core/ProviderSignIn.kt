// SPDX-License-Identifier: GPL-2.0
package app.benthicdivelog.core

import android.app.Activity
import android.net.Uri
import android.os.CancellationSignal
import android.util.Base64
import android.util.Log
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.content.ContextCompat
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialManagerCallback
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import java.security.SecureRandom
import org.json.JSONObject

/**
 * « Continuer avec Google » and « Continuer avec Apple » on Android. Neither keeps anything on the device: the app sends what
 * comes back to the Benthic server, which checks it (the ID token's signature, audience and nonce).
 *
 * Both answer what the plugin's contract says (core-api.js, googleSignIn and appleSignIn): {action: "cancelled"|"unavailable"},
 * {action: "failed", message} or {action: "done", ...}. `done` is called once.
 */
object ProviderSignIn {
    private const val TAG = "Benthic"
    private const val APPLE_AUTH = "https://appleid.apple.com/auth/authorize"
    private val random = SecureRandom()

    /**
     * Google: Credential Manager's « Sign in with Google » (GetSignInWithGoogleOption): the account chooser, then an ID token made for
     * `serverClientId` (the Google Web client), with the raw `nonce` copied into it. The Android client (package and SHA-1 of the
     * signing key) must exist in the same Google Cloud project, or Google answers with a configuration error (reported as failed).
     */
    fun google(activity: Activity, serverClientId: String, nonce: String, done: (JSONObject) -> Unit) {
        val request = try {
            GetCredentialRequest.Builder()
                .addCredentialOption(GetSignInWithGoogleOption.Builder(serverClientId).setNonce(nonce).build())
                .build()
        } catch (e: Exception) {
            done(failed(e.message))
            return
        }
        CredentialManager.create(activity).getCredentialAsync(
            activity,
            request,
            CancellationSignal(),
            ContextCompat.getMainExecutor(activity),
            object : CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {
                override fun onResult(result: GetCredentialResponse) {
                    val credential = result.credential
                    if (credential !is CustomCredential || credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                        done(failed("Unexpected credential"))
                        return
                    }
                    try {
                        val google = GoogleIdTokenCredential.createFrom(credential.data)
                        done(
                            JSONObject().put("action", "done").put("idToken", google.idToken)
                                .put("email", google.id).put("name", google.displayName ?: ""),
                        )
                    } catch (e: GoogleIdTokenParsingException) {
                        done(failed("Invalid Google ID token"))
                    }
                }

                override fun onError(e: GetCredentialException) {
                    Log.w(TAG, "Google sign-in: ${e.type}")
                    done(
                        when (e) {
                            is GetCredentialCancellationException -> JSONObject().put("action", "cancelled")
                            is GetCredentialProviderConfigurationException -> JSONObject().put("action", "unavailable")
                            else -> failed(e.type)
                        },
                    )
                }
            },
        )
    }

    /** The Apple web sign-in being waited for: its state, and where to answer. */
    private class AppleWait(val state: String, val done: (JSONObject) -> Unit)

    @Volatile private var appleWait: AppleWait? = null

    /**
     * Apple, web flow: Apple's page in a Custom Tab with the Services ID, `form_post` to the Benthic server (`callbackUrl`, the Services
     * ID's return URL), whose page sends the browser on to benthic://auth/apple (state `app.<random>`; benthic-server
     * docs/sign-in-with-apple.md). `offerReturn` takes that link; `cancelIfStillWaiting` ends the wait when the diver closed the tab.
     */
    fun apple(activity: Activity, nonceHash: String, servicesId: String, callbackUrl: String, done: (JSONObject) -> Unit) {
        if (servicesId.isEmpty() || !callbackUrl.startsWith("https://")) {
            done(JSONObject().put("action", "unavailable"))
            return
        }
        appleWait?.done?.invoke(JSONObject().put("action", "cancelled"))
        val state = "app." + Base64.encodeToString(ByteArray(24).also { random.nextBytes(it) }, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
        val page = Uri.parse(APPLE_AUTH).buildUpon()
            .appendQueryParameter("response_type", "code id_token")
            .appendQueryParameter("response_mode", "form_post")
            .appendQueryParameter("client_id", servicesId)
            .appendQueryParameter("redirect_uri", callbackUrl)
            .appendQueryParameter("scope", "name email")
            .appendQueryParameter("state", state)
            .appendQueryParameter("nonce", nonceHash)
            .build()
        appleWait = AppleWait(state, done)
        try {
            CustomTabsIntent.Builder().build().launchUrl(activity, page)
        } catch (e: Exception) {
            appleWait = null
            done(failed(e.message))
        }
    }

    /** The link the browser came back with (benthic://auth/apple?...). True when it was the answer of an Apple sign-in. */
    fun offerReturn(data: Uri?): Boolean {
        if (data == null || data.scheme != "benthic" || data.host != "auth" || data.path != "/apple") return false
        val wait = appleWait ?: return true
        if (data.getQueryParameter("state") != wait.state) return true   // not the one this app asked for: ignored, the wait goes on
        appleWait = null
        val error = data.getQueryParameter("error")
        val token = data.getQueryParameter("id_token").orEmpty()
        if (error == "user_cancelled_authorize") {
            wait.done(JSONObject().put("action", "cancelled"))
            return true
        }
        if (error != null || token.isEmpty()) {
            wait.done(failed(error ?: "No identity token"))
            return true
        }
        // Apple gives the name, once, as {"name":{"firstName","lastName"},"email"}.
        var given = ""
        var family = ""
        var email = ""
        try {
            val user = JSONObject(data.getQueryParameter("user") ?: "{}")
            given = user.optJSONObject("name")?.optString("firstName", "").orEmpty()
            family = user.optJSONObject("name")?.optString("lastName", "").orEmpty()
            email = user.optString("email", "")
        } catch (_: Exception) {
            // A name that cannot be read is no reason to refuse the sign-in.
        }
        wait.done(
            JSONObject().put("action", "done").put("identityToken", token).put("authorizationCode", data.getQueryParameter("code") ?: "")
                .put("email", email).put("givenName", given).put("familyName", family),
        )
        return true
    }

    /** The app is in front again without the link: the diver closed the tab. Called a moment after onResume, which follows the link. */
    fun cancelIfStillWaiting() {
        val wait = appleWait ?: return
        appleWait = null
        wait.done(JSONObject().put("action", "cancelled"))
    }

    private fun failed(message: String?): JSONObject = JSONObject().put("action", "failed").put("message", message ?: "Sign-in failed")
}
