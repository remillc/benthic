// SPDX-License-Identifier: GPL-2.0
import CoreLocation
import Foundation

/// The device's position for the position buttons (task 2026-12-26-679): the permission "while using the app" only (never
/// in the background: Info.plist has NSLocationWhenInUseUsageDescription and no background mode for the location), asked
/// after Benthic's explanation, and one reading at a time. The web view's own geolocation is not used: it would ask a second
/// time, for the page.
///
/// Everything runs on the main thread (CLLocationManager's delegate is called on the thread that created it).
final class DeviceLocation: NSObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var authorizationWaiters: [(String) -> Void] = []
    private var fixWaiters: [(CLLocation?) -> Void] = []
    private var giveUp: DispatchWorkItem?

    override init() {
        super.init()
        manager.delegate = self
    }

    /// "granted", "denied" or "prompt", in the words of permissionStatus.
    var state: String {
        switch manager.authorizationStatus {
        case .authorizedWhenInUse, .authorizedAlways: return "granted"
        case .notDetermined: return "prompt"
        default: return "denied"
        }
    }

    /// iOS's request; `completion` gets the state once the diver has answered.
    func requestAuthorization(_ completion: @escaping (String) -> Void) {
        guard manager.authorizationStatus == .notDetermined else {
            completion(state)
            return
        }
        authorizationWaiters.append(completion)
        manager.requestWhenInUseAuthorization()
    }

    /// One reading: the last one when it is recent enough, else a new one within `timeout` seconds; nil without a fix.
    func current(highAccuracy: Bool, timeout: TimeInterval, maximumAge: TimeInterval, completion: @escaping (CLLocation?) -> Void) {
        guard state == "granted" else {
            completion(nil)
            return
        }
        if maximumAge > 0, let last = manager.location, -last.timestamp.timeIntervalSinceNow <= maximumAge {
            completion(last)
            return
        }
        fixWaiters.append(completion)
        guard fixWaiters.count == 1 else { return }
        manager.desiredAccuracy = highAccuracy ? kCLLocationAccuracyBest : kCLLocationAccuracyKilometer
        let item = DispatchWorkItem { [weak self] in self?.finish(nil) }
        giveUp = item
        DispatchQueue.main.asyncAfter(deadline: .now() + timeout, execute: item)
        manager.requestLocation()
    }

    private func finish(_ location: CLLocation?) {
        giveUp?.cancel()
        giveUp = nil
        let waiting = fixWaiters
        fixWaiters = []
        for completion in waiting { completion(location) }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard manager.authorizationStatus != .notDetermined, !authorizationWaiters.isEmpty else { return }
        let waiting = authorizationWaiters
        authorizationWaiters = []
        for completion in waiting { completion(state) }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        finish(locations.last)
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        finish(nil)
    }
}
