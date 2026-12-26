// SPDX-License-Identifier: GPL-2.0
package app.benthicdivelog.core

import android.Manifest
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Base64
import android.util.Log
import android.view.WindowManager
import androidx.activity.result.ActivityResult
import androidx.core.content.ContextCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.io.File
import java.security.KeyStore
import java.security.cert.X509Certificate
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import org.json.JSONArray

/**
 * Bluetooth permissions, asked when the diver opens the download (never at
 * start): Android 12 and later, "Nearby devices" (scan, never used for
 * location, and connect); before, the location, without which Android
 * finds no Bluetooth Low Energy device.
 */
@CapacitorPlugin(
    name = "BenthicCore",
    permissions = [
        Permission(strings = [Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT], alias = "bluetooth"),
        Permission(strings = [Manifest.permission.ACCESS_FINE_LOCATION], alias = "bluetoothLocation"),
        // « Télécharger » of a trip's photo on Android 7 to 9 (declared up to API 28 in the manifest).
        Permission(strings = [Manifest.permission.WRITE_EXTERNAL_STORAGE], alias = "storage"),
        // Asked at first use, after Benthic's explanation (task 2026-12-26-679): the gauge camera, and the position (while
        // the app is in use only: no background location permission is declared).
        Permission(strings = [Manifest.permission.CAMERA], alias = "camera"),
        Permission(strings = [Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION], alias = "location"),
    ],
)
class BenthicCorePlugin : Plugin() {
    private val coreThread: ExecutorService = Executors.newSingleThreadExecutor()

    /** Network only (probeCloud): runs while the core thread loads the log. */
    private val networkThread: ExecutorService = Executors.newSingleThreadExecutor()

    /** Sends large answers to the web layer (their quoting is slow) without holding the core's thread. */
    private val resolveThread: ExecutorService = Executors.newSingleThreadExecutor()
    private val repoDir: File by lazy { File(context.filesDir, "carnet") }
    private val repo: String by lazy { "${repoDir.absolutePath}[main]" }
    private val credentialStore: CredentialStore by lazy { CredentialStore(context) }

    /** The user's own git repository, instead of the cloud account (see GitRemoteStore). */
    private val gitStore: GitRemoteStore by lazy { GitRemoteStore(context) }

    /** The Benthic server's session (release edition), see ServerSessionStore. */
    private val serverStore: ServerSessionStore by lazy { ServerSessionStore(context) }
    private val dataKeyFile: SealedFile by lazy { SealedFile(context, "benthic-data-key", "data-key.bin", legacyAlias = "opendives-data-key") }

    /**
     * An account being created or signed in to whose logbook does not exist
     * yet: kept in memory only, and stored once its logbook is created.
     */
    private var pendingAccount: Pair<String, String>? = null

    /**
     * Released once the system certificate authorities and the XSLT stylesheets
     * are set up. Calls that can reach the network wait for
     * it; the ones that start the logbook (see onCoreThread) do not, so that
     * the log is read while this work runs on its own thread.
     */
    private val setupDone = CountDownLatch(1)
    private val setupThread: ExecutorService = Executors.newSingleThreadExecutor()

    override fun load() {
        CrashReporter.install(context)
        // A file shared with the app before the web layer was up (cold start from « Share to »).
        offerSharedFiles(activity?.intent)
        offerAccessRequest(activity?.intent)
        // Staged files a killed app left behind (a logbook can be 100 MB): those older than half a day go.
        Thread {
            val limit = System.currentTimeMillis() - 12L * 3600 * 1000
            context.cacheDir.listFiles { f -> f.isFile && f.name.startsWith(IMPORT_PREFIX) && f.lastModified() < limit }?.forEach { it.delete() }
            // Shared files older than two days: the receiving app (a mail sent later in the background) is done with them.
            val shareLimit = System.currentTimeMillis() - 48L * 3600 * 1000
            File(context.cacheDir, SHARE_DIR).listFiles { f -> f.lastModified() < shareLimit }?.forEach { it.deleteRecursively() }
        }.start()
        listenForShareTarget()
        // The regions of the removed offline maps: their files and notification channel go.
        Thread { LegacyOfflineMaps.remove(context) }.start()
        val home = context.filesDir.absolutePath
        val caFile = File(context.cacheDir, "cacerts.pem")
        coreThread.execute {
            NativeCore.init(home)
            // The pieces of a big file the core reads for an import: "importProgress" events ({done, total}).
            NativeCore.setImportListener { json -> notifyListeners("importProgress", JSObject(json)) }
            // The messages of the cloud log's git work, while it syncs: "syncProgress" events ({message}).
            NativeCore.setSyncListener { message -> notifyListeners("syncProgress", JSObject().put("message", message)) }
            prefetchLogbook()
            setupThread.execute {
                val start = System.currentTimeMillis()
                // The file of the last start is used at once: reading Android's store
                // takes about half a second, which the start cannot wait for.
                val cached = caFile.length() > 0
                try {
                    try {
                        if (!cached) exportSystemCertificates(caFile)
                        NativeCore.setCaFile(withDevAuthority(caFile).absolutePath)
                    } catch (e: Exception) {
                        Log.e(TAG, "Cannot export the certificate authorities", e)
                    }
                    try {
                        // Subsurface's XSLT stylesheets (exports), copied once per app version.
                        val dir = File(context.filesDir, XSLT_DIR)
                        val version = context.packageManager.getPackageInfo(context.packageName, 0).lastUpdateTime
                        if (!dir.exists() || dir.lastModified() < version) {
                            dir.mkdirs()
                            for (name in context.assets.list(XSLT_DIR).orEmpty()) {
                                context.assets.open("$XSLT_DIR/$name").use { input -> File(dir, name).outputStream().use { input.copyTo(it) } }
                            }
                            dir.setLastModified(System.currentTimeMillis())
                        }
                        NativeCore.setXsltDir(dir.absolutePath)
                    } catch (e: Exception) {
                        Log.e(TAG, "Cannot install the XSLT stylesheets", e)
                    }
                } finally {
                    setupDone.countDown()
                    Log.i(TAG, "perf: certificates and stylesheets set up in ${System.currentTimeMillis() - start} ms (file kept: $cached)")
                }
                if (cached) {
                    // A system update or an authority installed by the diver changes the
                    // list: checked once the start is over, the new file used from then on.
                    try {
                        Thread.sleep(CERTIFICATES_RECHECK_MS)
                        val count = exportSystemCertificates(caFile)
                        if (count >= 0) {
                            NativeCore.setCaFile(withDevAuthority(caFile).absolutePath)
                            Log.i(TAG, "$count system certificate authorities exported")
                        }
                    } catch (e: Exception) {
                        Log.e(TAG, "Cannot export the certificate authorities", e)
                    }
                }
            }
        }
    }

    @PluginMethod
    fun importSample(call: PluginCall) = onCoreThread(call) {
        val sample = File(context.cacheDir, SAMPLE_ASSET)
        context.assets.open(SAMPLE_ASSET).use { input ->
            sample.outputStream().use { output -> input.copyTo(output) }
        }
        val count = NativeCore.importFile(sample.absolutePath, repo)
        sample.delete()
        Log.i(TAG, "importSample: $count dives saved to $repo")
        call.resolve(JSObject().put("count", count))
    }

    /**
     * The JSON made by the core is passed on as a string and parsed once, in
     * JavaScript: parsing it into JSObject here, then serialising it again
     * for the bridge, took a large part of the loading time.
     */
    @PluginMethod
    fun listDives(call: PluginCall) = onCoreThread(call) {
        val start = System.currentTimeMillis()
        val exists = NativeCore.logExists(repo)
        val json = if (exists) NativeCore.listDives(repo) else "[]"
        Log.i(TAG, "listDives: exists=$exists, ${json.length} chars from $repo, ${System.currentTimeMillis() - start} ms")
        call.resolve(JSObject().put("exists", exists).put("json", json))
    }

    /** Detail of one dive of the loaded log; `id` comes from listDives or listCloudDives. */
    @PluginMethod
    fun getDive(call: PluginCall) = onCoreThread(call) {
        val id = call.getInt("id")
        if (id == null) {
            call.reject("Missing dive id", "BAD_ARGUMENT")
            return@onCoreThread
        }
        // The text as the core wrote it, parsed in JavaScript (core-api.js): parsing it here into a JSObject took 430 to
        // 680 ms of the core's thread at start on a tablet, the core itself a few ms (start-up measures, 27 November 2026).
        val result = JSObject().put("json", NativeCore.getDive(id))
        resolveThread.execute { call.resolve(result) }
    }

    /** Planner settings as the core's preferences hold them (plan.cpp). */
    @PluginMethod
    fun plannerSetup(call: PluginCall) = onCoreThread(call) {
        call.resolve(JSObject().put("json", NativeCore.plannerSetup()))
    }

    /** Runs the core's planner; read only (see benthic.h, plan_dive). */
    @PluginMethod
    fun planDive(call: PluginCall) = onCoreThread(call) {
        val request = call.getObject("request")
        if (request == null) {
            call.reject("Missing plan request", "BAD_ARGUMENT")
            return@onCoreThread
        }
        call.resolve(JSObject().put("json", NativeCore.planDive(request.toString())))
    }

    /** The core's preferences shown in Settings (see get_prefs in benthic.h). */
    @PluginMethod
    fun getPrefs(call: PluginCall) = onCoreThread(call, afterSetup = false) {
        call.resolve(JSObject().put("json", NativeCore.getPrefs()))
    }

    /** Sets core preferences; `changes` is the flat JSON object of set_prefs(). */
    @PluginMethod
    fun setPrefs(call: PluginCall) = onCoreThread(call, afterSetup = false) {
        val changes = call.getObject("changes")
        if (changes == null) {
            call.reject("Missing changes", "BAD_ARGUMENT")
            return@onCoreThread
        }
        NativeCore.setPrefs(changes.toString())
        if (startRead && prefsSinceStart.size < 50) prefsSinceStart += JSObject(changes.toString()).toString()
        call.resolve()
    }

    /** Cylinder types of Settings: list, library, added (the diver's own types, from the cylinder-types files), defaults (the common sizes), add, size, remove, rename, delete (see benthic.h). */
    @PluginMethod
    fun cylinderTypes(call: PluginCall) = onCoreThread(call, afterSetup = false) {
        val json = NativeCore.cylinderTypes(
            call.getString("action").orEmpty(),
            call.getString("name").orEmpty(),
            call.getString("value").orEmpty(),
            call.getInt("ml") ?: 0,
            call.getInt("mbar") ?: 0,
        )
        call.resolve(JSObject().put("json", json))
    }

    /** Weight types of Settings: list, rename (in every dive), remove (see benthic.h). */
    @PluginMethod
    fun weightTypes(call: PluginCall) = onCoreThread(call, afterSetup = false) {
        val json = NativeCore.weightTypes(
            call.getString("action").orEmpty(),
            call.getString("name").orEmpty(),
            call.getString("value").orEmpty(),
        )
        call.resolve(JSObject().put("json", json))
    }

    /**
     * The Subsurface cloud account of this device: the one signed in to
     * (Android Keystore, see CredentialStore), or, for development, the
     * credentials of files/cloud-dev.env copied with adb (see app/README.md).
     * They are neither in the APK nor logged.
     *
     * configureCloud() sets the account, without network. Then probeCloud()
     * (server's head, network only) and listCloudDives({cached: true}) (the
     * device's copy, no network) can run at the same time.
     */
    @PluginMethod
    fun configureCloud(call: PluginCall) = onCoreThread(call, afterSetup = false) {
        call.resolve(configureAccount())
    }

    /**
     * Gives the core the account of this device: the user's own git repository when one was connected (it takes the
     * place of the cloud account; `email` is then the user name there), else the cloud account. configureCloud's
     * answer. Core thread only.
     */
    private fun configureAccount(): JSObject {
        val remote = gitStore.read()
        if (remote != null) {
            try {
                NativeCore.gitConfigure(remote.url.substringBeforeLast('['), remote.username, remote.token, remote.branch)
                return JSObject().put("available", true).put("email", remote.username).put("mode", "git")
                    .put("repository", remote.url.substringBeforeLast('[').substringAfter("://"))
            } catch (e: IllegalStateException) {
                Log.w(TAG, "The stored repository cannot be used: ${e.message}")
            }
        }
        val credentials = accountCredentials()
        if (credentials != null) NativeCore.cloudConfigure(credentials.first, credentials.second)
        // Write lock (docs/editing-and-sync-plan.md, section 4): writing to the
        // cloud is allowed only for the test account named in files/cloud-test.env.
        NativeCore.setCloudTestEmail(readTestEmail())
        // The account email is shown on the Account screen; the password never leaves the plugin.
        return JSObject().put("available", credentials != null).put("email", credentials?.first ?: "")
    }

    /** The early read of the logbook (prefetchLogbook): the settings and account it was read with, and its answer. */
    private class Prefetch(val prefs: List<String>, val account: String, val json: String)

    /** Set on the core thread by prefetchLogbook; taken or dropped by the first listCloudDives({cached: true}). */
    private var prefetched: Prefetch? = null

    /** The settings the web layer gave the core since the start, in order, as normalized JSON (setPrefs). */
    private val prefsSinceStart = mutableListOf<String>()

    /** True until the start's logbook read is answered: setPrefs records the settings until then. */
    private var startRead = true

    /**
     * Start-up (27 November 2026): the core reads the device's copy of the logbook as soon as Android starts the app,
     * while the WebView and the web layer start (about 1.5 s on a tablet), instead of when the web layer asks for it.
     * The read is the one the web layer would ask for: the settings it gave the core at the last start
     * (`bc.startCorePrefs`, written by settings.svelte.js), the same account, then cloud_list_cached_dives. Its answer
     * is used only when the web layer gives the core exactly those settings and the account is the same; otherwise the
     * logbook is read again, as before. Nothing is read without a remembered account (first launch, local logbook).
     */
    private fun prefetchLogbook() {
        coreThread.execute {
            try {
                val store = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE)
                if (store.getString("bc.repositoryAccount", null) == null && store.getString("bc.cloudAccount", null) == null) return@execute
                val text = store.getString("bc.startCorePrefs", null) ?: return@execute
                val list = JSONArray(text)
                val prefs = (0 until list.length()).map { JSObject(list.getJSONObject(it).toString()).toString() }
                val start = System.currentTimeMillis()
                for (changes in prefs) NativeCore.setPrefs(changes)
                val account = configureAccount()
                if (!account.optBoolean("available")) return@execute
                val json = NativeCore.cloudListCachedDives()
                if (json.isEmpty()) return@execute
                prefetched = Prefetch(prefs, account.toString(), json)
                Log.i(TAG, "perf: logbook read ahead in ${System.currentTimeMillis() - start} ms, ${json.length} chars")
            } catch (e: Exception) {
                // Nothing kept: the web layer's own read happens as before.
                prefetched = null
                Log.w(TAG, "Reading the logbook ahead", e)
            }
        }
    }

    /**
     * The early read, when it was made with the settings the web layer gave since the start and the account it
     * configured; else null (and the early read is dropped). Core thread only.
     */
    private fun takePrefetch(): String? {
        startRead = false
        val early = prefetched ?: return null
        prefetched = null
        val same = early.prefs == prefsSinceStart && early.account == configureAccount().toString()
        Log.i(TAG, "perf: logbook read ahead ${if (same) "used" else "dropped (settings or account changed)"}")
        return if (same) early.json else null
    }

    @PluginMethod
    fun probeCloud(call: PluginCall) {
        networkThread.execute {
            try {
                setupDone.await()
                val start = System.currentTimeMillis()
                val json = NativeCore.cloudProbe()
                val steps = JSObject(json)
                Log.i(
                    TAG,
                    "probeCloud: ${System.currentTimeMillis() - start} ms " +
                        "(connect ${steps.optLong("connectMs")} ms, list ${steps.optLong("listMs")} ms)",
                )
                call.resolve(JSObject().put("json", json))
            } catch (e: Exception) {
                Log.e(TAG, "Cloud probe error", e)
                call.reject(e.message, "CORE_ERROR", e)
            }
        }
    }

    /**
     * `cached: true` reads the device's copy only, without network (after
     * configureCloud); `json` is then empty when there is no copy yet.
     * Otherwise syncs with the server, then reads the log.
     */
    @PluginMethod
    fun listCloudDives(call: PluginCall) = onCoreThread(call, afterSetup = call.getBoolean("cached", false) != true) {
        val cached = call.getBoolean("cached", false) == true
        val start = System.currentTimeMillis()
        val early = if (cached) takePrefetch() else null
        val json = if (early != null) {
            early
        } else if (cached) {
            NativeCore.cloudListCachedDives()
        } else {
            if (gitStore.read() != null) {
                // Own git repository, set by configureCloud: the arguments are ignored.
                NativeCore.cloudListDives("", "")
            } else {
                val credentials = accountCredentials()
                if (credentials == null) {
                    call.resolve(JSObject().put("available", false))
                    return@onCoreThread
                }
                NativeCore.cloudListDives(credentials.first, credentials.second)
            }
        }
        Log.i(TAG, "listCloudDives(cached=$cached): ${json.length} chars, ${System.currentTimeMillis() - start} ms")
        // Quoting the logbook (800 kB) for the bridge took about a second on a tablet: done off the core's thread, which
        // the calls after it wait for (start-up measures, 27 November 2026).
        val result = JSObject().put("available", true).put("json", json)
        resolveThread.execute { call.resolve(result) }
    }

    /**
     * The previous version's cloud cache (`<files>/.subsurface/cloudstorage/<folder>`), read-only, without network or
     * credentials. action "list": the folders (id, branch, bytes, modified, dives); action "open" (id): loads that
     * folder's logbook into the core, as a log without address, and returns its dives.
     */
    @PluginMethod
    fun alphaCache(call: PluginCall) = onCoreThread(call, afterSetup = false) {
        val json = when (call.getString("action", "list")) {
            "open" -> NativeCore.alphaCacheOpen(call.getString("id", "") ?: "")
            else -> NativeCore.alphaCacheList()
        }
        call.resolve(JSObject().put("json", json))
    }

    /**
     * The versions of the configured logbook (benthic.h, history_call): options `action` ("info", "log", "stats", "diff",
     * "read", "files", "restore", "open", "close", "adopt") and `args` (strings). Reads the logbook's local repository;
     * "restore" adds a commit, "open" loads a version read only, "close" reads the logbook again, "adopt" brings in the
     * history of this device's own logbook (the folder is always this plugin's, whatever the page passes).
     */
    @PluginMethod
    fun history(call: PluginCall) = onCoreThread(call) {
        val action = call.getString("action", "") ?: ""
        val args = if (action == "adopt") arrayOf(repoDir.absolutePath) else call.getArray("args")?.toList<String>()?.toTypedArray() ?: emptyArray()
        call.resolve(JSObject().put("json", NativeCore.history(action, args)))
    }

    /** Local commits of the loaded cloud log not yet on the server (manual synchronisation). */
    @PluginMethod
    fun pendingChanges(call: PluginCall) = onCoreThread(call, afterSetup = false) {
        call.resolve(JSObject().put("json", NativeCore.pendingChanges()))
    }

    /**
     * Signs out: the core closes the log and forgets the account (and deletes
     * the device copy when asked, never with changes not sent), then the
     * stored credentials are forgotten (Android Keystore, and the
     * development file).
     */
    @PluginMethod
    fun signOut(call: PluginCall) = onCoreThread(call) {
        NativeCore.cloudSignOut(call.getBoolean("deleteCopy", false) == true)
        credentialStore.delete()
        gitStore.delete() // "Se déconnecter du dépôt": the token is erased from this device
        pendingAccount = null
        File(context.filesDir, DEV_CREDENTIALS).delete()
        Log.i(TAG, "signOut: credentials forgotten")
        call.resolve()
    }

    /**
     * Deletes the cloud account (see benthic.h). With keepDives, the dives
     * are first saved as a new log without account; once the server confirms,
     * it becomes the device's log and the previous one is kept aside, renamed.
     * The password is never logged.
     */
    @PluginMethod
    fun deleteAccount(call: PluginCall) = onCoreThread(call) {
        val password = call.getString("password").orEmpty()
        val keepDives = call.getBoolean("keepDives", true) == true
        val kept = File(context.filesDir, "carnet.new")
        if (kept.exists()) kept.deleteRecursively() // left by an earlier attempt
        val json = NativeCore.cloudDeleteAccount(password, if (keepDives) "${kept.absolutePath}[main]" else "")
        val deleted = JSObject(json).optBoolean("deleted")
        if (deleted) {
            credentialStore.delete()
            File(context.filesDir, DEV_CREDENTIALS).delete()
            if (keepDives) {
                if (repoDir.exists()) repoDir.renameTo(File(context.filesDir, "carnet.before-${System.currentTimeMillis()}"))
                kept.renameTo(repoDir)
            }
        } else if (kept.exists()) {
            kept.deleteRecursively()
        }
        Log.i(TAG, "deleteAccount: deleted=$deleted")
        call.resolve(JSObject().put("json", json))
    }

    /**
     * Signs in with typed credentials: the account is set, then the server
     * is asked for its log branch (cloud_probe), which checks the password.
     * Rejects with INCORRECT (credentials refused) or NETWORK; the previous
     * account is then set again. With a logbook on the server, the
     * credentials are stored (Android Keystore); without one (an account that
     * has no logbook yet), they wait in memory for createLog. Never logged.
     */
    @PluginMethod
    fun signIn(call: PluginCall) = onCoreThread(call) {
        // "email address MUST be lower case" (Subsurface-mobile).
        val email = call.getString("email").orEmpty().trim().lowercase()
        val password = call.getString("password").orEmpty()
        NativeCore.setCloudTestEmail(readTestEmail())
        NativeCore.cloudConfigure(email, password)
        val json = try {
            NativeCore.cloudProbe()
        } catch (e: IllegalStateException) {
            configureStoredAccount()
            val code = if (e.message?.contains("Credentials rejected") == true) "INCORRECT" else "NETWORK"
            Log.i(TAG, "signIn: $code")
            call.reject(code, code)
            return@onCoreThread
        }
        val exists = JSObject(json).optBoolean("exists")
        if (exists) {
            credentialStore.write(email, password)
            pendingAccount = null
        } else {
            pendingAccount = email to password
        }
        Log.i(TAG, "signIn: verified, logbook on the server: $exists")
        call.resolve(JSObject().put("exists", exists).put("email", email))
    }

    /**
     * New account, step 1 (cloud_create_account; a cloud write, under the
     * write lock). "need_pin": the server mailed a code, the credentials
     * wait in memory for verifyPin. "verified": the account already exists
     * with this password (sign in instead). "incorrect": refused.
     */
    @PluginMethod
    fun createAccount(call: PluginCall) = onCoreThread(call) {
        val email = call.getString("email").orEmpty().trim().lowercase()
        val password = call.getString("password").orEmpty()
        NativeCore.setCloudTestEmail(readTestEmail())
        val result = JSObject(NativeCore.cloudCreateAccount(email, password))
        val status = result.optString("status")
        if (status == "need_pin") pendingAccount = email to password
        // The server's reply never holds the password.
        Log.i(TAG, "createAccount: $status (HTTP ${result.optInt("http")}, ${result.optString("reply")})")
        call.resolve(JSObject().put("status", status).put("email", email))
    }

    // --- Own git repository instead of the cloud (spec, "Own git repository instead of the cloud") ---

    /**
     * Asks a repository server for its references (git_check): anonymous, or,
     * with a token, as for a push (checks the token and its right to write).
     * The token is the typed one, or, with `useStored`, the stored one (the
     * form that edits the repository, token left empty). Network only: runs
     * beside a load. Resolves `json` ({status, empty, branches}); rejects
     * with BAD_ADDRESS or BAD_CREDENTIALS. Nothing is stored or logged.
     */
    @PluginMethod
    fun gitCheck(call: PluginCall) {
        val url = call.getString("url").orEmpty()
        var username = call.getString("username").orEmpty().trim()
        var token = call.getString("token").orEmpty().trim()
        networkThread.execute {
            try {
                setupDone.await()
                if (call.getBoolean("useStored", false) == true && token.isEmpty()) {
                    val stored = gitStore.read()
                    if (stored != null) {
                        username = stored.username
                        token = stored.token
                    }
                }
                call.resolve(JSObject().put("json", NativeCore.gitCheck(url, username, token)))
            } catch (e: IllegalStateException) {
                // BAD_ADDRESS or BAD_CREDENTIALS, from the core.
                call.reject(e.message, e.message.orEmpty().substringBefore(':'))
            } catch (e: Exception) {
                Log.e(TAG, "Git check error", e)
                call.reject("CORE_ERROR", "CORE_ERROR")
            }
        }
    }

    // --- Git on the device (bgit.h): the working copies of the Benthic server's logbooks ---

    /** Git work runs on its own thread: it never waits for the core, and a long clone does not hold the others. */
    private val gitThread: ExecutorService = Executors.newSingleThreadExecutor()

    /** The working copies: `<files>/bgit/<dir>`, the folder @capacitor/filesystem calls `Directory.Data` + `bgit/<dir>`. */
    private val bgitRoot: File by lazy {
        val root = File(context.filesDir, "bgit")
        // The folder was `odgit` before the rename to Benthic (22 November 2026): renamed once, on first use.
        val legacy = File(context.filesDir, "odgit")
        if (legacy.exists() && !root.exists()) legacy.renameTo(root)
        root
    }

    /**
     * Runs one git call (options: `dir`, the working copy's name under bgit/) off the main thread and resolves
     * `json`; rejects with the error code (UNREACHABLE, REFUSED, REJECTED, CANCELLED, ...). The development server is
     * plain http: allowed in debuggable builds only. Progress goes out as "gitProgress" events ({dir, phase, done, total}).
     */
    private fun bgit(call: PluginCall, work: (String, DownloadListener) -> String) {
        val name = call.getString("dir").orEmpty()
        if (name.isEmpty() || name.startsWith("/") || name.contains("..") || name.contains("\\")) {
            call.reject("BAD_PATH", "BAD_PATH")
            return
        }
        gitThread.execute {
            try {
                setupDone.await()
                val debuggable = (context.applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0
                NativeCore.bgitAllowHttp(debuggable)
                val listener = DownloadListener { json ->
                    try {
                        notifyListeners("gitProgress", JSObject(json).put("dir", name))
                    } catch (e: Exception) {
                        // A progress report is never worth a failure.
                    }
                }
                call.resolve(JSObject().put("json", work(File(bgitRoot, name).absolutePath, listener)))
            } catch (e: IllegalStateException) {
                call.reject(e.message, e.message.orEmpty().substringBefore(':'))
            } catch (e: Exception) {
                Log.e(TAG, "Git error", e)
                call.reject("CORE_ERROR", "CORE_ERROR")
            }
        }
    }

    private fun PluginCall.paths(name: String = "paths"): Array<String> = getArray(name)?.toList<String>()?.toTypedArray() ?: emptyArray()

    /** Makes the working copy from a branch of the repository (options: url, dir, branch, username, token). */
    @PluginMethod
    fun bgitClone(call: PluginCall) {
        val url = call.getString("url").orEmpty()
        val branch = call.getString("branch").orEmpty()
        val user = call.getString("username").orEmpty()
        val token = call.getString("token").orEmpty()
        bgit(call) { dir, listener -> NativeCore.bgitClone(url, dir, branch, user, token, listener) }
    }

    /** Fetches the branch and merges it (options: dir, branch, username, token). */
    @PluginMethod
    fun bgitPull(call: PluginCall) {
        val branch = call.getString("branch").orEmpty()
        val user = call.getString("username").orEmpty()
        val token = call.getString("token").orEmpty()
        bgit(call) { dir, listener -> NativeCore.bgitPull(dir, branch, user, token, call.getString("authorName"), call.getString("authorEmail"), listener) }
    }

    /** Stages the files and commits (options: dir, paths, message, mergeParent). */
    @PluginMethod
    fun bgitCommit(call: PluginCall) {
        val paths = call.paths()
        val message = call.getString("message").orEmpty()
        bgit(call) { dir, _ ->
            NativeCore.bgitCommit(dir, paths, message, call.getString("authorName"), call.getString("authorEmail"), call.getString("mergeParent"))
        }
    }

    /** Sends the branch (options: dir, branch, username, token). */
    @PluginMethod
    fun bgitPush(call: PluginCall) {
        val branch = call.getString("branch").orEmpty()
        val user = call.getString("username").orEmpty()
        val token = call.getString("token").orEmpty()
        bgit(call) { dir, listener -> NativeCore.bgitPush(dir, branch, user, token, listener) }
    }

    @PluginMethod
    fun bgitStatus(call: PluginCall) {
        val paths = call.paths()
        bgit(call) { dir, _ -> NativeCore.bgitStatus(dir, paths) }
    }

    @PluginMethod
    fun bgitUnpushed(call: PluginCall) {
        val branch = call.getString("branch").orEmpty()
        bgit(call) { dir, _ -> NativeCore.bgitUnpushed(dir, branch) }
    }

    @PluginMethod
    fun bgitHead(call: PluginCall) {
        val branch = call.getString("branch").orEmpty()
        bgit(call) { dir, _ -> NativeCore.bgitHead(dir, branch) }
    }

    @PluginMethod
    fun bgitListFiles(call: PluginCall) {
        val prefix = call.getString("prefix").orEmpty()
        bgit(call) { dir, _ -> NativeCore.bgitListFiles(dir, prefix) }
    }

    /** Writes or deletes files in the working copy (options: dir, files: [{path, text|null}], null text = delete). */
    @PluginMethod
    fun bgitWrite(call: PluginCall) {
        val list = call.getArray("files")
        val paths = ArrayList<String>()
        val texts = ArrayList<String?>()
        if (list != null) {
            for (i in 0 until list.length()) {
                val item = list.optJSONObject(i)
                paths.add(item?.optString("path").orEmpty())
                texts.add(if (item == null || item.isNull("text")) null else item.getString("text"))
            }
        }
        bgit(call) { dir, _ -> NativeCore.bgitWrite(dir, paths.toTypedArray(), texts.toTypedArray()) }
    }

    /** The text of each path at HEAD (options: dir, paths). */
    @PluginMethod
    fun bgitRead(call: PluginCall) {
        val paths = call.paths()
        bgit(call) { dir, _ -> NativeCore.bgitRead(dir, paths) }
    }

    /** What changed between two commits (options: dir, fromCommit, toCommit; empty fromCommit = everything). */
    @PluginMethod
    fun bgitDiff(call: PluginCall) {
        val from = call.getString("fromCommit").orEmpty()
        val to = call.getString("toCommit").orEmpty()
        bgit(call) { dir, _ -> NativeCore.bgitDiff(dir, from, to) }
    }

    /** The paths the branch's history deleted (options: dir, branch, prefixes). */
    @PluginMethod
    fun bgitDeletedPaths(call: PluginCall) {
        val branch = call.getString("branch").orEmpty()
        val prefixes = call.paths("prefixes")
        bgit(call) { dir, _ -> NativeCore.bgitDeletedPaths(dir, branch, prefixes) }
    }

    /** The paths of every file at HEAD (options: dir). */
    @PluginMethod
    fun bgitFiles(call: PluginCall) {
        bgit(call) { dir, _ -> NativeCore.bgitFiles(dir) }
    }

    /** Removes the working copy's folder. */
    @PluginMethod
    fun bgitRemove(call: PluginCall) {
        bgit(call) { dir, _ ->
            NativeCore.bgitRemove(dir)
            "{}"
        }
    }

    /** Stops the running git call (it fails with CANCELLED). Runs at once, on the calling thread. */
    @PluginMethod
    fun bgitCancel(call: PluginCall) {
        NativeCore.bgitCancel()
        call.resolve()
    }

    /** Keeps the Benthic server's session (the e-mail sign-in's answer) in the Keystore; nothing is returned. */
    @PluginMethod
    fun serverSessionSave(call: PluginCall) {
        try {
            serverStore.write(
                ServerSession(
                    email = call.getString("email").orEmpty(),
                    sessionToken = call.getString("sessionToken").orEmpty(),
                    repositoryUrl = call.getString("repositoryUrl").orEmpty(),
                    branch = call.getString("branch").orEmpty(),
                    gitUsername = call.getString("gitUsername").orEmpty(),
                    gitToken = call.getString("gitToken").orEmpty(),
                ),
            )
            call.resolve()
        } catch (e: IllegalArgumentException) {
            call.reject("BAD_ARGUMENT", "BAD_ARGUMENT")
        } catch (e: Exception) {
            Log.e(TAG, "serverSessionSave failed", e)
            call.reject("CREDENTIALS_NOT_SAVED", "CREDENTIALS_NOT_SAVED")
        }
    }

    /** Who is signed in to the Benthic server, without any token. */
    @PluginMethod
    fun serverSessionInfo(call: PluginCall) {
        val stored = serverStore.read()
        call.resolve(
            JSObject()
                .put("signedIn", stored != null)
                .put("email", stored?.email.orEmpty())
                .put("repositoryUrl", stored?.repositoryUrl.orEmpty())
                .put("branch", stored?.branch.orEmpty()),
        )
    }

    /** The access to the repository (the git user name and token), for the download only. */
    @PluginMethod
    fun serverSessionAccess(call: PluginCall) {
        val stored = serverStore.read()
        if (stored == null) {
            call.reject("NOT_SIGNED_IN", "NOT_SIGNED_IN")
            return
        }
        call.resolve(
            JSObject()
                .put("repositoryUrl", stored.repositoryUrl)
                .put("branch", stored.branch)
                .put("username", stored.gitUsername)
                .put("token", stored.gitToken)
                .put("sessionToken", stored.sessionToken),
        )
    }

    /** The device's data keys for the sensitive items (section 11.5 of the architecture): base64 (one key, or the JSON keyring of
     *  lib/secret-box.js), or "" when there is none. */
    @PluginMethod
    fun dataKeyRead(call: PluginCall) {
        call.resolve(JSObject().put("key", dataKeyFile.read().orEmpty()))
    }

    @PluginMethod
    fun dataKeyWrite(call: PluginCall) {
        val key = call.getString("key").orEmpty()
        if (!Regex("[A-Za-z0-9+/=]{16,16384}").matches(key)) {
            call.reject("BAD_ARGUMENT", "BAD_ARGUMENT")
            return
        }
        try {
            dataKeyFile.write(key)
            call.resolve()
        } catch (e: Exception) {
            Log.e(TAG, "dataKeyWrite failed", e)
            call.reject("CREDENTIALS_NOT_SAVED", "CREDENTIALS_NOT_SAVED")
        }
    }

    /**
     * DEVELOPMENT ONLY (debuggable builds; refused otherwise): « Rejouer le premier lancement » as a full reset. The core closes
     * its log; the device logbook, the working copies of the server, every stored credential and the data key, the staged
     * imports and exports go. Kept: the alpha's cache (`.subsurface`, unless `keepAlpha` is false), the development
     * authority (`cacerts.pem`) and the stylesheets. No server is called.
     */
    @PluginMethod
    fun devResetApp(call: PluginCall) = onCoreThread(call) {
        val debuggable = (context.applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0
        if (!debuggable) {
            call.reject("NOT_DEBUG", "NOT_DEBUG")
            return@onCoreThread
        }
        val keepAlpha = call.getBoolean("keepAlpha", true) != false
        NativeCore.cloudSignOut(false)
        credentialStore.delete()
        gitStore.delete()
        serverStore.delete()
        dataKeyFile.delete()
        pendingAccount = null
        val files = context.filesDir
        files.listFiles()?.forEach { f ->
            val name = f.name
            val device = name == "carnet" || name.startsWith("carnet.") || name == "bgit" || name == DEV_CREDENTIALS
            val alpha = name == ".subsurface" && !keepAlpha
            if (device || alpha) f.deleteRecursively()
        }
        context.cacheDir.listFiles()?.forEach { f ->
            if (f.name.startsWith(IMPORT_PREFIX) || f.name == "import" || f.name == "exports" || f.name == SHARE_DIR) f.deleteRecursively()
        }
        Log.i(TAG, "devResetApp: device data erased (alpha kept: $keepAlpha)")
        call.resolve()
    }

    /** Signs out of the Benthic server: the tokens are erased from this device. */
    @PluginMethod
    fun serverSessionClear(call: PluginCall) {
        pushStream.close()
        serverStore.delete()
        call.resolve()
    }

    /** The push channel (lib/push-events.js): its lines and endings reach the page as `pushStream` events. */
    private val pushStream = PushStream { id, kind, line, status, message ->
        val data = JSObject().put("id", id).put("kind", kind).put("status", status)
        if (line != null) data.put("line", line)
        if (message != null) data.put("message", message)
        notifyListeners("pushStream", data)
    }

    /** Opens the Server-Sent Events stream on a background thread and returns at once (`id`, `url`, `token`). */
    @PluginMethod
    fun pushStreamOpen(call: PluginCall) {
        val id = call.getInt("id")
        val url = call.getString("url")
        val token = call.getString("token")
        if (id == null || url.isNullOrEmpty() || token.isNullOrEmpty() || !(url.startsWith("https://") || url.startsWith("http://"))) {
            call.reject("An id, an address and a token are needed", "BAD_ARGUMENT")
            return
        }
        pushStream.open(id, url, token)
        call.resolve()
    }

    @PluginMethod
    fun pushStreamClose(call: PluginCall) {
        pushStream.close(call.getInt("id"))
        call.resolve()
    }

    /** The stored repository without its token ({url, username, branch}), or empty: for the form that edits it. */
    @PluginMethod
    fun gitConfig(call: PluginCall) {
        val stored = gitStore.read()
        call.resolve(
            JSObject()
                .put("url", stored?.url?.substringBeforeLast('[').orEmpty())
                .put("username", stored?.username.orEmpty())
                .put("branch", stored?.branch.orEmpty()),
        )
    }

    /**
     * Uses the repository for the logbook: sets it in the core, asks the
     * server for the log branch, and, for a repository that holds no
     * reference at all (`empty`), creates the branch (the first push). The
     * address, user name, branch and token are then stored (Keystore). On any
     * failure the previous repository (or account) is set again and nothing is
     * stored. Rejects with BAD_ADDRESS, BAD_CREDENTIALS, BAD_BRANCH, DENIED,
     * NETWORK, NO_LOG (the branch is not in the repository), CREATE_FAILED.
     * The token is never logged.
     */
    @PluginMethod
    fun gitConnect(call: PluginCall) = onCoreThread(call) {
        val url = call.getString("url").orEmpty()
        val username = call.getString("username").orEmpty().trim()
        val branch = call.getString("branch").orEmpty().trim()
        val previous = gitStore.read()
        // The form that edits the repository leaves the token empty to keep it.
        val token = call.getString("token").orEmpty().trim().ifEmpty { previous?.token.orEmpty() }
        try {
            NativeCore.gitConfigure(url, username, token, branch)
            var created = false
            val exists = JSObject(NativeCore.cloudProbe()).optBoolean("exists")
            if (!exists) {
                if (call.getBoolean("empty", false) != true) throw IllegalStateException("NO_LOG")
                NativeCore.gitCreateLog()
                created = true
            }
            val address = url.trim().trimEnd('/')
            gitStore.write(GitRemote("$address[$branch]", username, branch, token))
            Log.i(TAG, "gitConnect: repository set, branch created: $created")
            call.resolve(JSObject().put("created", created))
        } catch (e: IllegalStateException) {
            restoreAfterFailedGitConnect(previous)
            val code = when {
                e.message?.contains("Credentials rejected") == true -> "DENIED"
                else -> e.message.orEmpty().substringBefore(':').ifEmpty { "CORE_ERROR" }
            }
            val final = gitFailureCode(code)
            Log.i(TAG, "gitConnect: $final")
            call.reject(final, final)
        }
    }

    /**
     * The code gitConnect rejects with. NETWORK only when the server could not be reached (the core's raw libgit2 message:
     * name, connection, TLS, timeout); a server that answered with an error is SERVER_ERROR, any other failure of the core
     * CORE_ERROR (10 December 2026: a refusal showed « Serveur injoignable »). Same mapping in Swift and desktop.js.
     */
    private fun gitFailureCode(code: String): String = when {
        code in GIT_CODES -> code
        code == "SERVER" -> "SERVER_ERROR"
        code != "NETWORK" && Regex("[A-Z][A-Z_]+").matches(code) -> "CORE_ERROR"
        else -> "NETWORK"
    }

    /** After a refused connection: the repository (or cloud account) the device had is set again. */
    private fun restoreAfterFailedGitConnect(previous: GitRemote?) {
        try {
            if (previous != null) {
                NativeCore.gitConfigure(previous.url.substringBeforeLast('['), previous.username, previous.token, previous.branch)
            } else {
                configureStoredAccount()
            }
        } catch (e: IllegalStateException) {
            // Nothing to set again.
        }
    }

    /** "Renvoyer le code": the same request as createAccount, for the account waiting for its code. */
    @PluginMethod
    fun resendCode(call: PluginCall) = onCoreThread(call) {
        val account = pendingAccount
        if (account == null) {
            call.reject("NO_ACCOUNT", "NO_ACCOUNT")
            return@onCoreThread
        }
        NativeCore.setCloudTestEmail(readTestEmail())
        val result = JSObject(NativeCore.cloudCreateAccount(account.first, account.second))
        val status = result.optString("status")
        Log.i(TAG, "resendCode: $status (HTTP ${result.optInt("http")}, ${result.optString("reply")})")
        call.resolve(JSObject().put("status", status))
    }

    /** New account, the confirmation code (cloud_verify_pin). "verified": the account is set (in memory). */
    @PluginMethod
    fun verifyPin(call: PluginCall) = onCoreThread(call) {
        val account = pendingAccount
        if (account == null) {
            call.reject("NO_ACCOUNT", "NO_ACCOUNT")
            return@onCoreThread
        }
        NativeCore.setCloudTestEmail(readTestEmail())
        val pin = call.getString("pin").orEmpty().trim()
        val result = JSObject(NativeCore.cloudVerifyPin(account.first, account.second, pin))
        val status = result.optString("status")
        if (status == "verified") NativeCore.cloudConfigure(account.first, account.second)
        Log.i(TAG, "verifyPin: $status (HTTP ${result.optInt("http")}, ${result.optString("reply")})")
        call.resolve(JSObject().put("status", status))
    }

    /** Downloads of divelogs.de waiting for the account's first logbook (app cache, deleted after use). */
    private fun importFile(path: String): File? {
        val file = File(path)
        return if (file.parentFile?.canonicalPath == context.cacheDir.canonicalPath && file.name.startsWith(IMPORT_PREFIX)) file else null
    }

    /**
     * Import, step 1: downloads the divelogs.de logbook once into the app's
     * cache. `user` and `password` are only passed to the core, never kept or
     * logged. Writes {dives, path}; with no dive, no file (path empty). `ids` (optional): one batch of the
     * list divelogsCheck gave, the app's download batch by batch (its progress).
     */
    @PluginMethod
    fun divelogsDownload(call: PluginCall) = onCoreThread(call) {
        val target = File(context.cacheDir, "$IMPORT_PREFIX${System.currentTimeMillis()}.dld")
        val ids = call.paths("ids").joinToString(",")
        try {
            val result = JSObject(
                NativeCore.divelogsDownload(call.getString("user").orEmpty(), call.getString("password").orEmpty(), ids, target.absolutePath),
            )
            val dives = result.optInt("dives")
            Log.i(TAG, "divelogsDownload: $dives dives")
            call.resolve(JSObject().put("dives", dives).put("path", if (dives > 0) target.absolutePath else ""))
        } catch (e: Exception) {
            target.delete()
            throw e
        }
    }

    /**
     * Step 2's "Continuer" with divelogs.de: checks the credentials before
     * the import starts (divelogs_check), {dives, ids}. Rejects with LOGIN_FAILED,
     * NETWORK… The credentials are only passed to the core.
     */
    @PluginMethod
    fun divelogsCheck(call: PluginCall) = onCoreThread(call) {
        call.resolve(JSObject(NativeCore.divelogsCheck(call.getString("user").orEmpty(), call.getString("password").orEmpty())))
    }

    /**
     * Step 2's "Depuis un fichier": the file picked in the web layer is written to the app's cache for the
     * import steps (importCount, createLog, importDives); {path}. A big file comes in pieces, never as one
     * string (the bridge and the Java heap cannot hold a logbook): the first call (`name`, base64 `data` of the
     * first piece) creates the file, the next ones give `path` and `append: true` to add their piece.
     */
    @PluginMethod
    fun stageImport(call: PluginCall) = onCoreThread(call) {
        val data = call.getString("data")
        if (data == null) {
            call.reject("BAD_REQUEST", "BAD_REQUEST")
            return@onCoreThread
        }
        if (call.getBoolean("append", false) == true) {
            val file = importFile(call.getString("path").orEmpty())
            if (file == null || !file.exists()) {
                call.reject("BAD_REQUEST", "BAD_REQUEST")
                return@onCoreThread
            }
            java.io.FileOutputStream(file, true).use { it.write(Base64.decode(data, Base64.DEFAULT)) }
            call.resolve(JSObject().put("path", file.absolutePath))
            return@onCoreThread
        }
        val file = newStagedFile(call.getString("name").orEmpty())
        file.writeBytes(Base64.decode(data, Base64.DEFAULT))
        call.resolve(JSObject().put("path", file.absolutePath))
    }

    /** A new file in the cache that the import calls accept (importFile): a unique name that keeps the extension. */
    private fun newStagedFile(name: String): File {
        val clean = File(name).name.replace(Regex("[^A-Za-z0-9._-]"), "_").ifEmpty { "import.xml" }
        return File(context.cacheDir, "$IMPORT_PREFIX${System.nanoTime()}-$clean")
    }

    // --- Dive photos and videos (DiveMedia.kt; docs/architecture.md, 11.6) ---

    private val diveMedia by lazy { DiveMedia(context) }

    /** Runs a media call off the main thread; a failure rejects with its code. */
    private fun mediaCall(call: PluginCall, block: () -> JSObject) {
        Thread {
            try {
                call.resolve(block())
            } catch (e: DiveMedia.Failure) {
                call.reject(e.code, e.code)
            } catch (e: Exception) {
                Log.e(TAG, "media", e)
                call.reject("FAILED", "FAILED", e)
            }
        }.start()
    }

    /** A staged file becomes the object of its content: {hash, size}. */
    @PluginMethod
    fun mediaAdopt(call: PluginCall) = mediaCall(call) {
        val staged = importFile(call.getString("path").orEmpty()) ?: throw DiveMedia.Failure("BAD_REQUEST")
        val (hash, size) = diveMedia.adopt(staged)
        JSObject().put("hash", hash).put("size", size)
    }

    /** Small bytes (a thumbnail), base64: {hash, size}. */
    @PluginMethod
    fun mediaPutBytes(call: PluginCall) = mediaCall(call) {
        val (hash, size) = diveMedia.putBytes(call.getString("data").orEmpty())
        JSObject().put("hash", hash).put("size", size)
    }

    /** {exists, size, path}. */
    @PluginMethod
    fun mediaStat(call: PluginCall) = mediaCall(call) {
        val file = diveMedia.stat(call.getString("hash"))
        JSObject().put("exists", file != null).put("size", file?.length() ?: 0L).put("path", file?.absolutePath ?: "")
    }

    /** PUT of the object to a signed URL, streamed from the file: {status}. */
    @PluginMethod
    fun mediaUpload(call: PluginCall) = mediaCall(call) {
        val headers = HashMap<String, String>()
        call.getObject("headers")?.let { h -> h.keys().forEach { k -> headers[k] = h.getString(k).orEmpty() } }
        JSObject().put("status", diveMedia.upload(call.getString("hash"), call.getString("url").orEmpty(), headers))
    }

    /** GET of a signed URL into the media folder, checked against the hash: {size}. */
    @PluginMethod
    fun mediaDownload(call: PluginCall) = mediaCall(call) {
        JSObject().put("size", diveMedia.download(call.getString("hash"), call.getString("url").orEmpty()))
    }

    @PluginMethod
    fun mediaDelete(call: PluginCall) = mediaCall(call) {
        diveMedia.delete(call.getString("hash"))
        JSObject()
    }

    /**
     * A piece of a staged file, base64 (at most 4 MB): {data, size}. The web layer reads a big logbook this way
     * to look at its beginning or to scan it; the whole file never crosses the bridge.
     */
    @PluginMethod
    fun readFileChunk(call: PluginCall) = onCoreThread(call) {
        val file = importFile(call.getString("path").orEmpty())
        if (file == null || !file.exists()) {
            call.reject("BAD_REQUEST", "BAD_REQUEST")
            return@onCoreThread
        }
        val offset = call.data.optLong("offset", 0L).coerceAtLeast(0L)
        val length = (call.getInt("length") ?: 65536).coerceIn(0, MAX_CHUNK)
        val buffer = ByteArray(length)
        var read = 0
        java.io.RandomAccessFile(file, "r").use { raf ->
            raf.seek(offset)
            while (read < length) {
                val n = raf.read(buffer, read, length - read)
                if (n < 0) break
                read += n
            }
        }
        call.resolve(JSObject().put("data", Base64.encodeToString(buffer, 0, read, Base64.NO_WRAP)).put("size", file.length()))
    }

    /**
     * A new staged file made of pieces: `parts` is a list of {path, start, end} (a byte range of a staged file)
     * and {text} (literal text, UTF-8), copied in order with a small buffer. Used to put the sites a dives file
     * lacks into it without reading the whole file into memory. {path}.
     */
    @PluginMethod
    fun assembleFile(call: PluginCall) = onCoreThread(call) {
        val parts = call.getArray("parts")
        if (parts == null || parts.length() == 0) {
            call.reject("BAD_REQUEST", "BAD_REQUEST")
            return@onCoreThread
        }
        val target = newStagedFile(call.getString("name").orEmpty())
        try {
            java.io.FileOutputStream(target).use { out ->
                val buffer = ByteArray(64 * 1024)
                for (i in 0 until parts.length()) {
                    val part = parts.getJSONObject(i)
                    if (part.has("text")) {
                        out.write(part.getString("text").toByteArray(Charsets.UTF_8))
                        continue
                    }
                    val source = importFile(part.optString("path"))
                    if (source == null || !source.exists()) throw IllegalArgumentException("BAD_REQUEST")
                    val start = part.optLong("start", 0L)
                    var left = part.optLong("end", source.length()) - start
                    java.io.RandomAccessFile(source, "r").use { raf ->
                        raf.seek(start)
                        while (left > 0) {
                            val n = raf.read(buffer, 0, minOf(buffer.size.toLong(), left).toInt())
                            if (n < 0) break
                            out.write(buffer, 0, n)
                            left -= n
                        }
                    }
                }
            }
            call.resolve(JSObject().put("path", target.absolutePath))
        } catch (e: Exception) {
            target.delete()
            call.reject("BAD_REQUEST", "BAD_REQUEST")
        }
    }

    /** Import, step 2: reads the downloaded file (read-only), {dives}. */
    @PluginMethod
    fun importCount(call: PluginCall) = onCoreThread(call) {
        val file = importFile(call.getString("path").orEmpty())
        if (file == null) {
            call.reject("BAD_REQUEST", "BAD_REQUEST")
            return@onCoreThread
        }
        call.resolve(JSObject(NativeCore.importCount(file.absolutePath)))
    }

    /**
     * A CSV file with the column mapping chosen in the web layer (import_csv in benthic.h). `path` and
     * `companionPath` (Poseidon MkVI: the .txt of the dive) are files staged with stageImport; `params` is
     * the mapping as JSON text. With `dryRun` nothing is added and the answer is the preview
     * ({dives:[{when, durationSeconds, maxDepthMm, profile}]}); otherwise the dives are imported, one
     * undoable step. Rejects with IMPORT_FAILED, NO_DIVES, BAD_REQUEST.
     */
    @PluginMethod
    fun importCsv(call: PluginCall) = onCoreThread(call) {
        val file = importFile(call.getString("path").orEmpty())
        val companionPath = call.getString("companionPath").orEmpty()
        val companion = if (companionPath.isEmpty()) null else importFile(companionPath)
        if (file == null || (companionPath.isNotEmpty() && companion == null)) {
            call.reject("BAD_REQUEST", "BAD_REQUEST")
            return@onCoreThread
        }
        val name = File(call.getString("name").orEmpty()).name.ifEmpty { "import.csv" }
        call.resolve(
            JSObject().put(
                "json",
                NativeCore.importCsv(
                    file.absolutePath,
                    companion?.absolutePath.orEmpty(),
                    call.getString("params").orEmpty(),
                    name,
                    call.getBoolean("dryRun", true) == true,
                ),
            ),
        )
    }

    /** iCloud Drive exists on iOS only (task 2026-11-16-261): Android never offers it and rejects if it is asked. */
    @PluginMethod
    fun createIcloudLogbook(call: PluginCall) {
        call.reject("NOT_AVAILABLE", "NOT_AVAILABLE")
    }

    /** Cancelled or failed import: the downloaded file is deleted. */
    @PluginMethod
    fun discardImport(call: PluginCall) = onCoreThread(call) {
        importFile(call.getString("path").orEmpty())?.delete()
        call.resolve()
    }

    /**
     * First logbook of the account just created or signed in to
     * (cloud_create_log, the only step that writes to the account): "empty";
     * "import", the file downloaded by divelogsDownload (`path`, deleted
     * afterwards); or "device", the logbook of this device. The account's
     * credentials are then stored.
     */
    @PluginMethod
    fun createLog(call: PluginCall) = onCoreThread(call) {
        val account = pendingAccount
        if (account == null) {
            call.reject("NO_ACCOUNT", "NO_ACCOUNT")
            return@onCoreThread
        }
        NativeCore.setCloudTestEmail(readTestEmail())
        NativeCore.cloudConfigure(account.first, account.second)
        val source = call.getString("source").orEmpty()
        var download: File? = null
        val importPath = when (source) {
            "import" -> {
                download = importFile(call.getString("path").orEmpty())
                if (download == null) {
                    call.reject("BAD_REQUEST", "BAD_REQUEST")
                    return@onCoreThread
                }
                download.absolutePath
            }
            "device" -> if (NativeCore.logExists(repo)) repo else ""
            "empty" -> ""
            else -> {
                call.reject("BAD_REQUEST", "BAD_REQUEST")
                return@onCoreThread
            }
        }
        try {
            val json = NativeCore.cloudCreateLog(importPath)
            credentialStore.write(account.first, account.second)
            pendingAccount = null
            Log.i(TAG, "createLog($source): created")
            call.resolve(JSObject().put("json", json))
        } finally {
            download?.delete()
        }
    }

    /** Edits one dive as one undoable step; `changes` is the JSON object of edit_dive(). */
    @PluginMethod
    fun editDive(call: PluginCall) = onCoreThread(call) {
        val id = call.getInt("id")
        val changes = call.getObject("changes")
        if (id == null || changes == null) {
            call.reject("Missing id or changes", "BAD_ARGUMENT")
            return@onCoreThread
        }
        call.resolve(JSObject().put("json", NativeCore.editDive(id, changes.toString())))
    }

    /** A trip of the loaded log; its id comes from listDives and is valid until the next load. */
    @PluginMethod
    fun getTrip(call: PluginCall) = onCoreThread(call) {
        call.resolve(JSObject().put("json", NativeCore.getTrip(call.getInt("tripId") ?: 0)))
    }

    /** One undoable trip change (see benthic.h): location, notes, remove, split, merge, add, ungroup, create. */
    @PluginMethod
    fun tripAction(call: PluginCall) = onCoreThread(call) {
        val ids = call.getArray("diveIds")?.toList<Int>()?.toIntArray()
        val json = NativeCore.tripAction(
            call.getString("action").orEmpty(),
            call.getInt("tripId") ?: 0,
            call.getInt("diveId") ?: 0,
            call.getInt("otherId") ?: 0,
            ids,
            call.getString("value").orEmpty(),
        )
        call.resolve(JSObject().put("json", json))
    }

    @PluginMethod
    fun undo(call: PluginCall) = onCoreThread(call) {
        call.resolve(JSObject().put("json", NativeCore.undo(call.getBoolean("redo", false) == true)))
    }

    /** Local save, then for a cloud log the sync of Subsurface-mobile (fetch, merge, push). */
    @PluginMethod
    fun syncChanges(call: PluginCall) = onCoreThread(call) {
        val json = NativeCore.sync()
        Log.i(TAG, "syncChanges: $json")
        call.resolve(JSObject().put("json", json))
    }

    /** The dives of the log in memory, without loading anything (after a sync that reloaded it). */
    @PluginMethod
    fun listLoadedDives(call: PluginCall) = onCoreThread(call) {
        call.resolve(JSObject().put("json", NativeCore.listLoadedDives()))
    }

    /** Local save only, without network (manual synchronisation). */
    @PluginMethod
    fun saveLocal(call: PluginCall) = onCoreThread(call) {
        NativeCore.saveLocal()
        call.resolve()
    }

    /**
     * A site uuid (an unsigned 32-bit number). Capacitor's getLong returns null
     * for a number small enough to be parsed as an Integer, so read any Number.
     */
    private fun PluginCall.uuid(name: String): Long = (data.opt(name) as? Number)?.toLong() ?: 0L

    /** Read-only tools (see benthic.h): cylinders (types), weights (types), desaturation. */
    @PluginMethod
    fun toolQuery(call: PluginCall) = onCoreThread(call) {
        val json = NativeCore.toolQuery(call.getString("kind").orEmpty())
        call.resolve(JSObject().put("json", json))
    }

    /** Read-only site queries (see benthic.h): list, site, nearby, duplicates, without. */
    @PluginMethod
    fun siteQuery(call: PluginCall) = onCoreThread(call) {
        val json = NativeCore.siteQuery(
            call.getString("kind").orEmpty(),
            call.uuid("uuid"),
            call.getInt("lat") ?: 0,
            call.getInt("lon") ?: 0,
            call.getInt("a") ?: 0,
            call.getInt("b") ?: 0,
            call.getString("text").orEmpty(),
        )
        call.resolve(JSObject().put("json", json))
    }

    /**
     * Read-only free filter (see benthic.h): kind "options", or "dives" with
     * fulltext, mode and rules [{type, stringMode, rangeMode, negate, data}].
     */
    @PluginMethod
    fun filterQuery(call: PluginCall) = onCoreThread(call) {
        val rules = mutableListOf<String>()
        val list = call.getArray("rules")
        if (list != null) {
            for (i in 0 until list.length()) {
                val rule = list.getJSONObject(i)
                rules.add(rule.optString("type"))
                rules.add(rule.optString("stringMode"))
                rules.add(rule.optString("rangeMode"))
                rules.add(if (rule.optBoolean("negate")) "1" else "0")
                rules.add(rule.optString("data"))
            }
        }
        val json = NativeCore.filterQuery(
            call.getString("kind").orEmpty(),
            call.getString("fulltext").orEmpty(),
            call.getString("mode").orEmpty(),
            rules.toTypedArray(),
        )
        call.resolve(JSObject().put("json", json))
    }

    /** The five strings per rule that the native side takes (see filterQuery). */
    private fun PluginCall.flatRules(): Array<String> {
        val rules = mutableListOf<String>()
        val list = getArray("rules") ?: return rules.toTypedArray()
        for (i in 0 until list.length()) {
            val rule = list.getJSONObject(i)
            rules.add(rule.optString("type"))
            rules.add(rule.optString("stringMode"))
            rules.add(rule.optString("rangeMode"))
            rules.add(if (rule.optBoolean("negate")) "1" else "0")
            rules.add(rule.optString("data"))
        }
        return rules.toTypedArray()
    }

    /** Logs a dive by hand (create_dive): one undoable step. */
    @PluginMethod
    fun createDive(call: PluginCall) = onCoreThread(call) {
        val fields = call.getObject("fields")
        if (fields == null) {
            call.reject("Missing fields", "BAD_ARGUMENT")
            return@onCoreThread
        }
        call.resolve(JSObject().put("json", NativeCore.createDive(fields.toString())))
    }

    /** Whether the device is on Wi-Fi or Ethernet (the WebView does not say). */
    /** A Nominatim request, sent with the app's identification (its usage policy; a WebView cannot set it). */
    @PluginMethod
    fun placesSearch(call: PluginCall) {
        val url = call.getString("url")
        if (url == null || !url.startsWith("https://nominatim.openstreetmap.org/")) {
            call.reject("Bad address", "BAD_ARGUMENT")
            return
        }
        networkThread.execute {
            try {
                val connection = java.net.URL(url).openConnection() as java.net.HttpURLConnection
                try {
                    connection.connectTimeout = 15_000
                    connection.readTimeout = 15_000
                    connection.setRequestProperty("User-Agent", userAgent)
                    connection.setRequestProperty("Accept", "application/json")
                    val status = connection.responseCode
                    val body = if (status in 200..299) connection.inputStream.bufferedReader().use { it.readText() } else ""
                    call.resolve(JSObject().put("status", status).put("body", body))
                } finally {
                    connection.disconnect()
                }
            } catch (e: Exception) {
                call.reject(e.message ?: "Cannot reach the server", "NETWORK")
            }
        }
    }

    /** Error reports (task #102): the crash saved before the app died, as JSON text (empty when none). Nothing is sent from here. */
    @PluginMethod
    fun pendingCrashReport(call: PluginCall) {
        call.resolve(JSObject().put("json", CrashReporter.pending(context)))
    }

    @PluginMethod
    fun clearCrashReport(call: PluginCall) {
        CrashReporter.clear(context)
        call.resolve()
    }

    /** Error reports (task 2026-12-06-528): memory, free storage and install time, for the web layer's report. */
    @PluginMethod
    fun reportDeviceInfo(call: PluginCall) {
        call.resolve(JSObject.fromJSONObject(CrashReporter.deviceInfo(context)))
    }

    @PluginMethod
    fun networkStatus(call: PluginCall) {
        val manager = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val capabilities = manager.getNetworkCapabilities(manager.activeNetwork)
        val wifi = capabilities != null &&
            (capabilities.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || capabilities.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET))
        call.resolve(JSObject().put("wifi", wifi))
    }

    /**
     * The system contrast level (Settings › Accessibility › Contrast), Android 14 and
     * later: 0 by default, up to 1; the app turns to high contrast above 0.5
     * (task 2026-11-14-149). Older systems answer 0.
     */
    @PluginMethod
    fun contrastLevel(call: PluginCall) {
        val level = if (Build.VERSION.SDK_INT >= 34) {
            (context.getSystemService(Context.UI_MODE_SERVICE) as android.app.UiModeManager).contrast
        } else 0f
        call.resolve(JSObject().put("level", level.toDouble()))
    }

    override fun handleOnDestroy() {
        shareTargetReceiver?.let { runCatching { context.unregisterReceiver(it) } }
        shareTargetReceiver = null
        pushStream.close()
        playBilling.close()
        super.handleOnDestroy()
    }

    /** `Benthic/<versionName> (dive log app; <repository>)`: no personal data. */
    private val userAgent: String
        get() {
            val version = try {
                context.packageManager.getPackageInfo(context.packageName, 0).versionName
            } catch (e: Exception) {
                null
            }
            return "Benthic/${version ?: "unknown"} (dive log app; https://github.com/remillc/benthic)"
        }

    /** Takes back the last conflict choice while it is not sent. */
    @PluginMethod
    fun cancelConflictResolution(call: PluginCall) = onCoreThread(call) {
        NativeCore.cancelConflictResolution()
        call.resolve()
    }

    /** The computers the logbook's dives come from (dive_computers). */
    @PluginMethod
    fun diveComputers(call: PluginCall) = onCoreThread(call) {
        call.resolve(JSObject().put("json", NativeCore.diveComputers()))
    }

    /** One undoable change on a computer of the logbook: rename, remove, merge. */
    @PluginMethod
    fun diveComputerAction(call: PluginCall) = onCoreThread(call) {
        val json = NativeCore.diveComputerAction(
            call.getString("action").orEmpty(),
            call.getString("model").orEmpty(),
            call.getString("serial").orEmpty(),
            call.getString("value").orEmpty(),
            call.getString("intoModel").orEmpty(),
            call.getString("intoSerial").orEmpty(),
        )
        call.resolve(JSObject().put("json", json))
    }

    /** The planned dives, listed by the planner only (list_plans). */
    @PluginMethod
    fun listPlans(call: PluginCall) = onCoreThread(call) {
        call.resolve(JSObject().put("json", NativeCore.listPlans()))
    }

    /** Saves a plan as a planned dive, or replaces one (save_plan): one undoable step. */
    @PluginMethod
    fun savePlan(call: PluginCall) = onCoreThread(call) {
        val request = call.getObject("request")
        if (request == null) {
            call.reject("Missing request", "BAD_ARGUMENT")
            return@onCoreThread
        }
        call.resolve(JSObject().put("json", NativeCore.savePlan(request.toString(), call.getInt("replaceId") ?: 0, call.getString("title") ?: "")))
    }

    /** Deletes a dive (delete_dive): one undoable step. */
    @PluginMethod
    fun deleteDive(call: PluginCall) = onCoreThread(call) {
        // One dive ("id") or several ("ids"), one undoable step.
        val ids = call.getArray("ids")?.toList<Int>()?.toIntArray() ?: call.getInt("id")?.let { intArrayOf(it) }
        if (ids == null || ids.isEmpty()) {
            call.reject("Missing id", "BAD_ARGUMENT")
            return@onCoreThread
        }
        call.resolve(JSObject().put("json", NativeCore.deleteDive(ids)))
    }

    /** Merges dives into one (merge_dives): one undoable step. */
    @PluginMethod
    fun mergeDives(call: PluginCall) = onCoreThread(call) {
        val ids = call.getArray("ids")?.toList<Int>()?.toIntArray()
        if (ids == null || ids.size < 2) {
            call.reject("Missing ids", "BAD_ARGUMENT")
            return@onCoreThread
        }
        call.resolve(JSObject().put("json", NativeCore.mergeDives(ids)))
    }

    /** Merges dives noted by hand with downloaded ones (merge_noted_dives): `ids` holds pairs, noted then downloaded. */
    @PluginMethod
    fun mergeNotedDives(call: PluginCall) = onCoreThread(call) {
        val ids = call.getArray("ids")?.toList<Int>()?.toIntArray()
        if (ids == null || ids.isEmpty() || ids.size % 2 != 0) {
            call.reject("Missing ids", "BAD_ARGUMENT")
            return@onCoreThread
        }
        call.resolve(JSObject().put("json", NativeCore.mergeNotedDives(ids)))
    }

    /** Applies the same changes to several dives (edit_dives): one undoable step. */
    @PluginMethod
    fun editDives(call: PluginCall) = onCoreThread(call) {
        val ids = call.getArray("ids")?.toList<Int>()?.toIntArray()
        val changes = call.getObject("changes")
        if (ids == null || ids.isEmpty() || changes == null) {
            call.reject("Missing ids or changes", "BAD_ARGUMENT")
            return@onCoreThread
        }
        call.resolve(JSObject().put("json", NativeCore.editDives(ids, changes.toString())))
    }

    /** Shifts the start time of several dives (shift_time): one undoable step. */
    @PluginMethod
    fun shiftTime(call: PluginCall) = onCoreThread(call) {
        val ids = call.getArray("ids")?.toList<Int>()?.toIntArray()
        val seconds = call.getInt("seconds")
        if (ids == null || ids.isEmpty() || seconds == null) {
            call.reject("Missing ids or seconds", "BAD_ARGUMENT")
            return@onCoreThread
        }
        call.resolve(JSObject().put("json", NativeCore.shiftTime(ids, seconds)))
    }

    /** The stable dive ids (benthic_ids_json, assign_benthic_ids): not an undo step. */
    @PluginMethod
    fun benthicIds(call: PluginCall) = onCoreThread(call) {
        val action = call.getString("action")
        if (action != "audit" && action != "assign") {
            call.reject("Missing action", "BAD_ARGUMENT")
            return@onCoreThread
        }
        call.resolve(JSObject().put("json", NativeCore.benthicIds(action, call.getString("assignments") ?: "{}")))
    }

    /** Renumbers dives in date order (renumber_dives): all of them if no ids, one undoable step. */
    @PluginMethod
    fun renumberDives(call: PluginCall) = onCoreThread(call) {
        val start = call.getInt("start")
        if (start == null) {
            call.reject("Missing start", "BAD_ARGUMENT")
            return@onCoreThread
        }
        val ids = call.getArray("ids")?.toList<Int>()?.toIntArray() ?: IntArray(0)
        // Optional: one number per id (RenumberDives' own pairs) instead of consecutive numbers.
        val numbers = call.getArray("numbers")?.toList<Int>()?.toIntArray() ?: IntArray(0)
        call.resolve(JSObject().put("json", NativeCore.renumberDives(ids, start, numbers)))
    }

    /**
     * Imports a file (import_dives). Either `path`, a file staged in the cache (stageImport, stageSharedFile,
     * assembleFile, exportDives with `stage`): the core reads it where it is, and it is deleted afterwards; or,
     * for a small file, `data` in base64, written to a temporary file with the original `name` (the core reads
     * the format from it), imported, then the copy is deleted. A logbook is never sent as `data`.
     */
    @PluginMethod
    fun importDives(call: PluginCall) = onCoreThread(call) {
        val name = File(call.getString("name").orEmpty()).name.ifEmpty { "import.xml" }
        val staged = call.getString("path")
        if (staged != null) {
            val file = importFile(staged)
            if (file == null || !file.exists()) {
                call.reject("BAD_REQUEST", "BAD_REQUEST")
                return@onCoreThread
            }
            try {
                call.resolve(JSObject().put("json", NativeCore.importDives(file.absolutePath, name)))
            } finally {
                file.delete()
            }
            return@onCoreThread
        }
        val data = call.getString("data")
        if (data == null) {
            call.reject("Missing data", "BAD_ARGUMENT")
            return@onCoreThread
        }
        val dir = File(context.cacheDir, "import").apply { mkdirs() }
        val file = File(dir, name)
        try {
            file.writeBytes(Base64.decode(data, Base64.DEFAULT))
            call.resolve(JSObject().put("json", NativeCore.importDives(file.absolutePath, name)))
        } finally {
            file.delete()
        }
    }

    /**
     * Several files chosen together (import_dives_files): "files" is a list of
     * {name, data} (base64 contents, original name). They are written to one
     * temporary folder, so that a Suunto app .json and the .fit with the same
     * base name are read as one dive; the other files are read on their own.
     */
    @PluginMethod
    fun importDivesFiles(call: PluginCall) = onCoreThread(call) {
        val list = call.getArray("files")
        if (list == null || list.length() == 0) {
            call.reject("Missing files", "BAD_ARGUMENT")
            return@onCoreThread
        }
        val dir = File(context.cacheDir, "import/" + System.nanoTime()).apply { mkdirs() }
        try {
            val paths = mutableListOf<String>()
            for (i in 0 until list.length()) {
                val item = list.getJSONObject(i)
                val name = File(item.optString("name")).name.ifEmpty { "import-$i.xml" }
                val file = File(dir, name)
                file.writeBytes(Base64.decode(item.optString("data"), Base64.DEFAULT))
                paths.add(file.absolutePath)
            }
            val source = if (paths.size == 1) File(paths[0]).name else "multiple files"
            call.resolve(JSObject().put("json", NativeCore.importDivesFiles(paths.toTypedArray(), source)))
        } finally {
            dir.deleteRecursively()
        }
    }

    /**
     * The dives logged on this device without an account (its own log), once
     * an account is used: "count" reads them apart; "import" adds them to the
     * account's log in memory as one undoable step (import_dives, Subsurface's
     * merge rules: a dive already there is not doubled). The device's log
     * itself is kept as it is.
     */
    @PluginMethod
    fun deviceLog(call: PluginCall) = onCoreThread(call) {
        val exists = NativeCore.logExists(repo)
        when (call.getString("action")) {
            // `changed`: when the logbook last changed (ms), for « Dernière modification » (inbox task 2026-12-15-603).
            "exists" -> call.resolve(JSObject().put("exists", exists).put("changed", if (exists) deviceLogChanged() else 0L))
            "count" -> call.resolve(JSObject().put("count", if (exists) NativeCore.countDives(repo) else 0))
            "import" -> {
                if (!exists) {
                    call.reject("NO_DIVES", "NO_DIVES")
                    return@onCoreThread
                }
                call.resolve(JSObject().put("json", NativeCore.importDives(repo, "this device")))
            }
            "remove" -> {
                // « Quel carnet gardez-vous ? », the account's (to-do #347): the web layer calls it only once the device's
                // logbook is written to a .benthic file and the account's logbook is on the device.
                if (repoDir.exists() && !repoDir.deleteRecursively()) {
                    call.reject("FAILED", "FAILED")
                    return@onCoreThread
                }
                Log.i(TAG, "deviceLog: the device's logbook removed (it existed: $exists)")
                call.resolve(JSObject().put("removed", exists))
            }
            "keepOpen" -> {
                // « Se déconnecter » of Benthic+, the copy kept (15 December 2026): the account's logbook in memory becomes
                // this device's own, saved apart (carnet.new, then renamed). The account's local copy is not touched. A
                // device logbook already there is replaced only when the web layer says so, and is moved aside, never deleted.
                if (exists && call.getBoolean("replace", false) != true) {
                    call.reject("EXISTS", "EXISTS")
                    return@onCoreThread
                }
                val kept = File(context.filesDir, "carnet.new")
                if (kept.exists()) kept.deleteRecursively()
                NativeCore.keepOpenLog("${kept.absolutePath}[main]")
                if (repoDir.exists() && !repoDir.renameTo(File(context.filesDir, "carnet.before-${System.currentTimeMillis()}"))) {
                    kept.deleteRecursively()
                    call.reject("FAILED", "FAILED")
                    return@onCoreThread
                }
                if (!kept.renameTo(repoDir)) {
                    call.reject("FAILED", "FAILED")
                    return@onCoreThread
                }
                Log.i(TAG, "deviceLog: the open logbook kept as the device's (replaced: $exists)")
                call.resolve(JSObject().put("kept", true))
            }
            else -> call.reject("BAD_REQUEST", "BAD_REQUEST")
        }
    }

    /** Filter presets of the log: list, save (undoable), delete (undoable). */
    @PluginMethod
    fun filterPresets(call: PluginCall) = onCoreThread(call) {
        val json = NativeCore.filterPresets(
            call.getString("action").orEmpty(),
            call.getString("name").orEmpty(),
            call.getString("fulltext").orEmpty(),
            call.getString("mode").orEmpty(),
            call.flatRules(),
            call.getInt("index") ?: -1,
        )
        call.resolve(JSObject().put("json", json))
    }

    /** Sync conflict after an automatic merge (read-only). */
    @PluginMethod
    fun syncConflicts(call: PluginCall) = onCoreThread(call, afterSetup = false) {
        call.resolve(JSObject().put("json", NativeCore.syncConflicts()))
    }

    /** Keeps the chosen side of each conflicting file ({path: "device"|"cloud"}), then reads the log again. */
    @PluginMethod
    fun resolveConflicts(call: PluginCall) = onCoreThread(call) {
        val choices = call.getObject("choices")
        if (choices == null) {
            call.reject("Missing choices", "BAD_ARGUMENT")
            return@onCoreThread
        }
        NativeCore.resolveConflicts(choices.toString())
        call.resolve()
    }

    /**
     * Read-only statistics (see benthic.h): kind "stats" with `criteria`
     * ({field: [values]}), or "values" with `field`.
     */
    @PluginMethod
    fun statsQuery(call: PluginCall) = onCoreThread(call) {
        val kind = call.getString("kind").orEmpty()
        val text = if (kind == "values") call.getString("field").orEmpty()
                   else (call.getObject("criteria") ?: JSObject()).toString()
        call.resolve(JSObject().put("json", NativeCore.statsQuery(kind, text)))
    }

    /** One undoable site change (see benthic.h): create, edit, geocode, merge, delete. */
    @PluginMethod
    fun siteAction(call: PluginCall) = onCoreThread(call) {
        val uuids = call.getArray("uuids")?.toList<Any>()?.map { (it as Number).toLong() }?.toLongArray()
        val json = NativeCore.siteAction(
            call.getString("action").orEmpty(),
            call.uuid("uuid"),
            call.uuid("other"),
            uuids,
            call.getString("field").orEmpty(),
            call.getString("value").orEmpty(),
            call.getInt("lat") ?: 0,
            call.getInt("lon") ?: 0,
            call.getString("country").orEmpty(),
            call.getString("region").orEmpty(),
            call.getString("county").orEmpty(),
            call.getString("city").orEmpty(),
        )
        call.resolve(JSObject().put("json", json))
    }

    // --- Download from a dive computer (Bluetooth) ------------------------------

    private val bluetoothAdapter: BluetoothAdapter? by lazy {
        (context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter
    }

    private val permissionAlias: String
        get() = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) "bluetooth" else "bluetoothLocation"

    private var scan: BluetoothScan? = null
    private var transport: BluetoothTransport? = null

    private fun bluetoothStatusObject(): JSObject {
        val adapter = bluetoothAdapter
        val state = getPermissionState(permissionAlias)
        return JSObject()
            .put("bluetooth", if (adapter == null) "none" else if (adapter.isEnabled) "on" else "off")
            .put("permission", when (state) {
                PermissionState.GRANTED -> "granted"
                PermissionState.DENIED -> "denied"
                else -> "prompt"
            })
    }

    /** {bluetooth: "none"|"off"|"on", permission: "granted"|"denied"|"prompt"}. */
    @PluginMethod
    fun bluetoothStatus(call: PluginCall) {
        call.resolve(bluetoothStatusObject())
    }

    /** Asks for the Bluetooth permissions of this Android version; resolves with bluetoothStatus. */
    @PluginMethod
    fun requestBluetoothPermission(call: PluginCall) {
        if (getPermissionState(permissionAlias) == PermissionState.GRANTED) {
            call.resolve(bluetoothStatusObject())
            return
        }
        requestPermissionForAlias(permissionAlias, call, "bluetoothPermissionResult")
    }

    @PermissionCallback
    private fun bluetoothPermissionResult(call: PluginCall) {
        val status = bluetoothStatusObject()
        Log.i(TAG, "Bluetooth permission: ${status.optString("permission")}")
        call.resolve(status)
    }

    /**
     * The state of a permission asked at first use (task 2026-12-26-679): {state: "granted"|"denied"|"prompt"}. "denied":
     * refused and the system will not ask again (only the settings can give it); "prompt" also covers a permission refused
     * once that the system can still ask. The position is granted with the approximate one alone.
     */
    private fun appPermissionState(name: String): String {
        if (name == "location" && (
                ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
                ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED)) {
            return "granted"
        }
        return when (getPermissionState(name)) {
            PermissionState.GRANTED -> "granted"
            PermissionState.DENIED -> "denied"
            else -> "prompt"
        }
    }

    /** {name: "camera"|"location"} → {state}. Never asks. */
    @PluginMethod
    fun permissionStatus(call: PluginCall) {
        val name = call.getString("name") ?: ""
        if (name != "camera" && name != "location") return call.reject("Unknown permission: $name", "UNKNOWN_PERMISSION")
        call.resolve(JSObject().put("state", appPermissionState(name)))
    }

    /** {name: "camera"|"location"} → {state}: the system's request, once Benthic's explanation was accepted. */
    @PluginMethod
    fun requestAppPermission(call: PluginCall) {
        val name = call.getString("name") ?: ""
        if (name != "camera" && name != "location") return call.reject("Unknown permission: $name", "UNKNOWN_PERMISSION")
        if (appPermissionState(name) == "granted") return call.resolve(JSObject().put("state", "granted"))
        requestPermissionForAlias(name, call, "appPermissionResult")
    }

    @PermissionCallback
    private fun appPermissionResult(call: PluginCall) {
        val name = call.getString("name") ?: ""
        val state = appPermissionState(name)
        Log.i(TAG, "Permission $name: $state")
        // Just refused: the refusal is shown now, whether the system could ask again or not.
        call.resolve(JSObject().put("state", if (state == "granted") "granted" else "denied"))
    }

    /**
     * The position is read by the web view (navigator.geolocation) on Android: this method is the iOS one
     * (CoreLocation), kept here so that the contract is the same on both systems.
     */
    @PluginMethod
    fun currentPosition(call: PluginCall) {
        call.reject("The position is read by the web view on Android", "UNIMPLEMENTED")
    }

    /** The system dialog that turns Bluetooth on; resolves with bluetoothStatus. */
    @PluginMethod
    fun enableBluetooth(call: PluginCall) {
        if (bluetoothAdapter == null || bluetoothAdapter?.isEnabled == true) {
            call.resolve(bluetoothStatusObject())
            return
        }
        startActivityForResult(call, Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), "enableBluetoothResult")
    }

    @ActivityCallback
    private fun enableBluetoothResult(call: PluginCall, result: ActivityResult) {
        call.resolve(bluetoothStatusObject())
    }

    /**
     * The gauge camera: a full-screen camera (GaugeCameraActivity) that reads cylinder
     * pressures from a photo. `options` carries every visible text (title, subtitle,
     * hintMain, hintSub, flash, photos, photosDescription, shutter, manual, close,
     * nothingTitle, nothingText, permissionReason, permissionButton, permissionDenied,
     * cameraFailed) and `nothingRead` to open on the alert. Resolves with
     * {action: "cancelled"}, {action: "manual"} or {action: "photo", thumbnail (base64 JPEG),
     * blocks: [{text, left, top, right, bottom, confidence}]}.
     */
    @PluginMethod
    fun gaugeCamera(call: PluginCall) {
        val intent = Intent(context, GaugeCameraActivity::class.java)
        intent.putExtra("options", call.data.toString())
        startActivityForResult(call, intent, "gaugeCameraResult")
    }

    @ActivityCallback
    private fun gaugeCameraResult(call: PluginCall, result: ActivityResult) {
        val json = result.data?.getStringExtra("result")
        if (json == null) call.resolve(JSObject().put("action", "cancelled")) else call.resolve(JSObject(json))
    }

    /**
     * The QR scanner: a full-screen camera (QrScanActivity) that reads the codes of a dive or a
     * plan from another phone. Every visible text comes in the call's data. Resolves with
     * {action: "cancelled"} or {action: "done", codes: [...]}; the camera permission is asked there.
     */
    @PluginMethod
    fun qrScan(call: PluginCall) {
        val intent = Intent(context, QrScanActivity::class.java)
        intent.putExtra("options", call.data.toString())
        startActivityForResult(call, intent, "qrScanResult")
    }

    @ActivityCallback
    private fun qrScanResult(call: PluginCall, result: ActivityResult) {
        val json = result.data?.getStringExtra("result")
        if (json == null) call.resolve(JSObject().put("action", "cancelled")) else call.resolve(JSObject(json))
    }

    /**
     * Sign in with Apple, web flow (ProviderSignIn.apple): Apple's page in a Custom Tab with the Services ID `servicesId` and the
     * Benthic server's return address `callbackUrl`; without them {action: "unavailable"}. The answer comes back by the link
     * benthic://auth/apple (handleOnNewIntent). The iPhone and iPad use Apple's own sheet instead.
     */
    @PluginMethod
    fun appleSignIn(call: PluginCall) {
        val nonceHash = call.getString("nonceHash").orEmpty()
        if (nonceHash.isEmpty()) { call.reject("nonceHash is required", "BAD_ARGUMENT"); return }
        val act = activity
        if (act == null) { call.resolve(JSObject().put("action", "unavailable")); return }
        ProviderSignIn.apple(act, nonceHash, call.getString("servicesId").orEmpty(), call.getString("callbackUrl").orEmpty()) { answer ->
            call.resolve(JSObject(answer.toString()))
        }
    }

    /**
     * Sign in with Google (ProviderSignIn.google): Credential Manager, an ID token made for `clientId` (the Google Web client) with
     * the raw `nonce` in it. Without a client id {action: "unavailable"}.
     */
    @PluginMethod
    fun googleSignIn(call: PluginCall) {
        val nonce = call.getString("nonce").orEmpty()
        if (nonce.length < 16) { call.reject("nonce is required", "BAD_ARGUMENT"); return }
        val clientId = call.getString("clientId").orEmpty()
        val act = activity
        if (clientId.isEmpty() || act == null) { call.resolve(JSObject().put("action", "unavailable")); return }
        ProviderSignIn.google(act, clientId, nonce) { answer -> call.resolve(JSObject(answer.toString())) }
    }

    /** The diver is back in the app: if Apple's page was closed without its link coming, the sign-in ends as cancelled (the link comes first). */
    override fun handleOnResume() {
        super.handleOnResume()
        android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ ProviderSignIn.cancelIfStillWaiting() }, 700)
    }

    /**
     * Benthic+ bought in Google Play (GooglePlayBilling): the same methods as the App Store's on iOS (core-api.js, store*), so
     * the app's code stays the same. Every purchase goes to the Benthic server (POST /v1/purchases/google) before it is
     * acknowledged (storeFinish). A purchase Google Play hands over while the app runs (a pending payment that cleared) is sent
     * as the event `storeTransaction`.
     */
    private val playBilling: GooglePlayBilling by lazy {
        GooglePlayBilling(context) { t -> notifyListeners("storeTransaction", JSObject(t.toJson().toString())) }
    }

    private fun JSArray.ofTransactions(list: List<PlayTransaction>): JSArray = apply { list.forEach { put(it.toJson()) } }

    @PluginMethod
    fun storeProducts(call: PluginCall) {
        val ids = call.getArray("productIds")?.toList<String>().orEmpty()
        if (ids.isEmpty()) { call.resolve(JSObject().put("available", false).put("products", JSArray())); return }
        playBilling.products(ids) { available, products ->
            val list = JSArray()
            products.forEach { (id, price, name) -> list.put(JSObject().put("id", id).put("displayPrice", price).put("displayName", name)) }
            call.resolve(JSObject().put("available", available).put("products", list))
        }
    }

    /** `appAccountToken`: the account's opaque id from the server (a UUID), put in the purchase as its obfuscated account id. */
    @PluginMethod
    fun storePurchase(call: PluginCall) {
        val productId = call.getString("productId").orEmpty()
        val accountId = call.getString("appAccountToken").orEmpty()
        if (productId.isEmpty() || !UUID_PATTERN.matches(accountId)) { call.reject("A product id and an account token are needed", "BAD_ARGUMENT"); return }
        val act = activity
        if (act == null) { call.resolve(JSObject().put("action", "unavailable")); return }
        playBilling.purchase(act, productId, accountId) { outcome ->
            when (outcome) {
                is PlayPurchaseOutcome.Purchased -> call.resolve(JSObject(outcome.transaction.toJson().toString()).put("action", "purchased"))
                PlayPurchaseOutcome.Cancelled -> call.resolve(JSObject().put("action", "cancelled"))
                PlayPurchaseOutcome.Pending -> call.resolve(JSObject().put("action", "pending"))
                PlayPurchaseOutcome.Unavailable -> call.resolve(JSObject().put("action", "unavailable"))
                is PlayPurchaseOutcome.Failed -> call.resolve(JSObject().put("action", "failed").put("message", outcome.message))
            }
        }
    }

    /** Acknowledges a purchase the Benthic server accepted (`transactionId` is its purchase token). */
    @PluginMethod
    fun storeFinish(call: PluginCall) {
        val token = call.getString("transactionId").orEmpty()
        if (token.isEmpty()) { call.resolve(JSObject().put("finished", false)); return }
        playBilling.acknowledge(token) { done -> call.resolve(JSObject().put("finished", done)) }
    }

    /** « Restaurer »: queryPurchasesAsync, the subscriptions this Google account holds now. */
    @PluginMethod
    fun storeSync(call: PluginCall) {
        playBilling.restore { list ->
            if (list == null) call.resolve(JSObject().put("action", "unavailable"))
            else call.resolve(JSObject().put("action", "done").put("transactions", JSArray().ofTransactions(list)))
        }
    }

    /** The purchases not acknowledged yet (a purchase the server had not accepted, a pending payment that cleared). */
    @PluginMethod
    fun storeUnfinished(call: PluginCall) {
        playBilling.unacknowledged { list -> call.resolve(JSObject().put("transactions", JSArray().ofTransactions(list))) }
    }

    /**
     * The document scanner (DocumentScanActivity: ML Kit Document Scanner, then text recognition).
     * Resolves with {action: "cancelled"}, {action: "unavailable"} or {action: "done", image (base64 JPEG), text}.
     */
    @PluginMethod
    fun scanDocument(call: PluginCall) {
        val intent = Intent(context, DocumentScanActivity::class.java)
        startActivityForResult(call, intent, "scanDocumentResult")
    }

    @ActivityCallback
    private fun scanDocumentResult(call: PluginCall, result: ActivityResult) {
        val json = result.data?.getStringExtra("result")
        if (json == null) return call.resolve(JSObject().put("action", "cancelled"))
        val answer = JSObject(json)
        val path = answer.optString("path", "")
        if (path.isEmpty()) return call.resolve(answer)
        // The scan comes as a cache file (the Intent is too small for a picture): read it, hand it over as base64, delete it.
        Thread {
            try {
                val file = java.io.File(path)
                answer.put("image", android.util.Base64.encodeToString(file.readBytes(), android.util.Base64.NO_WRAP))
                answer.remove("path")
                file.delete()
                call.resolve(answer)
            } catch (e: Exception) {
                call.resolve(JSObject().put("action", "cancelled"))
            }
        }.start()
    }

    /** The brightness the window had before keepScreenAwake raised it (null when it is not raised). */
    private var savedBrightness: Float? = null

    /**
     * The sending screen of a QR share: the screen stays on and at full brightness while `on`,
     * and both are restored when it is off (or the window changes). Only this window is touched,
     * never the system setting.
     */
    @PluginMethod
    fun keepScreenAwake(call: PluginCall) {
        val on = call.getBoolean("on", false) == true
        activity.runOnUiThread {
            val window = activity.window
            val attrs = window.attributes
            if (on) {
                if (savedBrightness == null) savedBrightness = attrs.screenBrightness
                window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                attrs.screenBrightness = 1f
            } else {
                window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                attrs.screenBrightness = savedBrightness ?: android.view.WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
                savedBrightness = null
            }
            window.attributes = attrs
            call.resolve()
        }
    }

    /**
     * The areas where the system's edge gestures (Back) give way to the app (Android 10 and later): the page gives them in
     * CSS px, turned into the web view's pixels; an empty list gives the edges back to the system. Android keeps at most
     * 200 dp of height per edge.
     */
    @PluginMethod
    fun gestureExclusion(call: PluginCall) {
        val list = call.getArray("rects", JSArray()) ?: JSArray()
        activity.runOnUiThread {
            if (android.os.Build.VERSION.SDK_INT >= 29) {
                val view = bridge.webView
                val d = view.resources.displayMetrics.density
                val rects = mutableListOf<android.graphics.Rect>()
                for (i in 0 until list.length()) {
                    val o = list.getJSONObject(i)
                    val x = o.optDouble("x", 0.0)
                    val y = o.optDouble("y", 0.0)
                    val w = o.optDouble("width", 0.0)
                    val h = o.optDouble("height", 0.0)
                    if (w > 0 && h > 0) rects.add(android.graphics.Rect((x * d).toInt(), (y * d).toInt(), ((x + w) * d).toInt(), ((y + h) * d).toInt()))
                }
                view.systemGestureExclusionRects = rects
            }
            call.resolve()
        }
    }

    /**
     * The status bar's icons over the blue band: iPhone and iPad only (task 2026-12-05-516). Android keeps the icons of
     * its theme; the call is answered so that the contract is the same on every platform.
     */
    @PluginMethod
    fun statusBarStyle(call: PluginCall) {
        call.resolve()
    }

    /**
     * A picture of what the window shows now, for a beta tester's feedback (task 2026-12-11-579). PixelCopy reads the
     * window's surface, so the WebGL maps are in it (drawing the view would leave them blank); before Android 8 the view
     * is drawn. Answered as a base64 JPEG whose long side is at most `maxSide` pixels.
     */
    @PluginMethod
    fun captureScreen(call: PluginCall) {
        val maxSide = (call.getInt("maxSide") ?: 1600).coerceIn(200, 4000)
        activity.runOnUiThread {
            val window = activity.window
            val view = window.decorView
            val w = view.width
            val h = view.height
            if (w <= 0 || h <= 0) {
                call.reject("No window to capture", "UNAVAILABLE")
                return@runOnUiThread
            }
            val bitmap = android.graphics.Bitmap.createBitmap(w, h, android.graphics.Bitmap.Config.ARGB_8888)
            val finish = { ok: Boolean ->
                if (!ok) {
                    bitmap.recycle()
                    call.reject("The screen could not be captured", "CAPTURE_FAILED")
                } else {
                    Thread {
                        try {
                            val scale = minOf(1f, maxSide.toFloat() / maxOf(w, h))
                            val sw = maxOf(1, Math.round(w * scale))
                            val sh = maxOf(1, Math.round(h * scale))
                            val scaled = if (scale < 1f) android.graphics.Bitmap.createScaledBitmap(bitmap, sw, sh, true) else bitmap
                            val out = java.io.ByteArrayOutputStream()
                            scaled.compress(android.graphics.Bitmap.CompressFormat.JPEG, 85, out)
                            if (scaled !== bitmap) scaled.recycle()
                            bitmap.recycle()
                            call.resolve(
                                JSObject()
                                    .put("image", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP))
                                    .put("width", sw)
                                    .put("height", sh)
                            )
                        } catch (e: Exception) {
                            call.reject("The screen could not be captured", "CAPTURE_FAILED")
                        }
                    }.start()
                }
            }
            if (Build.VERSION.SDK_INT >= 26) {
                try {
                    android.view.PixelCopy.request(
                        window,
                        bitmap,
                        { result -> finish(result == android.view.PixelCopy.SUCCESS) },
                        android.os.Handler(android.os.Looper.getMainLooper())
                    )
                } catch (e: Exception) {
                    finish(false)
                }
            } else {
                try {
                    view.draw(android.graphics.Canvas(bitmap))
                    finish(true)
                } catch (e: Exception) {
                    finish(false)
                }
            }
        }
    }

    /** True when the installer is Google Play: the in-app review and the store page only make sense then. */
    @PluginMethod
    fun installSource(call: PluginCall) {
        val pkg = context.packageName
        val installer = try {
            if (Build.VERSION.SDK_INT >= 30) context.packageManager.getInstallSourceInfo(pkg).installingPackageName
            else @Suppress("DEPRECATION") context.packageManager.getInstallerPackageName(pkg)
        } catch (e: Exception) {
            null
        }
        call.resolve(JSObject().put("store", installer == "com.android.vending").put("installer", installer ?: ""))
    }

    /** The Play In-App Review flow; Google applies its own quota, so the dialog may not show. */
    @PluginMethod
    fun requestReview(call: PluginCall) {
        activity.runOnUiThread {
            val manager = com.google.android.play.core.review.ReviewManagerFactory.create(context)
            manager.requestReviewFlow().addOnCompleteListener { request ->
                if (!request.isSuccessful) {
                    call.resolve(JSObject().put("requested", false))
                    return@addOnCompleteListener
                }
                manager.launchReviewFlow(activity, request.result).addOnCompleteListener {
                    call.resolve(JSObject().put("requested", true))
                }
            }
        }
    }

    /** The app's Google Play page: market:// first, the https page when no store app answers. */
    @PluginMethod
    fun openStorePage(call: PluginCall) {
        val id = context.packageName
        try {
            activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$id")))
        } catch (e: Exception) {
            activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=$id")))
        }
        call.resolve()
    }

    /** The first screen is drawn: the launch screen can go (see SplashGate). */
    @PluginMethod
    fun contentShown(call: PluginCall) {
        SplashGate.contentShown = true
        call.resolve()
    }

    /** This app's page of the system settings, where a refused permission can be given. */
    @PluginMethod
    fun openAppSettings(call: PluginCall) {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        call.resolve()
    }

    /**
     * Looks for dive computers for `durationMs` (default 60 s): each device
     * found comes as a "bluetoothDevice" event, {mac, name, le, classic,
     * bonded, rssi, computer (JSON: {vendor, product} or null)}; the end of
     * the scan as "bluetoothScanStopped". Rejects with NO_BLUETOOTH,
     * BLUETOOTH_OFF, PERMISSION.
     */
    @PluginMethod
    fun startBluetoothScan(call: PluginCall) {
        val adapter = bluetoothAdapter
        if (adapter == null) return call.reject("NO_BLUETOOTH", "NO_BLUETOOTH")
        if (getPermissionState(permissionAlias) != PermissionState.GRANTED) return call.reject("PERMISSION", "PERMISSION")
        if (!adapter.isEnabled) return call.reject("BLUETOOTH_OFF", "BLUETOOTH_OFF")
        val s = scan ?: BluetoothScan(
            adapter,
            onDevice = { notifyListeners("bluetoothDevice", it) },
            onStopped = { notifyListeners("bluetoothScanStopped", JSObject()) },
        ).also { scan = it }
        try {
            s.start(call.getLong("durationMs") ?: 60_000L)
            call.resolve()
        } catch (e: SecurityException) {
            call.reject("PERMISSION", "PERMISSION", e)
        }
    }

    @PluginMethod
    fun stopBluetoothScan(call: PluginCall) {
        scan?.stop()
        call.resolve()
    }

    /** Models that download over Bluetooth (dc_bluetooth_models), for a device whose name says nothing. */
    @PluginMethod
    fun bluetoothModels(call: PluginCall) {
        call.resolve(JSObject().put("json", NativeCore.dcBluetoothModels()))
    }

    /**
     * Downloads the new dives of a dive computer and adds them to the logbook
     * as one undoable step (download_dives in benthic.h): {vendor, product,
     * address ("LE:" + MAC, or the MAC for Bluetooth Classic), name,
     * forceDownload, defaultSalinity (water type for dives without one, 0 for none), syncTime (set the
     * computer's clock after the download)}. Progress comes as "downloadProgress" events ({json}).
     * The screen stays on meanwhile. libdivecomputer's log is written to
     * files/libdivecomputer.log; after a failure, its end goes to logcat.
     */
    @PluginMethod
    fun downloadDives(call: PluginCall) {
        if (call.getString("transport") == "serial") return downloadOverUsb(call)
        val adapter = bluetoothAdapter
        if (adapter == null) return call.reject("NO_BLUETOOTH", "NO_BLUETOOTH")
        if (getPermissionState(permissionAlias) != PermissionState.GRANTED) return call.reject("PERMISSION", "PERMISSION")
        if (!adapter.isEnabled) return call.reject("BLUETOOTH_OFF", "BLUETOOTH_OFF")
        // As Subsurface (getBtDeviceInfo): the scan stops before connecting.
        val s = scan
        s?.stop()
        val t = transport ?: BluetoothTransport(context, adapter) { mac -> scan?.device(mac) }.also { transport = it }
        t.reset()
        val request = JSObject()
            .put("classicAddress", call.getString("classicAddress").orEmpty())
            .put("vendor", call.getString("vendor").orEmpty())
            .put("product", call.getString("product").orEmpty())
            .put("address", call.getString("address").orEmpty())
            .put("name", call.getString("name").orEmpty())
            .put("forceDownload", call.getBoolean("forceDownload", false) == true)
            .put("defaultSalinity", call.getInt("defaultSalinity", 0) ?: 0)
            .put("syncTime", call.getBoolean("syncTime", false) == true)
        val logFile = File(context.filesDir, LIBDC_LOG)
        request.put("logFile", logFile.absolutePath)
        keepScreenOn(true)
        coreThread.execute {
            val start = System.currentTimeMillis()
            try {
                Log.i(TAG, "downloadDives: $request")
                val json = NativeCore.downloadDives(request.toString(), t, null) { progress ->
                    notifyListeners("downloadProgress", JSObject().put("json", progress))
                }
                Log.i(TAG, "downloadDives: done in ${System.currentTimeMillis() - start} ms: $json")
                call.resolve(JSObject().put("json", json))
            } catch (e: Exception) {
                Log.e(TAG, "downloadDives failed after ${System.currentTimeMillis() - start} ms: ${e.message}")
                logTail(logFile)
                call.reject(e.message, "CORE_ERROR", e)
            } finally {
                keepScreenOn(false)
            }
        }
    }

    // --- USB serial cables (USB OTG; docs/architecture.md, section 16) ---

    private var usbTransport: UsbSerialTransport? = null

    /** The USB serial devices plugged in ({json}: UsbSerialDevices.list). No permission is needed to list them. */
    @PluginMethod
    fun usbDevices(call: PluginCall) {
        call.resolve(JSObject().put("json", UsbSerialDevices.list(context)))
    }

    /** Models that download over USB (dc_usb_models): {json}. */
    @PluginMethod
    fun usbModels(call: PluginCall) {
        call.resolve(JSObject().put("json", NativeCore.dcUsbModels()))
    }

    /**
     * downloadDives over a USB serial cable: the system asks the diver for the permission to open the device the first
     * time (USB_PERMISSION when refused), then the download runs as over Bluetooth, through usb_serial_compat.cpp.
     */
    private fun downloadOverUsb(call: PluginCall) {
        val address = call.getString("address").orEmpty()
        val device = UsbSerialDevices.find(context, address)
            ?: return call.reject("NOT_FOUND: $address is not plugged in", "NOT_FOUND")
        UsbSerialDevices.requestPermission(context, device) { granted ->
            if (!granted) return@requestPermission call.reject("USB_PERMISSION", "USB_PERMISSION")
            val serial = UsbSerialTransport(context).also { usbTransport = it }
            val request = JSObject()
                .put("transport", "serial")
                .put("vendor", call.getString("vendor").orEmpty())
                .put("product", call.getString("product").orEmpty())
                .put("address", address)
                .put("name", call.getString("name").orEmpty())
                .put("forceDownload", call.getBoolean("forceDownload", false) == true)
                .put("defaultSalinity", call.getInt("defaultSalinity", 0) ?: 0)
                .put("syncTime", call.getBoolean("syncTime", false) == true)
            val logFile = File(context.filesDir, LIBDC_LOG)
            request.put("logFile", logFile.absolutePath)
            keepScreenOn(true)
            coreThread.execute {
                val start = System.currentTimeMillis()
                try {
                    Log.i(TAG, "downloadDives over USB: $request")
                    val json = NativeCore.downloadDives(request.toString(), null, serial) { progress ->
                        notifyListeners("downloadProgress", JSObject().put("json", progress))
                    }
                    Log.i(TAG, "downloadDives over USB: done in ${System.currentTimeMillis() - start} ms: $json")
                    call.resolve(JSObject().put("json", json))
                } catch (e: Exception) {
                    Log.e(TAG, "downloadDives over USB failed after ${System.currentTimeMillis() - start} ms: ${e.message}")
                    logTail(logFile)
                    call.reject(e.message, "CORE_ERROR", e)
                } finally {
                    serial.close()
                    usbTransport = null
                    keepScreenOn(false)
                }
            }
        }
    }

    /**
     * The dives received before a download failed or was cancelled
     * (download_partial): action "count" ({dives}), "keep" (one undoable
     * step, the object of downloadDives) or "discard".
     */
    @PluginMethod
    fun downloadPartial(call: PluginCall) = onCoreThread(call) {
        val action = call.getString("action").orEmpty()
        val json = NativeCore.downloadPartial(action)
        Log.i(TAG, "downloadPartial($action): $json")
        call.resolve(JSObject().put("json", json))
    }

    /** Stops the running download (off the core thread, which is busy with it). */
    @PluginMethod
    fun cancelDownload(call: PluginCall) {
        Log.i(TAG, "cancelDownload")
        NativeCore.downloadCancel()
        transport?.cancel()
        usbTransport?.cancel()
        call.resolve()
    }

    private fun keepScreenOn(on: Boolean) {
        val activity = activity ?: return
        activity.runOnUiThread {
            if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }

    /** The end of libdivecomputer's log, to diagnose a failed download with `adb logcat -s Benthic`. */
    private fun logTail(file: File) {
        if (!file.exists()) return
        try {
            val lines = file.readLines()
            Log.i(TAG, "--- end of ${file.name} (${lines.size} lines) ---")
            for (line in lines.takeLast(200)) Log.i(TAG, "libdc: $line")
        } catch (e: Exception) {
            Log.w(TAG, "Cannot read ${file.name}", e)
        }
    }

    private fun readSetting(fileName: String, key: String): String {
        val file = File(context.filesDir, fileName)
        if (!file.exists()) return ""
        return file.readLines().map { it.trim() }.firstOrNull { it.startsWith("$key=") }?.substringAfter('=').orEmpty()
    }

    private fun readTestEmail(): String {
        val file = File(context.filesDir, TEST_ACCOUNT)
        if (!file.exists()) return ""
        return file.readLines().map { it.trim() }
            .firstOrNull { it.startsWith("BENTHIC_CLOUD_TEST_EMAIL=") }
            ?.substringAfter('=').orEmpty()
    }

    /** The stored account, else the development credentials. */
    private fun accountCredentials(): Pair<String, String>? = credentialStore.read() ?: readDevCredentials()

    /** After a failed sign-in: the account of this device again, if any. */
    private fun configureStoredAccount() {
        val credentials = accountCredentials()
        try {
            NativeCore.cloudConfigure(credentials?.first.orEmpty(), credentials?.second.orEmpty())
        } catch (e: IllegalStateException) {
            // No account: none is set.
        }
    }

    private fun readDevCredentials(): Pair<String, String>? {
        val file = File(context.filesDir, DEV_CREDENTIALS)
        if (!file.exists()) return null
        val values = file.readLines()
            .map { it.trim() }
            .filter { it.contains('=') && !it.startsWith("#") }
            .associate { it.substringBefore('=') to it.substringAfter('=') }
        val email = values["BENTHIC_CLOUD_EMAIL"].orEmpty()
        val password = values["BENTHIC_CLOUD_PASSWORD"].orEmpty()
        return if (email.isEmpty() || password.isEmpty()) null else email to password
    }

    /**
     * Writes Android's trusted authorities (system and user) as PEM; -1 when the
     * file already holds them.
     */
    /**
     * Development builds only: the authority of a development server (assets/dev-ca.pem, which is not in git) is trusted
     * as well, in a file of its own next to the exported one. A release build never reads it.
     */
    private fun withDevAuthority(caFile: File): File {
        if ((context.applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) == 0) return caFile
        return try {
            val dev = context.assets.open("dev-ca.pem").use { it.readBytes() }
            val combined = File(context.cacheDir, "cacerts-dev.pem")
            combined.writeBytes(caFile.readBytes() + "\n".toByteArray() + dev)
            combined
        } catch (e: java.io.IOException) {
            caFile
        }
    }

    private fun exportSystemCertificates(target: File): Int {
        val store = KeyStore.getInstance("AndroidCAStore")
        store.load(null, null)
        // Converting the certificates is what takes time (about 0.5 s). The aliases name
        // each authority by its hash, so the same list on the same system build
        // means the same file: it is kept from one start to the next.
        // Only the system authorities ("system:" aliases): an authority the user or a work profile
        // installed ("user:") would let whoever holds it read the git sync and its token. Android
        // and the WebView ignore those by default for apps; libgit2 and Mbed TLS do the same.
        val aliases = store.aliases().toList().filter { it.startsWith("system:") }.sorted()
        val key = Build.FINGERPRINT + "\n" + aliases.joinToString("\n")
        val keyFile = File(target.parentFile, target.name + ".key")
        if (target.length() > 0 && keyFile.exists() && keyFile.readText() == key) return -1
        var count = 0
        val pem = StringBuilder()
        for (alias in aliases) {
            val cert = store.getCertificate(alias) as? X509Certificate ?: continue
            pem.append("-----BEGIN CERTIFICATE-----\n")
            pem.append(Base64.encodeToString(cert.encoded, Base64.DEFAULT))
            pem.append("-----END CERTIFICATE-----\n")
            count++
        }
        val tmp = File(target.parentFile, target.name + ".tmp")
        tmp.writeText(pem.toString())
        tmp.renameTo(target)
        keyFile.writeText(key)
        return count
    }

    /**
     * `afterSetup` false: the call neither reaches the network nor needs the
     * regions, and does not wait for the certificates (start of the logbook).
     */
    private fun onCoreThread(call: PluginCall, afterSetup: Boolean = true, block: () -> Unit) {
        val queued = System.currentTimeMillis()
        coreThread.execute {
            val started = System.currentTimeMillis()
            try {
                if (afterSetup) setupDone.await()
                block()
            } catch (e: Exception) {
                Log.e(TAG, "Core error", e)
                call.reject(e.message, "CORE_ERROR", e)
            }
            // The core has one thread: a slow call holds every call after it (start-up measures, 27 November 2026).
            val ran = System.currentTimeMillis() - started
            if (ran >= 100 || started - queued >= 100) Log.i(TAG, "perf: core ${call.methodName} waited ${started - queued} ms, ran $ran ms")
        }
    }

    // --- A file sent to the app (deep links, "Open with Benthic") ------------

    /** « Share to Benthic » while the app runs (singleTask: the new intent arrives here). */
    override fun handleOnNewIntent(intent: Intent) {
        super.handleOnNewIntent(intent)
        if (ProviderSignIn.offerReturn(intent.data)) return   // Apple's web sign-in came back (benthic://auth/apple)
        offerSharedFiles(intent)
        offerAccessRequest(intent)
    }

    /**
     * The notification of an access request was touched (AccessRequestNotifier): its intent carries the request id. It goes to the web
     * layer as the "accessRequestOpened" event ({requestId}), kept until a listener exists (cold start), and is removed from the
     * intent so that a restart of the activity does not open the request again.
     */
    private fun offerAccessRequest(intent: Intent?) {
        val id = intent?.getStringExtra(AccessRequestNotifier.EXTRA_REQUEST_ID) ?: return
        intent.removeExtra(AccessRequestNotifier.EXTRA_REQUEST_ID)
        notifyListeners("accessRequestOpened", JSObject().put("requestId", id), true)
    }

    /**
     * Whether this build can register for push notifications: the push plugin needs Firebase, set up only when the build had
     * google-services.json (the Google Services Gradle plugin then generates the google_app_id resource). Without it, the push
     * plugin's register throws on its own thread and the app crashes, so the app does not call it.
     */
    @PluginMethod
    fun pushAvailable(call: PluginCall) {
        val id = context.resources.getIdentifier("google_app_id", "string", context.packageName)
        call.resolve(JSObject().put("available", id != 0))
    }

    /**
     * Opens the system's notification settings for Benthic (the app's notification page), where the diver turns notifications back
     * on after refusing them. Falls back to the app's details page.
     */
    @PluginMethod
    fun openNotificationSettings(call: PluginCall) {
        try {
            val intent = Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, context.packageName)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        } catch (e: Exception) {
            try {
                context.startActivity(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + context.packageName)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            } catch (e2: Exception) {
                Log.w(TAG, "Opening the notification settings", e2)
            }
        }
        call.resolve()
    }

    /**
     * An ACTION_SEND or ACTION_SEND_MULTIPLE intent carries the files in EXTRA_STREAM (content:// addresses
     * the sender granted read access to). Each one goes to the web layer as a "sharedFile" event ({uri}), kept
     * until a listener exists (cold start); the web layer reads it with readSharedFile and decides whether it is
     * a logbook. An ACTION_VIEW is left to Capacitor's "appUrlOpen". The intent is replaced afterwards so that
     * a restart of the activity does not offer the same file again.
     */
    private fun offerSharedFiles(intent: Intent?) {
        if (intent == null) return
        val uris = ArrayList<Uri>()
        @Suppress("DEPRECATION")
        when (intent.action) {
            Intent.ACTION_SEND -> {
                val one = if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java) else intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)
                if (one != null) uris.add(one)
            }
            Intent.ACTION_SEND_MULTIPLE -> {
                val many = if (Build.VERSION.SDK_INT >= 33) intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java) else intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)
                if (many != null) uris.addAll(many)
            }
            else -> return
        }
        // Text shared without a file (EXTRA_TEXT only) is not ours.
        for (uri in uris) {
            if (uri.scheme != "content") continue
            notifyListeners("sharedFile", JSObject().put("uri", uri.toString()), true)
        }
        activity?.intent = Intent(Intent.ACTION_MAIN)
    }

    /**
     * A file another app handed to Benthic (a content:// address: "Share to", "Open with"): streamed, in
     * pieces of 64 KB, into a file of the app's cache; {name, size, path}. The name is the provider's display
     * name (OpenableColumns), "" when it gives none. Nothing but the path crosses the bridge: a logbook of 100 MB
     * as one base64 string ran the Java heap (256 MB) out of memory. The web layer looks at the beginning with
     * readFileChunk, and imports with importDives({path}), which deletes the file. Rejects TOO_BIG above 2 GB or
     * when the device lacks the room, NOT_FOUND, FAILED. Not on the core thread: reading from Drive may be slow.
     */
    /**
     * A file of the app's cache copied to the Downloads folder, where the person sees it (to-do #347: the device's logbook
     * written to a .benthic file before the account's replaces it). Android 10 and later: MediaStore, no permission; the
     * name is made free (« name (2).ext »…) among the files the app put there, and MediaStore may still rename it when
     * another app's file has it, so the name is read back. Android 7 to 9: the public Downloads folder (FAILED without
     * the storage permission). Resolves { name, place: "downloads" }; rejects BAD_ARGUMENT or FAILED.
     */
    @PluginMethod
    fun saveVisibleFile(call: PluginCall) {
        val source = call.getString("uri").orEmpty()
        val name = File(call.getString("name").orEmpty()).name
        Thread {
            try {
                val file = File(Uri.parse(source).path.orEmpty()).canonicalFile
                val cache = context.cacheDir.canonicalPath + File.separator
                if (name.isEmpty() || !file.isFile || !file.path.startsWith(cache)) {
                    call.reject("Not a file of the app's cache", "BAD_ARGUMENT")
                    return@Thread
                }
                val saved = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) saveToDownloads(file, name) else saveToDownloadsLegacy(file, name)
                Log.i(TAG, "saveVisibleFile: ${file.length()} bytes saved in Downloads")
                call.resolve(JSObject().put("name", saved).put("place", "downloads"))
            } catch (e: Exception) {
                Log.w(TAG, "saveVisibleFile: ${e.javaClass.simpleName}")
                call.reject("FAILED", "FAILED")
            }
        }.start()
    }

    /** « name.ext », else « name (2).ext », « name (3).ext »… the first one `taken` does not hold. */
    private fun freeFileName(name: String, taken: (String) -> Boolean): String {
        if (!taken(name)) return name
        val dot = name.lastIndexOf('.')
        val stem = if (dot > 0) name.substring(0, dot) else name
        val ext = if (dot > 0) name.substring(dot) else ""
        var n = 2
        while (taken("$stem ($n)$ext")) n++
        return "$stem ($n)$ext"
    }

    @androidx.annotation.RequiresApi(Build.VERSION_CODES.Q)
    private fun saveToDownloads(file: File, name: String): String {
        val resolver = context.contentResolver
        val collection = android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI
        val column = android.provider.MediaStore.MediaColumns.DISPLAY_NAME
        val taken = HashSet<String>()
        resolver.query(collection, arrayOf(column), null, null, null)?.use { c ->
            while (c.moveToNext()) c.getString(0)?.let { taken.add(it.lowercase()) }
        }
        val chosen = freeFileName(name) { taken.contains(it.lowercase()) }
        // octet-stream: MediaStore keeps the « .benthic » extension (a known type would get its own).
        val values = android.content.ContentValues().apply {
            put(column, chosen)
            put(android.provider.MediaStore.MediaColumns.MIME_TYPE, "application/octet-stream")
            put(android.provider.MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val uri = resolver.insert(collection, values) ?: throw IllegalStateException("insert")
        try {
            val out = resolver.openOutputStream(uri) ?: throw IllegalStateException("open")
            out.use { stream -> file.inputStream().use { it.copyTo(stream) } }
            values.clear()
            values.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 0)
            resolver.update(uri, values, null, null)
        } catch (e: Exception) {
            resolver.delete(uri, null, null)
            throw e
        }
        var kept = chosen
        resolver.query(uri, arrayOf(column), null, null, null)?.use { c -> if (c.moveToFirst()) kept = c.getString(0) ?: chosen }
        return kept
    }

    /**
     * « Télécharger » of a trip's photo (inbox task 2026-12-23-659): a file of the app's cache (writeShareFile) copied, unchanged,
     * to Pictures/Benthic, where the gallery shows it. Android 10 and later: MediaStore, no permission. Android 7 to 9: the
     * storage permission (WRITE_EXTERNAL_STORAGE, declared up to API 28) is asked at the first download; refused: DENIED.
     * Resolves { id (the MediaStore entry's address, for deleteSavedPhoto), place: "photos", name }; rejects BAD_ARGUMENT,
     * DENIED or FAILED.
     */
    @PluginMethod
    fun savePhoto(call: PluginCall) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState("storage") != PermissionState.GRANTED) {
            requestPermissionForAlias("storage", call, "savePhotoPermissionResult")
            return
        }
        savePhotoNow(call)
    }

    @PermissionCallback
    private fun savePhotoPermissionResult(call: PluginCall) {
        if (getPermissionState("storage") == PermissionState.GRANTED) savePhotoNow(call)
        else call.reject("No storage permission", "DENIED")
    }

    private fun savePhotoNow(call: PluginCall) {
        val source = call.getString("uri").orEmpty()
        val name = File(call.getString("name").orEmpty()).name
        val mime = call.getString("mime").orEmpty().ifEmpty { "image/jpeg" }
        Thread {
            try {
                val file = cacheFileOf(source)
                if (file == null || name.isEmpty() || !mime.startsWith("image/")) {
                    call.reject("Not a file of the app's cache", "BAD_ARGUMENT")
                    return@Thread
                }
                val (uri, kept) = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) savePhotoToPictures(file, name, mime) else savePhotoToPicturesLegacy(file, name, mime)
                Log.i(TAG, "savePhoto: ${file.length()} bytes saved in Pictures")
                call.resolve(JSObject().put("id", uri.toString()).put("place", "photos").put("name", kept))
            } catch (e: Exception) {
                Log.w(TAG, "savePhoto: ${e.javaClass.simpleName}")
                call.reject("FAILED", "FAILED")
            }
        }.start()
    }

    @androidx.annotation.RequiresApi(Build.VERSION_CODES.Q)
    private fun savePhotoToPictures(file: File, name: String, mime: String): Pair<Uri, String> {
        val resolver = context.contentResolver
        val values = android.content.ContentValues().apply {
            put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, name)
            put(android.provider.MediaStore.MediaColumns.MIME_TYPE, mime)
            put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, android.os.Environment.DIRECTORY_PICTURES + "/Benthic")
            put(android.provider.MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val collection = android.provider.MediaStore.Images.Media.getContentUri(android.provider.MediaStore.VOLUME_EXTERNAL_PRIMARY)
        val uri = resolver.insert(collection, values) ?: throw IllegalStateException("insert")
        try {
            val out = resolver.openOutputStream(uri) ?: throw IllegalStateException("open")
            out.use { stream -> file.inputStream().use { it.copyTo(stream) } }
            values.clear()
            values.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 0)
            resolver.update(uri, values, null, null)
        } catch (e: Exception) {
            resolver.delete(uri, null, null)
            throw e
        }
        var kept = name
        resolver.query(uri, arrayOf(android.provider.MediaStore.MediaColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) kept = c.getString(0) ?: name }
        return Pair(uri, kept)
    }

    /** Android 7 to 9: the file written to the public Pictures/Benthic folder (free name), then listed in MediaStore. */
    @Suppress("DEPRECATION")
    private fun savePhotoToPicturesLegacy(file: File, name: String, mime: String): Pair<Uri, String> {
        val dir = File(android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_PICTURES), "Benthic")
        if (!dir.isDirectory && !dir.mkdirs()) throw IllegalStateException("mkdirs")
        val chosen = freeFileName(name) { File(dir, it).exists() }
        val target = File(dir, chosen)
        file.inputStream().use { input -> target.outputStream().use { input.copyTo(it) } }
        val values = android.content.ContentValues().apply {
            put(android.provider.MediaStore.MediaColumns.DATA, target.absolutePath)
            put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, chosen)
            put(android.provider.MediaStore.MediaColumns.MIME_TYPE, mime)
        }
        val uri = context.contentResolver.insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
        if (uri == null) {
            target.delete()
            throw IllegalStateException("insert")
        }
        return Pair(uri, chosen)
    }

    /**
     * « Annuler » after savePhoto: deletes the MediaStore entry it created (an app may delete its own entries without asking;
     * on Android 7 to 9 the file goes with it). Only an address of the images collection is taken. Resolves { deleted };
     * rejects BAD_ARGUMENT or FAILED.
     */
    @PluginMethod
    fun deleteSavedPhoto(call: PluginCall) {
        val id = call.getString("id").orEmpty()
        Thread {
            try {
                val uri = Uri.parse(id)
                val images = android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI
                val path = uri.path.orEmpty()
                if (uri.scheme != "content" || uri.authority != images.authority || !Regex("^/external[a-z_]*/images/media/\\d+$").matches(path)) {
                    call.reject("Not a saved photo", "BAD_ARGUMENT")
                    return@Thread
                }
                val rows = context.contentResolver.delete(uri, null, null)
                call.resolve(JSObject().put("deleted", rows > 0))
            } catch (e: Exception) {
                Log.w(TAG, "deleteSavedPhoto: ${e.javaClass.simpleName}")
                call.reject("FAILED", "FAILED")
            }
        }.start()
    }

    /**
     * When the device's logbook last changed (ms since 1970, 0 when unknown): every save is a commit, which rewrites the
     * branch's reference (or its reflog), so the newest of those files is the last change.
     */
    private fun deviceLogChanged(): Long {
        val names = listOf("refs/heads/main", "packed-refs", "logs/HEAD", "logs/refs/heads/main")
        return names.flatMap { listOf(File(repoDir, it), File(repoDir, ".git/$it")) }.filter { it.isFile }.maxOfOrNull { it.lastModified() } ?: 0L
    }

    /** The file of the app's cache a call names, or null when it is not one (a file:// address could point anywhere). */
    private fun cacheFileOf(source: String): File? {
        val file = File(Uri.parse(source).path.orEmpty()).canonicalFile
        val cache = context.cacheDir.canonicalPath + File.separator
        return if (file.isFile && file.path.startsWith(cache)) file else null
    }

    /**
     * « Exporter ce carnet » (inbox task 2026-12-15-603): the system's save dialog (the Storage Access Framework's « create
     * document » picker) for a file of the app's cache, offered under `name`. The person picks the folder and may change the
     * name; the file is then copied there. Resolves { saved: false } when the picker is closed, { saved: true, name } with the
     * name kept; rejects BAD_ARGUMENT (not a file of the app's cache) or FAILED. The cache file stays (the caller deletes it).
     */
    @PluginMethod
    fun saveFileAs(call: PluginCall) {
        val name = File(call.getString("name").orEmpty()).name
        if (name.isEmpty() || cacheFileOf(call.getString("uri").orEmpty()) == null) {
            call.reject("Not a file of the app's cache", "BAD_ARGUMENT")
            return
        }
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            // octet-stream: the picker keeps the « .benthic » extension (a known type would get its own).
            type = call.getString("mime") ?: "application/octet-stream"
            putExtra(Intent.EXTRA_TITLE, name)
        }
        startActivityForResult(call, intent, "saveFileAsResult")
    }

    @ActivityCallback
    private fun saveFileAsResult(call: PluginCall, result: ActivityResult) {
        val target = result.data?.data
        if (result.resultCode != android.app.Activity.RESULT_OK || target == null) {
            call.resolve(JSObject().put("saved", false))
            return
        }
        val name = File(call.getString("name").orEmpty()).name
        Thread {
            try {
                val file = cacheFileOf(call.getString("uri").orEmpty()) ?: throw IllegalStateException("source")
                val resolver = context.contentResolver
                // "wt": a file the person chose to replace is truncated first.
                val out = resolver.openOutputStream(target, "wt") ?: throw IllegalStateException("open")
                out.use { stream -> file.inputStream().use { it.copyTo(stream) } }
                var kept = name
                try {
                    resolver.query(target, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                        if (c.moveToFirst()) kept = c.getString(0) ?: name
                    }
                } catch (e: Exception) {
                    // The provider does not say the name: the one offered.
                }
                Log.i(TAG, "saveFileAs: ${file.length()} bytes saved")
                call.resolve(JSObject().put("saved", true).put("name", kept))
            } catch (e: Exception) {
                Log.w(TAG, "saveFileAs: ${e.javaClass.simpleName}")
                // A document the picker created but that could not be written is removed, not left empty.
                try {
                    android.provider.DocumentsContract.deleteDocument(context.contentResolver, target)
                } catch (ignored: Exception) {
                }
                call.reject("FAILED", "FAILED")
            }
        }.start()
    }

    @Suppress("DEPRECATION")
    private fun saveToDownloadsLegacy(file: File, name: String): String {
        val dir = android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOWNLOADS)
        dir.mkdirs()
        val chosen = freeFileName(name) { File(dir, it).exists() }
        file.copyTo(File(dir, chosen))
        return chosen
    }

    @PluginMethod
    fun stageSharedFile(call: PluginCall) {
        val text = call.getString("uri")
        if (text.isNullOrEmpty()) {
            call.reject("Missing uri", "BAD_ARGUMENT")
            return
        }
        Thread {
            var target: File? = null
            try {
                val uri = Uri.parse(text)
                // content:// only: a file:// address could point into the app's own private files.
                if (uri.scheme != "content") {
                    call.reject("Not a file", "BAD_ARGUMENT")
                    return@Thread
                }
                var name = ""
                var expected = 0L
                try {
                    context.contentResolver.query(uri, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME, android.provider.OpenableColumns.SIZE), null, null, null)?.use { c ->
                        if (c.moveToFirst()) {
                            name = c.getString(0).orEmpty()
                            if (!c.isNull(1)) expected = maxOf(0L, c.getLong(1))
                        }
                    }
                } catch (e: Exception) {
                    // No display name or size: the web layer names the import from its contents; the progress has no total.
                }
                if (name.isEmpty()) name = uri.lastPathSegment.orEmpty().substringAfterLast('/')
                val input = context.contentResolver.openInputStream(uri)
                if (input == null) {
                    call.reject("Cannot open the file", "NOT_FOUND")
                    return@Thread
                }
                val file = newStagedFile(name)
                target = file
                var size = 0L
                var reported = 0L
                var reportedAt = 0L
                cancelledStages.remove(text)
                input.use { stream ->
                    java.io.FileOutputStream(file).use { out ->
                        val buffer = ByteArray(64 * 1024)
                        while (true) {
                            val n = stream.read(buffer)
                            if (n < 0) break
                            out.write(buffer, 0, n)
                            size += n
                            if (size > MAX_SHARED_FILE) throw java.io.IOException("TOO_BIG")
                            if (cancelledStages.contains(text)) throw java.io.IOException("CANCELLED")
                            // Progress for the web layer: at most every 100 ms, and at least 256 KB apart.
                            val now = System.currentTimeMillis()
                            if (now - reportedAt >= 100 && size - reported >= 256 * 1024) {
                                reported = size
                                reportedAt = now
                                notifyListeners("stageProgress", JSObject().put("uri", text).put("done", size).put("total", maxOf(expected, size)))
                            }
                        }
                    }
                }
                notifyListeners("stageProgress", JSObject().put("uri", text).put("done", size).put("total", size))
                call.resolve(JSObject().put("name", name).put("size", size).put("path", file.absolutePath))
            } catch (e: SecurityException) {
                target?.delete()
                call.reject("Cannot open the file", "NOT_FOUND", e)
            } catch (e: Exception) {
                target?.delete()
                if (e.message == "CANCELLED") {
                    call.reject("Cancelled", "CANCELLED")
                    return@Thread
                }
                Log.e(TAG, "stageSharedFile", e)
                val tooBig = e.message == "TOO_BIG" || e.message?.contains("ENOSPC") == true
                call.reject(if (tooBig) "The file is too big" else "Cannot read the file", if (tooBig) "TOO_BIG" else "FAILED", e)
            }
        }.start()
    }

    /** The addresses whose copy (stageSharedFile) the diver cancelled; the copy stops at its next piece and rejects CANCELLED. */
    private val cancelledStages = java.util.Collections.synchronizedSet(HashSet<String>())

    /** « Annuler » on the import progress: stops the copy of `uri` and deletes the partial file. */
    @PluginMethod
    fun cancelStage(call: PluginCall) {
        val text = call.getString("uri")
        if (!text.isNullOrEmpty()) cancelledStages.add(text)
        call.resolve()
    }

    /**
     * Small files only (at most 8 MB, as base64 in the answer; a bigger one rejects TOO_BIG): the bytes of a
     * content:// file. The shared logbooks go through stageSharedFile.
     */
    @PluginMethod
    fun readSharedFile(call: PluginCall) {
        val text = call.getString("uri")
        if (text.isNullOrEmpty()) {
            call.reject("Missing uri", "BAD_ARGUMENT")
            return
        }
        Thread {
            try {
                val uri = Uri.parse(text)
                // content:// only: a file:// address could point into the app's own private files.
                if (uri.scheme != "content") {
                    call.reject("Not a file", "BAD_ARGUMENT")
                    return@Thread
                }
                var name = ""
                try {
                    context.contentResolver.query(uri, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                        if (c.moveToFirst()) name = c.getString(0).orEmpty()
                    }
                } catch (e: Exception) {
                    // No display name: the web layer names the import from its contents.
                }
                if (name.isEmpty()) name = uri.lastPathSegment.orEmpty().substringAfterLast('/')
                val input = context.contentResolver.openInputStream(uri)
                if (input == null) {
                    call.reject("Cannot open the file", "NOT_FOUND")
                    return@Thread
                }
                val bytes = input.use { stream ->
                    val out = java.io.ByteArrayOutputStream()
                    val buffer = ByteArray(64 * 1024)
                    while (true) {
                        val n = stream.read(buffer)
                        if (n < 0) break
                        out.write(buffer, 0, n)
                        if (out.size() > MAX_INLINE_FILE) {
                            call.reject("The file is too big", "TOO_BIG")
                            return@Thread
                        }
                    }
                    out.toByteArray()
                }
                call.resolve(
                    JSObject()
                        .put("name", name)
                        .put("size", bytes.size)
                        .put("data", Base64.encodeToString(bytes, Base64.NO_WRAP)),
                )
            } catch (e: SecurityException) {
                call.reject("Cannot open the file", "NOT_FOUND", e)
            } catch (e: Exception) {
                Log.e(TAG, "readSharedFile", e)
                call.reject("Cannot read the file", "FAILED", e)
            }
        }.start()
    }

    // --- Sharing a dive (spec, section 4, "Dive detail", "Partager") ---------

    /** A file to share (the profile image): written in the cache, shared through the FileProvider. */
    @PluginMethod
    fun writeShareFile(call: PluginCall) {
        val name = call.getString("name")
        val data = call.getString("base64")
        if (name.isNullOrEmpty() || data == null) {
            call.reject("Missing name or data", "BAD_ARGUMENT")
            return
        }
        try {
            val file = newShareFile(name)
            file.writeBytes(Base64.decode(data, Base64.DEFAULT))
            call.resolve(JSObject().put("uri", Uri.fromFile(file).toString()))
        } catch (e: Exception) {
            Log.e(TAG, "writeShareFile", e)
            call.reject("Cannot write the file", "FAILED")
        }
    }

    /**
     * A new file in the share folder (cache/share, the only folder the FileProvider exposes): in a subfolder with a
     * random name, so that its address cannot be guessed, under the name the receiving app shows (the attachment's).
     */
    private fun newShareFile(name: String): File {
        val token = java.util.UUID.randomUUID().toString().replace("-", "")
        val dir = File(File(context.cacheDir, SHARE_DIR), token).apply { mkdirs() }
        return File(dir, File(name).name)
    }

    /** The files of the next share sheet, given read access once the diver picks the receiving app. */
    private val pendingShareUris = java.util.Collections.synchronizedList(mutableListOf<Uri>())
    private var lastShareGrant = 0L
    private var shareTargetReceiver: android.content.BroadcastReceiver? = null

    /**
     * The share sheet (@capacitor/share) reports the app the diver picked with a broadcast (EXTRA_CHOSEN_COMPONENT,
     * sent through a PendingIntent of this app). The pending files are then given lasting read access, for that app
     * only. A not-exported receiver never gets the share sheet's report, so the receiver is exported but requires a
     * signature permission of this app: the PendingIntent is sent as this app, which holds it, and another app cannot
     * fake the report (checked on the emulator: an `am broadcast` of the same action is not delivered).
     */
    private fun listenForShareTarget() {
        val receiver = object : android.content.BroadcastReceiver() {
            override fun onReceive(c: Context, intent: Intent) {
                val chosen = if (Build.VERSION.SDK_INT >= 33) {
                    intent.getParcelableExtra(Intent.EXTRA_CHOSEN_COMPONENT, android.content.ComponentName::class.java)
                } else {
                    @Suppress("DEPRECATION") intent.getParcelableExtra(Intent.EXTRA_CHOSEN_COMPONENT)
                } ?: return
                val uris = synchronized(pendingShareUris) { pendingShareUris.toList().also { pendingShareUris.clear() } }
                for (uri in uris) context.grantUriPermission(chosen.packageName, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
                Log.i(TAG, "Share: read access for ${chosen.packageName} (${uris.size} files)")
            }
        }
        androidx.core.content.ContextCompat.registerReceiver(
            context, receiver, android.content.IntentFilter(Intent.EXTRA_CHOSEN_COMPONENT),
            context.packageName + ".permission.SHARE_TARGET", null,
            androidx.core.content.ContextCompat.RECEIVER_EXPORTED,
        )
        shareTargetReceiver = receiver
    }

    /**
     * Lasting read access to a shared file for the app the diver picks in the share sheet that opens next. The share
     * sheet's own grant lasts only while the receiving screen is open; Gmail sends its attachments later, in the
     * background, and lost the file (the mail arrived with a broken attachment). The grant goes to the chosen app only
     * (listenForShareTarget) and lasts until the device restarts; the file must be in the share folder.
     * `apps`: the number of files waiting for the chosen app.
     */
    @PluginMethod
    fun grantShareFile(call: PluginCall) {
        val path = call.getString("uri")?.let { Uri.parse(it).path }
        if (path == null) {
            call.reject("Missing uri", "BAD_ARGUMENT")
            return
        }
        try {
            val file = File(path).canonicalFile
            val shareDir = File(context.cacheDir, SHARE_DIR).canonicalFile
            if (!file.path.startsWith(shareDir.path + File.separator)) {
                call.reject("The file is not in the share folder", "BAD_ARGUMENT")
                return
            }
            val uri = androidx.core.content.FileProvider.getUriForFile(context, context.packageName + ".fileprovider", file)
            val count = synchronized(pendingShareUris) {
                // Files left from a share sheet that was closed without a choice are not given to the next app.
                val now = System.currentTimeMillis()
                if (now - lastShareGrant > 5L * 60 * 1000) pendingShareUris.clear()
                lastShareGrant = now
                if (!pendingShareUris.contains(uri)) pendingShareUris.add(uri)
                pendingShareUris.size
            }
            call.resolve(JSObject().put("apps", count))
        } catch (e: Exception) {
            Log.e(TAG, "grantShareFile", e)
            call.reject("Cannot grant access to the file", "FAILED")
        }
    }

    /**
     * "Exporter au format…": the dives exported by the core (export_dives)
     * into the cache, shared from there; read only for the logbook.
     */
    @PluginMethod
    fun exportDives(call: PluginCall) = onCoreThread(call) {
        val ids = call.getArray("ids")?.toList<Int>()?.toIntArray() ?: IntArray(0)
        val format = call.getString("format").orEmpty()
        val name = call.getString("name").orEmpty()
        if (ids.isEmpty() || format.isEmpty() || name.isEmpty()) {
            call.reject("Missing ids, format or name", "BAD_ARGUMENT")
            return@onCoreThread
        }
        if (call.getBoolean("stage", false) == true) {
            // Written where the import calls read it (a staged file): the core writes the file and only its
            // path comes back. The caller imports it, reads it in pieces or deletes it (discardImport).
            val staged = newStagedFile(name)
            NativeCore.exportDives(ids, format, call.getBoolean("anonymize", false) == true, staged.absolutePath)
            val result = JSObject().put("uri", "").put("path", staged.absolutePath)
            if (call.getBoolean("deflate", false) == true) {
                // The file becomes its raw DEFLATE stream (a ZIP entry as it is); size is then the compressed size.
                val info = JSObject(NativeCore.deflateFile(staged.absolutePath))
                result.put("size", staged.length()).put("deflated", true).put("uncompressedSize", info.getLong("size"))
                    .put("crc32", info.getLong("crc32")).put("sha256", info.getString("sha256"))
            } else result.put("size", staged.length())
            call.resolve(result)
            return@onCoreThread
        }
        val file = newShareFile(name)
        NativeCore.exportDives(ids, format, call.getBoolean("anonymize", false) == true, file.absolutePath)
        if (call.getBoolean("text", false) == true) {
            // The contents come back in the answer (the QR share, a few dives): the file is not kept. A big
            // export never goes through the bridge as a string (it ran the Java heap out of memory).
            if (file.length() > MAX_INLINE_FILE) {
                file.parentFile?.deleteRecursively()
                call.reject("The export is too big to be returned as text", "TOO_BIG")
                return@onCoreThread
            }
            val text = file.readText(Charsets.UTF_8)
            file.parentFile?.deleteRecursively()
            call.resolve(JSObject().put("uri", "").put("text", text))
            return@onCoreThread
        }
        call.resolve(JSObject().put("uri", Uri.fromFile(file).toString()))
    }

    /** The WebView rendering a PDF: kept until the PDF is written. */
    private var pdfView: android.webkit.WebView? = null

    /**
     * A page of HTML (the dive sheet) rendered to a PDF in the cache by the
     * system's print engine, without network or dialog; US Letter or A4.
     */
    @PluginMethod
    fun htmlToPdf(call: PluginCall) {
        val html = call.getString("html")
        val name = call.getString("name")
        if (html == null || name.isNullOrEmpty()) {
            call.reject("Missing html or name", "BAD_ARGUMENT")
            return
        }
        val letter = call.getBoolean("letter", false) == true
        activity.runOnUiThread {
            val view = android.webkit.WebView(context)
            pdfView = view
            view.settings.javaScriptEnabled = false
            view.webViewClient = object : android.webkit.WebViewClient() {
                override fun onPageFinished(page: android.webkit.WebView, url: String?) {
                    val attributes = android.print.PrintAttributes.Builder()
                        .setMediaSize(if (letter) android.print.PrintAttributes.MediaSize.NA_LETTER else android.print.PrintAttributes.MediaSize.ISO_A4)
                        .setResolution(android.print.PrintAttributes.Resolution("pdf", "pdf", 600, 600))
                        .setMinMargins(android.print.PrintAttributes.Margins.NO_MARGINS)
                        .build()
                    val file = newShareFile(name)
                    android.print.PdfPrint(attributes).print(page.createPrintDocumentAdapter(name), file) { ok ->
                        page.destroy()
                        pdfView = null
                        if (ok) call.resolve(JSObject().put("uri", Uri.fromFile(file).toString()))
                        else call.reject("Cannot render the PDF", "FAILED")
                    }
                }
            }
            view.loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
        }
    }

    private companion object {
        const val TAG = "Benthic"
        const val SHARE_DIR = "share"
        const val MAX_SHARED_FILE = 2L * 1024 * 1024 * 1024
        /** The most a call may carry as a string (base64 or text) across the bridge. */
        const val MAX_INLINE_FILE = 8 * 1024 * 1024
        const val MAX_CHUNK = 4 * 1024 * 1024
        const val XSLT_DIR = "xslt"
        const val CERTIFICATES_RECHECK_MS = 20_000L
        const val SAMPLE_ASSET = "SampleDivesV2.ssrf"
        const val DEV_CREDENTIALS = "cloud-dev.env"
        /** The codes gitConnect passes on as they are. */
        val GIT_CODES = setOf("BAD_ADDRESS", "BAD_CREDENTIALS", "BAD_BRANCH", "DENIED", "NO_LOG", "CREATE_FAILED", "LOG_EXISTS", "NOT_EMPTY", "LOCAL_COPY_EXISTS", "NO_REPOSITORY", "SERVER_ERROR")
        const val TEST_ACCOUNT = "cloud-test.env"
        const val IMPORT_PREFIX = "import-"
        const val LIBDC_LOG = "libdivecomputer.log"
        /** The account token the server gives (a UUID): Google Play's obfuscated account id (at most 64 characters). */
        val UUID_PATTERN = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
    }
}
