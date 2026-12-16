import AuthenticationServices
import CryptoKit
import Foundation
import UIKit

/// Sign in with Google on iPhone and iPad, with no Google SDK (nothing to add to the Xcode project, no URL scheme to declare):
/// the system web sign-in session (ASWebAuthenticationSession) opens Google's page, Google redirects to the iOS client's own
/// reversed-client-id scheme (com.googleusercontent.apps.<id>:/oauth2redirect, which the session catches by itself), and the
/// authorization code is exchanged with its PKCE verifier for the ID token. An iOS client has no secret.
/// The app's JavaScript makes the raw nonce; Google copies it into the ID token; the Benthic server checks the token (signature,
/// audience, nonce). Nothing is kept on the device. Calls `done` once with {action: "cancelled"}, {action: "failed", message} or
/// {action: "done", idToken, email, name}.
///
/// Not built here (the iOS build runs in CI only): written against the documented API, to be checked on the first iOS build.
final class GoogleWebSignIn: NSObject, ASWebAuthenticationPresentationContextProviding {
    private let anchor: UIWindow
    private let done: ([String: Any]) -> Void
    private var finished = false
    private var session: ASWebAuthenticationSession?
    /// Keeps this object alive while the web sign-in is shown (the session's provider is weak).
    private var selfRetain: GoogleWebSignIn?

    init(anchor: UIWindow, done: @escaping ([String: Any]) -> Void) {
        self.anchor = anchor
        self.done = done
        super.init()
        selfRetain = self
    }

    /// `clientId`: the Google iOS client id (123-abc.apps.googleusercontent.com); `nonce`: the raw nonce.
    func start(clientId: String, nonce: String) {
        let suffix = ".apps.googleusercontent.com"
        guard clientId.hasSuffix(suffix) else {
            finish(["action": "failed", "message": "Not a Google client id"])
            return
        }
        let scheme = "com.googleusercontent.apps." + clientId.dropLast(suffix.count)
        let redirect = "\(scheme):/oauth2redirect"
        let verifier = Self.randomBase64URL(byteCount: 64)
        let challenge = Self.base64URL(Data(SHA256.hash(data: Data(verifier.utf8))))
        let state = Self.randomBase64URL(byteCount: 24)

        var page = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        page.queryItems = [
            URLQueryItem(name: "client_id", value: clientId),
            URLQueryItem(name: "redirect_uri", value: redirect),
            URLQueryItem(name: "response_type", value: "code"),
            URLQueryItem(name: "scope", value: "openid email profile"),
            URLQueryItem(name: "state", value: state),
            URLQueryItem(name: "nonce", value: nonce),
            URLQueryItem(name: "code_challenge", value: challenge),
            URLQueryItem(name: "code_challenge_method", value: "S256"),
            URLQueryItem(name: "prompt", value: "select_account"),
        ]
        guard let url = page.url else {
            finish(["action": "failed", "message": "Bad sign-in address"])
            return
        }
        let session = ASWebAuthenticationSession(url: url, callbackURLScheme: scheme) { [weak self] callback, error in
            guard let self = self else { return }
            if let error = error {
                if let e = error as? ASWebAuthenticationSessionError, e.code == .canceledLogin {
                    self.finish(["action": "cancelled"])
                } else {
                    self.finish(["action": "failed", "message": error.localizedDescription])
                }
                return
            }
            let items = callback.flatMap { URLComponents(url: $0, resolvingAgainstBaseURL: false)?.queryItems } ?? []
            func value(_ name: String) -> String? { items.first { $0.name == name }?.value }
            if value("error") == "access_denied" {
                self.finish(["action": "cancelled"])
                return
            }
            guard value("state") == state, let code = value("code") else {
                self.finish(["action": "failed", "message": value("error") ?? "Sign-in refused"])
                return
            }
            self.exchange(code: code, clientId: clientId, redirect: redirect, verifier: verifier)
        }
        session.presentationContextProvider = self
        session.prefersEphemeralWebBrowserSession = false
        self.session = session
        if !session.start() {
            finish(["action": "failed", "message": "The web sign-in could not start"])
        }
    }

    /// The authorization code for the ID token (Google's token endpoint, PKCE, no client secret).
    private func exchange(code: String, clientId: String, redirect: String, verifier: String) {
        var request = URLRequest(url: URL(string: "https://oauth2.googleapis.com/token")!)
        request.httpMethod = "POST"
        request.timeoutInterval = 30
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        var form = URLComponents()
        form.queryItems = [
            URLQueryItem(name: "grant_type", value: "authorization_code"),
            URLQueryItem(name: "code", value: code),
            URLQueryItem(name: "redirect_uri", value: redirect),
            URLQueryItem(name: "client_id", value: clientId),
            URLQueryItem(name: "code_verifier", value: verifier),
        ]
        request.httpBody = form.percentEncodedQuery?.data(using: .utf8)
        URLSession.shared.dataTask(with: request) { [weak self] data, response, error in
            DispatchQueue.main.async {
                guard let self = self else { return }
                guard error == nil, let data = data, (response as? HTTPURLResponse)?.statusCode == 200,
                      let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                      let token = json["id_token"] as? String, !token.isEmpty else {
                    self.finish(["action": "failed", "message": error?.localizedDescription ?? "No ID token"])
                    return
                }
                let claims = Self.claims(of: token)
                self.finish(["action": "done", "idToken": token, "email": claims["email"] as? String ?? "", "name": claims["name"] as? String ?? ""])
            }
        }.resume()
    }

    private func finish(_ result: [String: Any]) {
        guard !finished else { return }
        finished = true
        done(result)
        session = nil
        selfRetain = nil
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { anchor }

    /// The payload of a JWT, for display only (the server checks the token).
    private static func claims(of jwt: String) -> [String: Any] {
        let parts = jwt.split(separator: ".")
        guard parts.count == 3 else { return [:] }
        var text = String(parts[1]).replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while text.count % 4 != 0 { text += "=" }
        guard let data = Data(base64Encoded: text), let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return [:] }
        return json
    }

    private static func randomBase64URL(byteCount: Int) -> String {
        var bytes = [UInt8](repeating: 0, count: byteCount)
        _ = SecRandomCopyBytes(kSecRandomDefault, byteCount, &bytes)
        return base64URL(Data(bytes))
    }

    private static func base64URL(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}
