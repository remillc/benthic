// SPDX-License-Identifier: GPL-2.0
package app.benthicdivelog.core

import android.content.Context

/** The session of the Benthic server (release edition): who is signed in, and the access to the repository. */
internal data class ServerSession(
    val email: String,
    val sessionToken: String,
    val repositoryUrl: String,
    val branch: String,
    val gitUsername: String,
    val gitToken: String,
) {
    // The tokens must never end up in a log line or a crash report.
    override fun toString() = "ServerSession(email=$email, repositoryUrl=$repositoryUrl, tokens=***)"
}

/**
 * The session token and the git token, as one text encrypted by an Android Keystore key (SealedFile) in
 * `server-session.bin`, a file excluded from Android backups like the other credentials. Never in the device store,
 * never in a log; the web layer only reads who is signed in (`serverSessionInfo`).
 */
internal class ServerSessionStore(context: Context) {
    private val sealed = SealedFile(context, "benthic-server-session", "server-session.bin", legacyAlias = "opendives-server-session")

    fun read(): ServerSession? {
        val parts = sealed.read()?.split('\n') ?: return null
        if (parts.size != 6 || REQUIRED.any { parts[it].isEmpty() }) return null
        return ServerSession(parts[0], parts[1], parts[2], parts[3], parts[4], parts[5])
    }

    fun write(session: ServerSession) {
        val fields = listOf(session.email, session.sessionToken, session.repositoryUrl, session.branch, session.gitUsername, session.gitToken)
        require(REQUIRED.none { fields[it].isEmpty() } && fields.none { it.contains('\n') })
        sealed.write(fields.joinToString("\n"))
    }

    fun delete() = sealed.delete()

    private companion object {
        /**
         * The fields that are never empty: the address, the session token and the branch. An account without Benthic+ (an
         * ended subscription) has no logbook on the server: its repository address, git user and git token are empty, and its
         * session is kept all the same (12 December 2026).
         */
        val REQUIRED = listOf(0, 1, 3)
    }
}
