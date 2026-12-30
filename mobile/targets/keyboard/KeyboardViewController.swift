import UIKit

private let amber = UIColor(red: 1, green: 0.714, blue: 0.153, alpha: 1)
private let nib = UIColor(red: 0.114, green: 0.141, blue: 0.2, alpha: 1)
private func shade(_ light: CGFloat, _ dark: CGFloat) -> UIColor {
  UIColor { UIColor(white: $0.userInterfaceStyle == .dark ? dark : light, alpha: 1) }
}

/// The nib of the logo, in one color, with its slit and eye cut out.
private let logo: UIImage = {
  let side: CGFloat = 28
  return UIGraphicsImageRenderer(size: CGSize(width: side, height: side)).image { context in
    let c = context.cgContext
    c.scaleBy(x: side / 557, y: side / 557)
    c.translateBy(x: -235, y: -232)
    let body = UIBezierPath()
    body.move(to: CGPoint(x: 247, y: 777))
    body.addLine(to: CGPoint(x: 557.4, y: 742.5))
    body.addArc(withCenter: CGPoint(x: 530, y: 494), radius: 250, startAngle: atan2(248.5, 27.4), endAngle: atan2(-27.4, -248.5), clockwise: false)
    body.close()
    body.lineWidth = 24
    body.lineJoinStyle = .round
    body.fill()
    body.stroke()
    c.setBlendMode(.clear)
    let slit = UIBezierPath()
    slit.move(to: CGPoint(x: 226, y: 798))
    slit.addLine(to: CGPoint(x: 530, y: 494))
    slit.lineWidth = 34
    slit.stroke()
    UIBezierPath(arcCenter: CGPoint(x: 530, y: 494), radius: 66, startAngle: 0, endAngle: 2 * .pi, clockwise: true).fill()
  }.withRenderingMode(.alwaysTemplate)
}()

/// Written without spaces between words.
private let unspaced: Set = ["zh", "ja", "yue", "th", "lo", "my", "km"]

/// A plain keyboard with a microphone on top. Hearing.swift listens and recognizes; without Full Access only the keys work.
final class KeyboardViewController: UIInputViewController {
  private enum Page { case letters, numbers, symbols }
  private enum Phase { case off, ready, listening, finishing }

  private let status = UILabel()
  private let mic = UIButton(type: .system)
  private let cancel = UIButton(type: .system)
  private let language = UIButton(type: .system)
  private let rows = UIStackView()
  private var page = Page.letters
  private var capital = false
  private var letters: [UIButton] = []
  private var shift: UIButton?
  private var deleting: Timer?
  /// Lengths that grow on an iPad: what they are on an iPhone, and there.
  private var lengths: [(constraint: NSLayoutConstraint, iPhone: CGFloat, iPad: CGFloat)] = []
  private var large = false

  private lazy var hearing = Hearing(own: { name in
    let dot = name.split(separator: ".").map(String.init)
    return dot.count == 2 ? Bundle.main.url(forResource: dot[0], withExtension: dot[1]) : nil
  }, models: { Shelf.models })
  /// The microphone key is held down.
  private var holding = false

  override func viewDidLoad() {
    super.viewDidLoad()
    status.font = .systemFont(ofSize: 15)
    status.adjustsFontForContentSizeCategory = true
    status.textColor = shade(0.35, 0.7)
    status.numberOfLines = 2
    status.lineBreakMode = .byTruncatingHead

    cancel.setImage(UIImage(systemName: "xmark"), for: .normal)
    cancel.tintColor = shade(0.09, 0.95)
    cancel.accessibilityLabel = "Cancel dictation"
    cancel.addAction(UIAction { [weak self] _ in self?.hearing.cancel() }, for: .touchUpInside)
    language.titleLabel?.font = .systemFont(ofSize: 15, weight: .semibold)
    language.tintColor = shade(0.09, 0.95)
    language.backgroundColor = shade(1, 0.42)
    language.layer.cornerRadius = 21
    language.isHidden = true
    language.addAction(UIAction { [weak self] _ in
      UIImpactFeedbackGenerator(style: .light).impactOccurred()
      Shelf.next()
      self?.hearing.prepare()
      self?.look()
    }, for: .touchUpInside)
    mic.layer.cornerRadius = 21
    mic.addAction(UIAction { [weak self] _ in self?.dictate() }, for: .touchUpInside)
    let hold = UILongPressGestureRecognizer(target: self, action: #selector(held))
    hold.minimumPressDuration = 0.26
    mic.addGestureRecognizer(hold)

    let top = UIStackView(arrangedSubviews: [cancel, status, language, mic])
    top.alignment = .center
    top.spacing = 8
    rows.axis = .vertical
    rows.distribution = .fillEqually
    rows.spacing = 10
    let all = UIStackView(arrangedSubviews: [top, rows])
    all.axis = .vertical
    all.spacing = 8
    all.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(all)
    lengths = [
      (mic.widthAnchor.constraint(equalToConstant: 60), 60, 96),
      (mic.heightAnchor.constraint(equalToConstant: 42), 42, 54),
      (language.heightAnchor.constraint(equalToConstant: 42), 42, 54),
      (language.widthAnchor.constraint(greaterThanOrEqualToConstant: 52), 52, 72),
      (top.heightAnchor.constraint(equalToConstant: 44), 44, 58),
      (rows.heightAnchor.constraint(equalToConstant: 204), 204, 272),
    ]
    NSLayoutConstraint.activate(lengths.map(\.constraint) + [
      all.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 4),
      all.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -4),
      all.topAnchor.constraint(equalTo: view.topAnchor, constant: 8),
      all.bottomAnchor.constraint(equalTo: view.bottomAnchor, constant: -5),
      cancel.widthAnchor.constraint(equalToConstant: 44),
    ])
    top.isLayoutMarginsRelativeArrangement = true
    top.layoutMargins = UIEdgeInsets(top: 0, left: 8, bottom: 0, right: 4)
    build()
    hearing.languages = {
      let among = Shelf.among()
      let json = try? JSONSerialization.data(withJSONObject: among.map { ["path": $0.file, "lang": $0.lang] })
      return (json.map { String(decoding: $0, as: UTF8.self) } ?? "[]", among.reduce(into: []) { if !$0.contains($1.file) { $0.append($1.file) } })
    }
    hearing.remembered = {
      let all = ["words", "names", "settings"].compactMap { name in Shelf.remembered(name).map { "\"\(name)\":" + String(decoding: $0, as: UTF8.self) } }
      return "{" + all.joined(separator: ",") + "}"
    }
    hearing.onChange = { [weak self] in self?.look() }
    hearing.onSaid = { [weak self] in self?.type($0) }
    hearing.page.alpha = 0.01
    hearing.page.isUserInteractionEnabled = false
    hearing.page.accessibilityElementsHidden = true
  }

  override func viewWillAppear(_ animated: Bool) {
    super.viewWillAppear(animated)
    build()
    look()
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    guard hasFullAccess else { return }
    if hearing.page.superview == nil { view.insertSubview(hearing.page, at: 0) }
    // ready before the first tap; own words may have changed in the app
    hearing.open()
    look()
  }

  override func viewWillDisappear(_ animated: Bool) {
    super.viewWillDisappear(animated)
    hearing.cancel()
  }

  /// An iPad's keyboard can also float, as narrow as an iPhone's.
  override func viewDidLayoutSubviews() {
    super.viewDidLayoutSubviews()
    let now = traitCollection.userInterfaceIdiom == .pad && view.bounds.width > 600
    guard now != large else { return }
    large = now
    for length in lengths { length.constraint.constant = now ? length.iPad : length.iPhone }
    status.font = .systemFont(ofSize: now ? 19 : 15)
    language.titleLabel?.font = .systemFont(ofSize: now ? 19 : 15, weight: .semibold)
    [mic, language].forEach { $0.layer.cornerRadius = now ? 27 : 21 }
    build()
  }

  override func textDidChange(_ textInput: UITextInput?) {
    super.textDidChange(textInput)
    capitalize()
  }

  // MARK: - Dictation

  private func dictate() {
    UIImpactFeedbackGenerator(style: .medium).impactOccurred()
    guard hasFullAccess else { return look() }
    if hearing.state == .listening || hearing.state == .starting { hearing.finish() } else { hearing.start() }
  }

  /// Held while talking: it ends when the finger lets go. A tap goes on until the next one.
  @objc private func held(_ hold: UILongPressGestureRecognizer) {
    switch hold.state {
    case .began:
      guard hearing.state == .ready || hearing.state == .closed else { return }
      holding = true
      dictate()
    case .ended, .cancelled, .failed:
      guard holding else { return }
      holding = false
      if hearing.state == .listening || hearing.state == .starting { dictate() }
    default: break
    }
  }

  private func look() {
    let ready = Shelf.ready()
    let auto = Shelf.auto, lang = Shelf.lang ?? ""
    language.isHidden = ready.count < 2 || hearing.state != .ready || !hasFullAccess
    language.setTitle(auto ? "Auto" : lang.uppercased(), for: .normal)
    language.accessibilityLabel = auto ? "Hears which of your languages you speak. Tap to choose one" : "Speaking \(Locale.current.localizedString(forIdentifier: lang) ?? lang). Tap for your next language"
    guard hasFullAccess else { return show(.off, "To dictate, turn on Full Access for Speaknib in Settings.") }
    guard !ready.isEmpty else { return show(.off, "Open Speaknib to download your language.") }
    switch hearing.state {
    case .closed: show(.ready, hearing.problem.isEmpty ? "Hold to talk, or tap" : hearing.problem)
    case .opening: show(.finishing, "Getting ready…")
    case .ready: show(.ready, hearing.problem.isEmpty ? "Hold to talk, or tap" : hearing.problem)
    case .starting: show(.listening, "Starting…")
    case .listening: show(.listening, hearing.text.isEmpty ? "Listening…" : hearing.text)
    case .finishing: show(.finishing, "Finishing…")
    }
  }

  private func type(_ said: Hearing.Said) {
    let before = textDocumentProxy.documentContextBeforeInput?.last
    let spaced = !unspaced.contains(String(said.lang.prefix { $0 != "-" }))
    let gap = spaced && before != nil && !before!.isWhitespace ? " " : ""
    textDocumentProxy.insertText(gap + said.text)
    UIAccessibility.post(notification: .announcement, argument: said.text)
    if Shelf.auto { Shelf.spoke(said.lang) }
    remember(said)
  }

  /// Leaves it for the app to count, if the person turned that on. The app shows it the next time it opens.
  private func remember(_ said: Hearing.Said) {
    let settings = Shelf.remembered("settings").flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
    guard settings?["keep"] as? Bool == true, let folder = Shelf.said else { return }
    let now = Date(), at = UInt64(now.timeIntervalSince1970 * 1000)
    let day = Int(floor((now.timeIntervalSince1970 + Double(TimeZone.current.secondsFromGMT(for: now))) / 86400))
    let it: [String: Any] = ["text": said.text, "seconds": said.seconds, "at": at, "day": day]
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    try? JSONSerialization.data(withJSONObject: it).write(to: folder.appendingPathComponent("\(at).json"), options: .atomic)
  }

  private func show(_ phase: Phase, _ text: String) {
    let on = phase == .listening
    status.text = text
    cancel.isHidden = !on
    mic.isEnabled = phase != .finishing
    mic.alpha = phase == .finishing ? 0.5 : 1
    mic.setImage(on ? UIImage(systemName: "checkmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: 18, weight: .semibold)) : logo, for: .normal)
    mic.accessibilityLabel = on ? "Finish and type" : "Start dictating"
    mic.backgroundColor = phase == .off ? shade(0.8, 0.3) : amber
    mic.tintColor = phase == .off ? shade(0.2, 0.9) : nib
  }

  // MARK: - Keys

  private func build() {
    rows.arrangedSubviews.forEach { $0.removeFromSuperview() }
    letters = []
    shift = nil
    let lines: [String] = switch page {
    case .letters: ["qwertyuiop", "asdfghjkl", "zxcvbnm"]
    case .numbers: ["1234567890", "-/:;()$&@\"", ".,?!'"]
    case .symbols: ["[]{}#%^*+=", "_\\|~<>€£¥•", ".,?!'"]
    }
    for (i, line) in lines.enumerated() {
      var keys = line.map { character in key(String(character)) }
      if page == .letters { letters += keys }
      let row = UIStackView()
      row.spacing = 6
      if i == 2 {
        let side: UIButton
        if page == .letters {
          side = special(symbol: "shift", says: "Shift") { [weak self] in self?.setCapital(!(self?.capital ?? false)) }
          shift = side
        } else {
          side = special(page == .numbers ? "#+=" : "123", says: page == .numbers ? "Symbols" : "Numbers") { [weak self] in self?.turn(self?.page == .numbers ? .symbols : .numbers) }
        }
        let delete = special(symbol: "delete.left", says: "Delete") {}
        delete.addTarget(self, action: #selector(startDeleting), for: .touchDown)
        delete.addTarget(self, action: #selector(stopDeleting), for: [.touchUpInside, .touchUpOutside, .touchCancel])
        [side, delete].forEach { $0.widthAnchor.constraint(equalToConstant: large ? 96 : 46).isActive = true }
        let middle = UIStackView(arrangedSubviews: keys)
        middle.spacing = 6
        middle.distribution = .fillEqually
        row.spacing = 12
        keys = []
        [side, middle, delete].forEach(row.addArrangedSubview)
      } else {
        row.distribution = .fillEqually
        keys.forEach(row.addArrangedSubview)
        if line.count == 9 {
          row.isLayoutMarginsRelativeArrangement = true
          row.layoutMargins = UIEdgeInsets(top: 0, left: 18, bottom: 0, right: 18)
        }
      }
      rows.addArrangedSubview(row)
    }

    let bottom = UIStackView()
    bottom.spacing = 6
    let other = special(page == .letters ? "123" : "ABC", says: page == .letters ? "Numbers" : "Letters") { [weak self] in self?.turn(self?.page == .letters ? .numbers : .letters) }
    other.widthAnchor.constraint(equalToConstant: large ? 96 : 52).isActive = true
    bottom.addArrangedSubview(other)
    if needsInputModeSwitchKey {
      let globe = special(symbol: "globe", says: "Next keyboard") {}
      globe.addTarget(self, action: #selector(handleInputModeList(from:with:)), for: .allTouchEvents)
      globe.widthAnchor.constraint(equalToConstant: large ? 80 : 46).isActive = true
      bottom.addArrangedSubview(globe)
    }
    bottom.addArrangedSubview(button("space", says: "Space", color: shade(1, 0.42)) { [weak self] in
      self?.textDocumentProxy.insertText(" ")
      if self?.page != .letters { self?.turn(.letters) }
    })
    let enter = special(symbol: "return", says: "Return") { [weak self] in self?.textDocumentProxy.insertText("\n") }
    enter.widthAnchor.constraint(equalToConstant: large ? 150 : 84).isActive = true
    bottom.addArrangedSubview(enter)
    rows.addArrangedSubview(bottom)
    capitalize()
  }

  private func turn(_ to: Page) {
    page = to
    build()
  }

  private func key(_ text: String) -> UIButton {
    button(text, says: text, color: shade(1, 0.42), size: 23) { [weak self] in
      guard let self else { return }
      self.textDocumentProxy.insertText(self.capital ? text.uppercased() : text)
      if self.capital { self.setCapital(false) }
    }
  }

  private func special(_ text: String? = nil, symbol: String? = nil, says: String, _ tap: @escaping () -> Void) -> UIButton {
    let it = button(text, says: says, color: shade(0.7, 0.27), tap)
    if let symbol { it.setImage(UIImage(systemName: symbol), for: .normal) }
    return it
  }

  private func button(_ text: String?, says: String, color: UIColor, size: CGFloat = 16, _ tap: @escaping () -> Void) -> UIButton {
    let it = UIButton(type: .system)
    it.setTitle(text, for: .normal)
    it.titleLabel?.font = .systemFont(ofSize: large ? size + 3 : size)
    it.tintColor = shade(0.05, 1)
    it.backgroundColor = color
    it.layer.cornerRadius = 6
    it.accessibilityLabel = says
    it.accessibilityTraits = .keyboardKey
    it.addAction(UIAction { _ in tap() }, for: .touchUpInside)
    return it
  }

  private func setCapital(_ on: Bool) {
    capital = on
    for key in letters {
      guard let text = key.title(for: .normal) else { continue }
      UIView.performWithoutAnimation {
        key.setTitle(on ? text.uppercased() : text.lowercased(), for: .normal)
        key.layoutIfNeeded()
      }
    }
    shift?.setImage(UIImage(systemName: on ? "shift.fill" : "shift"), for: .normal)
  }

  /// A capital at the start of a sentence, as the box asks for.
  private func capitalize() {
    guard page == .letters else { return }
    let before = textDocumentProxy.documentContextBeforeInput ?? ""
    let start = before.isEmpty || before.hasSuffix("\n") || before.hasSuffix(". ") || before.hasSuffix("? ") || before.hasSuffix("! ")
    setCapital(start && textDocumentProxy.autocapitalizationType != UITextAutocapitalizationType.none)
  }

  @objc private func startDeleting() {
    textDocumentProxy.deleteBackward()
    deleting?.invalidate()
    deleting = Timer.scheduledTimer(withTimeInterval: 0.45, repeats: false) { [weak self] _ in
      self?.deleting = Timer.scheduledTimer(withTimeInterval: 0.09, repeats: true) { _ in self?.textDocumentProxy.deleteBackward() }
    }
  }

  @objc private func stopDeleting() {
    deleting?.invalidate()
    deleting = nil
  }
}
