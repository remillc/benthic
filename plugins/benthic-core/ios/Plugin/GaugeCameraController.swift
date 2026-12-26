// SPDX-License-Identifier: GPL-2.0
import AVFoundation
import PhotosUI
import UIKit
import Vision

/// The full-screen camera that reads cylinder pressures (docs/ui-specification.md, "Reading cylinder
/// pressures from a photo"), the iOS counterpart of GaugeCameraActivity.kt: the same screen (✕, title and
/// cylinder, flash; the wide rounded frame with the outside dimmed; the two hints or the "nothing read" card;
/// Photos, the shutter, "Saisir à la main"), every text from the "options" the web layer passes, and the
/// same answers. Calls `completion` once with {action: "cancelled"}, {action: "manual"} or
/// {action: "photo", thumbnail, blocks}; with nothing recognised it stays open on the alert instead.
///
/// Privacy: the live preview is never stored or analysed; a still capture and a picked photo are only held
/// in memory while they are read. Nothing goes over the network.
final class GaugeCameraController: UIViewController, AVCapturePhotoCaptureDelegate, PHPickerViewControllerDelegate {
    private let options: [String: Any]
    private let completion: ([String: Any]) -> Void

    private let session = AVCaptureSession()
    private let stillOutput = AVCapturePhotoOutput()
    private var device: AVCaptureDevice?
    private var previewLayer: AVCaptureVideoPreviewLayer?
    private let sessionQueue = DispatchQueue(label: "app.benthicdivelog.gauge-camera")

    private let scrim = CAShapeLayer()
    private let rim = CAShapeLayer()
    private var frameRect = CGRect.zero

    private let closeButton = UIButton(type: .system)
    private let flashButton = UIButton(type: .system)
    private let titleLabel = UILabel()
    private let subtitleLabel = UILabel()
    private let hintMain = UILabel()
    private let hintSub = UILabel()
    private let alertCard = UIView()
    private let alertIcon = UIImageView()
    private let alertTitle = UILabel()
    private let alertText = UILabel()
    private let permissionLabel = UILabel()
    private let permissionButton = UIButton(type: .custom)
    private let photosButton = UIControl()
    private let photosBox = UIView()
    private let photosIcon = UIImageView()
    private let photosLabel = UILabel()
    private let shutter = ShutterButton()
    private let manualButton = UIButton(type: .custom)

    private var cameraShown = false
    /// The alert « Appareil photo non autorisé » waits for this screen to be on screen.
    private var refusedPending = false
    private var alertShown = false
    private var torchOn = false
    private var busy = false
    private var finished = false

    private static let grey = UIColor(red: 0xD7 / 255.0, green: 0xD9 / 255.0, blue: 0xDB / 255.0, alpha: 1)
    private static let card = UIColor(red: 0x2B / 255.0, green: 0x2F / 255.0, blue: 0x33 / 255.0, alpha: 1)
    private static let ink = UIColor(red: 0x1F / 255.0, green: 0x21 / 255.0, blue: 0x24 / 255.0, alpha: 1)
    private static let warning = UIColor(red: 1, green: 0x8A / 255.0, blue: 0x80 / 255.0, alpha: 1)

    init(options: [String: Any], completion: @escaping ([String: Any]) -> Void) {
        self.options = options
        self.completion = completion
        super.init(nibName: nil, bundle: nil)
        modalPresentationStyle = .fullScreen
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    private func text(_ key: String) -> String { options[key] as? String ?? "" }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    // MARK: Views

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black

        scrim.fillRule = .evenOdd
        scrim.fillColor = UIColor(white: 0, alpha: 0.55).cgColor
        rim.fillColor = UIColor.clear.cgColor
        rim.strokeColor = UIColor.white.cgColor
        rim.lineWidth = 3
        view.layer.addSublayer(scrim)
        view.layer.addSublayer(rim)

        let symbol = UIImage.SymbolConfiguration(pointSize: 20, weight: .semibold)
        closeButton.setImage(UIImage(systemName: "xmark", withConfiguration: symbol), for: .normal)
        closeButton.tintColor = .white
        closeButton.accessibilityLabel = text("close")
        closeButton.addTarget(self, action: #selector(closeTapped), for: .touchUpInside)
        view.addSubview(closeButton)

        titleLabel.text = text("title")
        titleLabel.textColor = .white
        titleLabel.font = .systemFont(ofSize: 20, weight: .semibold)
        titleLabel.accessibilityTraits = .header
        subtitleLabel.text = text("subtitle")
        subtitleLabel.textColor = Self.grey
        subtitleLabel.font = .systemFont(ofSize: 14)
        view.addSubview(titleLabel)
        view.addSubview(subtitleLabel)

        flashButton.setImage(UIImage(systemName: "bolt", withConfiguration: symbol), for: .normal)
        flashButton.tintColor = .white
        flashButton.accessibilityLabel = text("flash")
        flashButton.isHidden = true
        flashButton.addTarget(self, action: #selector(flashTapped), for: .touchUpInside)
        view.addSubview(flashButton)

        for (label, size, color) in [(hintMain, CGFloat(16), UIColor.white), (hintSub, CGFloat(14), Self.grey)] {
            label.textColor = color
            label.font = .systemFont(ofSize: size)
            label.textAlignment = .center
            label.numberOfLines = 0
            view.addSubview(label)
        }
        hintMain.text = text("hintMain")
        hintSub.text = text("hintSub")

        alertCard.backgroundColor = Self.card
        alertCard.layer.cornerRadius = 16
        alertCard.isHidden = true
        alertCard.isAccessibilityElement = true
        alertCard.accessibilityLabel = "\(text("nothingTitle")). \(text("nothingText"))"
        alertIcon.image = UIImage(systemName: "exclamationmark.triangle", withConfiguration: UIImage.SymbolConfiguration(pointSize: 20, weight: .regular))
        alertIcon.tintColor = Self.warning
        alertIcon.contentMode = .center
        alertTitle.text = text("nothingTitle")
        alertTitle.textColor = .white
        alertTitle.font = .systemFont(ofSize: 16, weight: .semibold)
        alertTitle.numberOfLines = 0
        alertText.text = text("nothingText")
        alertText.textColor = Self.grey
        alertText.font = .systemFont(ofSize: 14)
        alertText.numberOfLines = 0
        alertCard.addSubview(alertIcon)
        alertCard.addSubview(alertTitle)
        alertCard.addSubview(alertText)
        view.addSubview(alertCard)

        permissionLabel.textColor = .white
        permissionLabel.font = .systemFont(ofSize: 16)
        permissionLabel.textAlignment = .center
        permissionLabel.numberOfLines = 0
        permissionLabel.isHidden = true
        permissionButton.setTitle(text("permissionButton"), for: .normal)
        permissionButton.setTitleColor(Self.ink, for: .normal)
        permissionButton.titleLabel?.font = .systemFont(ofSize: 17, weight: .semibold)
        permissionButton.backgroundColor = .white
        permissionButton.layer.cornerRadius = 22
        permissionButton.contentEdgeInsets = UIEdgeInsets(top: 0, left: 24, bottom: 0, right: 24)
        permissionButton.isHidden = true
        permissionButton.addTarget(self, action: #selector(askPermission), for: .touchUpInside)
        view.addSubview(permissionLabel)
        view.addSubview(permissionButton)

        photosButton.isAccessibilityElement = true
        photosButton.accessibilityLabel = text("photosDescription")
        photosButton.accessibilityTraits = .button
        photosButton.addTarget(self, action: #selector(photosTapped), for: .touchUpInside)
        photosBox.isUserInteractionEnabled = false
        photosBox.backgroundColor = Self.card
        photosBox.layer.cornerRadius = 12
        photosBox.layer.borderWidth = 2
        photosBox.layer.borderColor = UIColor.white.cgColor
        photosIcon.image = UIImage(systemName: "photo", withConfiguration: UIImage.SymbolConfiguration(pointSize: 20, weight: .regular))
        photosIcon.tintColor = .white
        photosIcon.contentMode = .center
        photosBox.addSubview(photosIcon)
        photosLabel.text = text("photos")
        photosLabel.textColor = .white
        photosLabel.font = .systemFont(ofSize: 14, weight: .medium)
        photosLabel.isUserInteractionEnabled = false
        photosButton.addSubview(photosBox)
        photosButton.addSubview(photosLabel)
        view.addSubview(photosButton)

        shutter.accessibilityLabel = text("shutter")
        shutter.addTarget(self, action: #selector(shutterTapped), for: .touchUpInside)
        view.addSubview(shutter)

        manualButton.setTitle(text("manual"), for: .normal)
        manualButton.titleLabel?.font = .systemFont(ofSize: 14, weight: .medium)
        manualButton.titleLabel?.numberOfLines = 2
        manualButton.titleLabel?.textAlignment = .right
        manualButton.contentHorizontalAlignment = .right
        manualButton.addTarget(self, action: #selector(manualTapped), for: .touchUpInside)
        view.addSubview(manualButton)

        showAlert(options["nothingRead"] as? Bool ?? false)
        checkPermission()
    }

    /// Positions what depends on the safe area and on the frame, as GaugeCameraActivity.layoutAround does.
    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let bounds = view.bounds
        let safe = view.safeAreaInsets
        let w = bounds.width
        let h = bounds.height
        previewLayer?.frame = bounds
        updatePreviewOrientation()

        // Top: ✕, the title with the cylinder and gas under it, the flash.
        let rowTop = safe.top + 4
        closeButton.frame = CGRect(x: safe.left + 4, y: rowTop, width: 44, height: 44)
        flashButton.frame = CGRect(x: w - safe.right - 8 - 44, y: rowTop, width: 44, height: 44)
        let titleX = closeButton.frame.maxX + 4
        let titleW = max(0, flashButton.frame.minX - 4 - titleX)
        let titleH = ceil(titleLabel.font.lineHeight)
        let subH = ceil(subtitleLabel.font.lineHeight)
        let titleY = rowTop + 22 - (titleH + subH) / 2
        titleLabel.frame = CGRect(x: titleX, y: titleY, width: titleW, height: titleH)
        subtitleLabel.frame = CGRect(x: titleX, y: titleY + titleH, width: titleW, height: subH)

        // The frame: as wide as the screen less 12 pt, a third of the way down.
        let frameH = min(220, h * 0.4)
        frameRect = CGRect(x: safe.left + 12, y: h * 0.32, width: max(0, w - safe.left - safe.right - 24), height: frameH)
        let hole = UIBezierPath(roundedRect: frameRect, cornerRadius: 28)
        let outside = UIBezierPath(rect: bounds)
        outside.append(hole)
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        scrim.frame = bounds
        scrim.path = outside.cgPath
        rim.frame = bounds
        rim.path = hole.cgPath
        CATransaction.commit()

        // Under the frame: the two hints, or the alert card.
        let hintW = max(0, w - safe.left - safe.right - 48)
        let mainH = ceil(hintMain.sizeThatFits(CGSize(width: hintW, height: .greatestFiniteMagnitude)).height)
        let subHintH = ceil(hintSub.sizeThatFits(CGSize(width: hintW, height: .greatestFiniteMagnitude)).height)
        hintMain.frame = CGRect(x: safe.left + 24, y: frameRect.maxY + 70, width: hintW, height: mainH)
        hintSub.frame = CGRect(x: safe.left + 24, y: hintMain.frame.maxY + 6, width: hintW, height: subHintH)

        let cardW = max(0, w - safe.left - safe.right - 32)
        let textX: CGFloat = 16 + 24 + 12
        let textW = max(0, cardW - textX - 16)
        let aTitleH = ceil(alertTitle.sizeThatFits(CGSize(width: textW, height: .greatestFiniteMagnitude)).height)
        let aTextH = ceil(alertText.sizeThatFits(CGSize(width: textW, height: .greatestFiniteMagnitude)).height)
        alertCard.frame = CGRect(x: safe.left + 16, y: frameRect.maxY + 50, width: cardW, height: 12 + aTitleH + 2 + aTextH + 12)
        alertIcon.frame = CGRect(x: 16, y: 12, width: 24, height: 24)
        alertTitle.frame = CGRect(x: textX, y: 12, width: textW, height: aTitleH)
        alertText.frame = CGRect(x: textX, y: 12 + aTitleH + 2, width: textW, height: aTextH)

        // The permission text and its button, in the middle.
        let permW = max(0, w - safe.left - safe.right - 64)
        let permH = ceil(permissionLabel.sizeThatFits(CGSize(width: permW, height: .greatestFiniteMagnitude)).height)
        let buttonW = min(permW, ceil(permissionButton.sizeThatFits(CGSize(width: permW, height: 44)).width))
        let blockH = permH + (permissionButton.isHidden ? 0 : 16 + 44)
        let permY = (h - blockH) / 2
        permissionLabel.frame = CGRect(x: safe.left + 32, y: permY, width: permW, height: permH)
        permissionButton.frame = CGRect(x: (w - buttonW) / 2, y: permY + permH + 16, width: buttonW, height: 44)

        // Bottom: Photos, the shutter, "Saisir à la main"; the row ends 56 pt above the bottom, clear of the home indicator.
        let rowBottom = h - max(56, safe.bottom + 24)
        let centreY = rowBottom - 38
        let sideX = safe.left + 32
        let sideW: CGFloat = 96
        shutter.frame = CGRect(x: (w - 76) / 2, y: centreY - 38, width: 76, height: 76)
        let labelH = ceil(photosLabel.font.lineHeight)
        let photosH = 48 + 4 + labelH
        photosButton.frame = CGRect(x: sideX, y: centreY - photosH / 2, width: sideW, height: photosH)
        photosBox.frame = CGRect(x: 0, y: 0, width: 48, height: 48)
        photosIcon.frame = photosBox.bounds
        photosLabel.frame = CGRect(x: 0, y: 52, width: sideW, height: labelH)
        let manualW = alertShown ? min(sideW + 40, ceil(manualButton.sizeThatFits(CGSize(width: sideW + 40, height: 44)).width)) : sideW
        manualButton.frame = CGRect(x: w - safe.right - 32 - manualW, y: centreY - 22, width: manualW, height: 44)
    }

    override func viewWillTransition(to size: CGSize, with coordinator: UIViewControllerTransitionCoordinator) {
        super.viewWillTransition(to: size, with: coordinator)
        coordinator.animate(alongsideTransition: nil) { _ in self.updatePreviewOrientation() }
    }

    private func showAlert(_ show: Bool) {
        alertShown = show
        alertCard.isHidden = !show
        hintMain.isHidden = show || !cameraShown
        hintSub.isHidden = show || !cameraShown
        // "Saisir à la main" becomes a white filled button.
        if show {
            manualButton.setTitleColor(Self.ink, for: .normal)
            manualButton.backgroundColor = .white
            manualButton.layer.cornerRadius = 22
            manualButton.contentEdgeInsets = UIEdgeInsets(top: 0, left: 16, bottom: 0, right: 16)
            manualButton.contentHorizontalAlignment = .center
            manualButton.titleLabel?.textAlignment = .center
        } else {
            manualButton.setTitleColor(.white, for: .normal)
            manualButton.backgroundColor = .clear
            manualButton.contentEdgeInsets = .zero
            manualButton.contentHorizontalAlignment = .right
            manualButton.titleLabel?.textAlignment = .right
        }
        view.setNeedsLayout()
    }

    private func showPermission(_ message: String, button: Bool, action: String = "") {
        cameraShown = false
        if action.isEmpty {
            permissionLabel.text = message
        } else {
            // The reason, then in bold the sentence that says what the button does (task 2026-12-26-679, ios-manometre-autorisation).
            let text = NSMutableAttributedString(string: message + "\n", attributes: [.font: UIFont.systemFont(ofSize: 16)])
            text.append(NSAttributedString(string: action, attributes: [.font: UIFont.systemFont(ofSize: 16, weight: .semibold)]))
            let paragraph = NSMutableParagraphStyle()
            paragraph.alignment = .center
            text.addAttribute(.paragraphStyle, value: paragraph, range: NSRange(location: 0, length: text.length))
            permissionLabel.attributedText = text
        }
        permissionLabel.isHidden = false
        permissionButton.isHidden = !button
        shutter.isHidden = true
        flashButton.isHidden = true
        scrim.isHidden = true
        rim.isHidden = true
        hintMain.isHidden = true
        hintSub.isHidden = true
        alertCard.isHidden = true
        view.setNeedsLayout()
    }

    // MARK: Permission and camera

    /// iPad (task 2026-12-26-679): Benthic's explanation was shown over the dive before this screen (`askNow`), so the camera's
    /// frame is drawn and iOS asks at once (tablette-autorisation-appareil-photo-systeme); a refusal is the alert over the frame.
    /// iPhone: the explanation is here, its button asks (ios-manometre-autorisation); a refusal is the alert over it.
    private var asksOverFrame: Bool {
        (options["askNow"] as? Bool ?? false) || UIDevice.current.userInterfaceIdiom == .pad
    }

    private func checkPermission() {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized:
            startCamera()
        case .notDetermined:
            if asksOverFrame {
                showFrameOnly()
                askPermission()
            } else {
                showPermission(text("permissionReason"), button: true, action: text("permissionAction"))
            }
        default:
            if asksOverFrame { showFrameOnly() } else { showPermission(text("permissionReason"), button: true, action: text("permissionAction")) }
            presentRefused()
        }
    }

    @objc private func askPermission() {
        AVCaptureDevice.requestAccess(for: .video) { granted in
            DispatchQueue.main.async {
                if granted { self.startCamera() } else { self.presentRefused() }
            }
        }
    }

    /// The camera's frame and its hints, without the camera (while iOS asks, or after a refusal on iPad).
    private func showFrameOnly() {
        cameraShown = false
        permissionLabel.isHidden = true
        permissionButton.isHidden = true
        shutter.isHidden = false
        shutter.isEnabled = false
        scrim.isHidden = false
        rim.isHidden = false
        hintMain.isHidden = false
        hintSub.isHidden = false
        alertCard.isHidden = true
        view.setNeedsLayout()
    }

    /// « Appareil photo non autorisé » with « Saisir à la main » and « Réglages » (ios-autorisation-appareil-photo-refusee).
    private func presentRefused() {
        guard view.window != nil, presentedViewController == nil else {
            refusedPending = true
            return
        }
        refusedPending = false
        let alert = UIAlertController(title: text("refusedTitle"), message: text("refusedText"), preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: text("manual"), style: .default) { [weak self] _ in self?.manualTapped() })
        let settings = UIAlertAction(title: text("settings"), style: .default) { _ in
            if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
        }
        alert.addAction(settings)
        alert.preferredAction = settings
        present(alert, animated: true)
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        if refusedPending { presentRefused() }
    }

    private func startCamera() {
        guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back) ?? AVCaptureDevice.default(for: .video),
              let input = try? AVCaptureDeviceInput(device: device) else {
            return showPermission(text("cameraFailed"), button: false)
        }
        session.beginConfiguration()
        session.sessionPreset = .photo
        guard session.canAddInput(input), session.canAddOutput(stillOutput) else {
            session.commitConfiguration()
            return showPermission(text("cameraFailed"), button: false)
        }
        session.addInput(input)
        session.addOutput(stillOutput)
        session.commitConfiguration()
        self.device = device

        cameraShown = true
        permissionLabel.isHidden = true
        permissionButton.isHidden = true
        shutter.isHidden = false
        shutter.isEnabled = true
        scrim.isHidden = false
        rim.isHidden = false
        flashButton.isHidden = !device.hasTorch
        showAlert(alertShown)

        let layer = AVCaptureVideoPreviewLayer(session: session)
        layer.videoGravity = .resizeAspectFill
        layer.frame = view.bounds
        view.layer.insertSublayer(layer, at: 0)
        previewLayer = layer
        updatePreviewOrientation()
        let running = session
        sessionQueue.async { running.startRunning() }
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        // The photo picker is presented over this screen: only stop when this screen itself goes.
        guard isBeingDismissed || finished else { return }
        setTorch(false)
        let running = session
        sessionQueue.async { if running.isRunning { running.stopRunning() } }
    }

    /// The preview and the still follow the interface's orientation, so the frame maps onto the photo.
    private var videoOrientation: AVCaptureVideoOrientation {
        switch view.window?.windowScene?.interfaceOrientation ?? .portrait {
        case .landscapeLeft: return .landscapeLeft
        case .landscapeRight: return .landscapeRight
        case .portraitUpsideDown: return .portraitUpsideDown
        default: return .portrait
        }
    }

    private func updatePreviewOrientation() {
        let orientation = videoOrientation
        if let connection = previewLayer?.connection, connection.isVideoOrientationSupported {
            connection.videoOrientation = orientation
        }
    }

    @objc private func flashTapped() {
        setTorch(!torchOn)
    }

    private func setTorch(_ on: Bool) {
        guard let device, device.hasTorch else { return }
        do {
            try device.lockForConfiguration()
            device.torchMode = on ? .on : .off
            device.unlockForConfiguration()
            torchOn = on
        } catch {
            torchOn = false
        }
        let symbol = UIImage.SymbolConfiguration(pointSize: 20, weight: .semibold)
        flashButton.setImage(UIImage(systemName: torchOn ? "bolt.fill" : "bolt", withConfiguration: symbol), for: .normal)
        flashButton.accessibilityTraits = torchOn ? [.button, .selected] : .button
    }

    // MARK: Capture and analysis

    private func setBusy(_ value: Bool) {
        busy = value
        shutter.alpha = value ? 0.4 : 1
    }

    @objc private func shutterTapped() {
        guard cameraShown, !busy, !finished, session.isRunning else { return }
        setBusy(true)
        if let connection = stillOutput.connection(with: .video), connection.isVideoOrientationSupported {
            connection.videoOrientation = videoOrientation
        }
        let settings = AVCapturePhotoSettings(format: [AVVideoCodecKey: AVVideoCodecType.jpeg])
        // The torch stays as the diver set it; no extra flash on top.
        settings.flashMode = .off
        stillOutput.capturePhoto(with: settings, delegate: self)
    }

    func photoOutput(_ output: AVCapturePhotoOutput, didFinishProcessingPhoto photo: AVCapturePhoto, error: Error?) {
        let data = error == nil ? photo.fileDataRepresentation() : nil
        DispatchQueue.main.async {
            guard let data, let image = UIImage(data: data) else {
                self.setBusy(false)
                self.nothingRead()
                return
            }
            let bounds = self.view.bounds
            let frame = self.frameRect
            DispatchQueue.global(qos: .userInitiated).async {
                let upright = GaugeCameraController.upright(image, maxSide: 2048)
                let cropped = upright.flatMap { GaugeCameraController.crop($0, to: frame, shownIn: bounds) } ?? upright
                let result = GaugeCameraController.read(cropped)
                DispatchQueue.main.async { self.show(result) }
            }
        }
    }

    @objc private func photosTapped() {
        guard !busy, !finished else { return }
        var config = PHPickerConfiguration()
        config.filter = .images
        config.selectionLimit = 1
        let picker = PHPickerViewController(configuration: config)
        picker.delegate = self
        present(picker, animated: true)
    }

    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        guard let provider = results.first?.itemProvider, provider.canLoadObject(ofClass: UIImage.self) else { return }
        setBusy(true)
        provider.loadObject(ofClass: UIImage.self) { object, _ in
            let image = object as? UIImage
            DispatchQueue.global(qos: .userInitiated).async {
                let result = GaugeCameraController.read(image.flatMap { GaugeCameraController.upright($0, maxSide: 2048) })
                DispatchQueue.main.async { self.show(result) }
            }
        }
    }

    /// Reads a picture (off the main thread): the page's answer, or nil when no text was found.
    private static func read(_ image: UIImage?) -> [String: Any]? {
        guard let image else { return nil }
        let blocks = recognise(image)
        guard !blocks.isEmpty, let small = thumbnail(image) else { return nil }
        return ["action": "photo", "thumbnail": small, "blocks": blocks]
    }

    /// With nothing found the camera stays open on the alert, else the result goes to the page.
    private func show(_ result: [String: Any]?) {
        guard let result else {
            setBusy(false)
            nothingRead()
            return
        }
        finish(result)
    }

    private func nothingRead() {
        showAlert(true)
        UIAccessibility.post(notification: .announcement, argument: "\(text("nothingTitle")). \(text("nothingText"))")
    }

    /// Vision's text recognition, line by line: the text, its box in fractions (0 to 1) of the picture with the
    /// origin at the top left, as GaugeRecognizer.kt gives them, and the recogniser's confidence. Every rule about
    /// pressures is in the app's JavaScript (app/src/lib/gauge-reading.js).
    private static func recognise(_ image: UIImage) -> [[String: Any]] {
        guard let cgImage = image.cgImage else { return [] }
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = false
        let handler = VNImageRequestHandler(cgImage: cgImage, orientation: .up, options: [:])
        do {
            try handler.perform([request])
        } catch {
            return []
        }
        var out: [[String: Any]] = []
        for observation in request.results ?? [] {
            guard let candidate = observation.topCandidates(1).first else { continue }
            // Vision's boxes are normalised with the origin at the bottom left.
            let box = observation.boundingBox
            func clamp(_ v: CGFloat) -> Double { Double(min(max(v, 0), 1)) }
            out.append([
                "text": candidate.string,
                "left": clamp(box.minX),
                "top": clamp(1 - box.maxY),
                "right": clamp(box.maxX),
                "bottom": clamp(1 - box.minY),
                "confidence": Double(candidate.confidence),
            ])
        }
        return out
    }

    /// The picture drawn upright (its orientation applied) at about `maxSide` pixels at most.
    private static func upright(_ image: UIImage, maxSide: CGFloat) -> UIImage? {
        let size = image.size
        guard size.width > 0, size.height > 0 else { return nil }
        let scale = min(1, maxSide / max(size.width * image.scale, size.height * image.scale)) * image.scale
        let target = CGSize(width: max(1, floor(size.width * scale)), height: max(1, floor(size.height * scale)))
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: target, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: target))
        }
    }

    /// The part of an upright picture under `frame`, for a preview that fills `bounds` (aspect fill, centred).
    private static func crop(_ image: UIImage, to frame: CGRect, shownIn bounds: CGRect) -> UIImage? {
        guard let cgImage = image.cgImage, bounds.width > 0, bounds.height > 0, frame.width > 0, frame.height > 0 else { return nil }
        let iw = CGFloat(cgImage.width)
        let ih = CGFloat(cgImage.height)
        let s = max(bounds.width / iw, bounds.height / ih)
        let dx = (bounds.width - iw * s) / 2
        let dy = (bounds.height - ih * s) / 2
        let rect = CGRect(x: (frame.minX - dx) / s, y: (frame.minY - dy) / s, width: frame.width / s, height: frame.height / s)
            .integral
            .intersection(CGRect(x: 0, y: 0, width: iw, height: ih))
        guard !rect.isNull, rect.width >= 1, rect.height >= 1, let part = cgImage.cropping(to: rect) else { return nil }
        return UIImage(cgImage: part)
    }

    /// The picture as a small JPEG in base64: all the page keeps of it.
    private static func thumbnail(_ image: UIImage) -> String? {
        guard let cgImage = image.cgImage else { return nil }
        let width = min(480, CGFloat(cgImage.width))
        let height = max(1, floor(CGFloat(cgImage.height) * width / CGFloat(cgImage.width)))
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let small = UIGraphicsImageRenderer(size: CGSize(width: width, height: height), format: format).image { _ in
            image.draw(in: CGRect(x: 0, y: 0, width: width, height: height))
        }
        return small.jpegData(compressionQuality: 0.8)?.base64EncodedString()
    }

    // MARK: Ending

    @objc private func closeTapped() { finish(["action": "cancelled"]) }

    @objc private func manualTapped() { finish(["action": "manual"]) }

    private func finish(_ result: [String: Any]) {
        guard !finished else { return }
        finished = true
        let done = completion
        dismiss(animated: true) { done(result) }
    }
}

/// The shutter: a white ring (76 pt, 4 pt wide) around a white disc (60 pt), as the mock-up draws it.
private final class ShutterButton: UIControl {
    private let ring = CAShapeLayer()
    private let disc = CAShapeLayer()

    override init(frame: CGRect) {
        super.init(frame: frame)
        ring.fillColor = UIColor.clear.cgColor
        ring.strokeColor = UIColor.white.cgColor
        ring.lineWidth = 4
        disc.fillColor = UIColor.white.cgColor
        layer.addSublayer(ring)
        layer.addSublayer(disc)
        isAccessibilityElement = true
        accessibilityTraits = .button
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    override func layoutSubviews() {
        super.layoutSubviews()
        let c = CGPoint(x: bounds.midX, y: bounds.midY)
        ring.frame = bounds
        disc.frame = bounds
        ring.path = UIBezierPath(arcCenter: c, radius: 36, startAngle: 0, endAngle: 2 * .pi, clockwise: true).cgPath
        disc.path = UIBezierPath(arcCenter: c, radius: 30, startAngle: 0, endAngle: 2 * .pi, clockwise: true).cgPath
    }

    override var isHighlighted: Bool {
        didSet { disc.opacity = isHighlighted ? 0.7 : 1 }
    }
}
