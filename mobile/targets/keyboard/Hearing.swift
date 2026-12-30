import Foundation
import WebKit

/// Listens and recognizes inside the keyboard, with a web page that nobody sees (assets/page.html): iOS gives a keyboard
/// itself no microphone, and too little memory for a language. The page needs Full Access, and the microphone that
/// the app asked for. The way to the microphone is the one of https://github.com/stephancill/ios-keyboard-dictation (MIT).
final class Hearing: NSObject {
  enum State { case closed, opening, ready, starting, listening, finishing }

  struct Said {
    let text: String
    let lang: String
    let seconds: Double
  }

  private(set) var state = State.closed { didSet { if state != oldValue { onChange?() } } }
  /// The words so far.
  private(set) var text = ""
  /// Why the last dictation gave nothing.
  private(set) var problem = ""
  var onChange: (() -> Void)?
  var onSaid: ((Said) -> Void)?

  /// It has to be in the window: WebKit gives pages outside it no microphone.
  let page: WKWebView
  private let files: Files
  private var beat: Timer?

  /// `own` finds the page's files, `models` the folder with the languages.
  init(own: @escaping (String) -> URL?, models: @escaping () -> URL?) {
    files = Files(own: own, models: models)
    let setup = WKWebViewConfiguration()
    setup.websiteDataStore = .nonPersistent()
    setup.mediaTypesRequiringUserActionForPlayback = []
    setup.setURLSchemeHandler(files, forURLScheme: "speaknib")
    page = WKWebView(frame: CGRect(x: 0, y: 0, width: 1, height: 1), configuration: setup)
    super.init()
    setup.userContentController.add(Ear(self), name: "hearing")
    page.uiDelegate = self
    page.navigationDelegate = self
  }

  /// `remembered`: own words, names and settings, as JSON.
  var remembered: () -> String = { "{}" }
  /// What to listen for: [{"path","lang"}] as JSON, the one spoken last first, and the files.
  var languages: () -> (json: String, files: [String]) = { ("[]", []) }

  func open() {
    guard state == .closed, let url = URL(string: "speaknib://files/page.html") else { return }
    state = .opening
    page.load(URLRequest(url: url))
  }

  /// Gets the models of the chosen languages in.
  func prepare() {
    guard state != .closed, state != .opening else { return }
    run("models(\(json(languages().files)))")
  }

  func start() {
    if state == .closed { open() }
    guard state == .ready else { return }
    let (among, all) = languages()
    guard !all.isEmpty else { return fail("Choose a language in Speaknib first.") }
    problem = ""
    text = ""
    state = .starting
    prepare()
    run("start(\(among))")
    beat = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.run("alive()") }
  }

  /// Ends it, and gives the words to `onSaid`.
  func finish() {
    guard state == .listening else { return cancel() }
    state = .finishing
    // people let go on their last syllable
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [weak self] in
      guard let self, self.state == .finishing else { return }
      self.quiet()
      self.run("finish()")
    }
  }

  func cancel() {
    guard [.starting, .listening, .finishing].contains(state) else { return }
    quiet()
    run("cancel()")
    text = ""
    state = .ready
  }

  private func quiet() {
    beat?.invalidate()
    beat = nil
  }

  private func fail(_ why: String) {
    quiet()
    text = ""
    problem = why
    state = state == .closed || state == .opening ? .closed : .ready
    onChange?()
  }

  private func run(_ js: String) {
    page.evaluateJavaScript(js + "; 0") { [weak self] _, error in if let error { self?.fail("Speaknib stopped: \(error.localizedDescription)") } }
  }

  private func json(_ it: some Encodable) -> String {
    (try? JSONEncoder().encode(it)).map { String(decoding: $0, as: UTF8.self) } ?? "null"
  }

  fileprivate func hear(_ message: [String: Any]) {
    if message["page"] != nil {
      state = .ready
      run("open(\(remembered())).catch((e) => tell({ broken: String(e) }))")
      prepare()
    } else if message["started"] != nil {
      if state == .starting { state = .listening }
    } else if let now = message["text"] as? String {
      guard state == .listening || state == .starting else { return }
      text = now
      onChange?()
    } else if let it = message["said"] as? [String: Any] {
      guard state == .finishing else { return }
      let words = it["text"] as? String ?? ""
      text = ""
      problem = words.isEmpty ? "No speech heard." : ""
      state = .ready
      if !words.isEmpty { onSaid?(Said(text: words, lang: it["lang"] as? String ?? "", seconds: it["seconds"] as? Double ?? 0)) }
    } else if let why = message["problem"] as? String {
      run("stop()")
      fail(why)
    } else if let why = message["lost"] as? String {
      fail(why.hasPrefix("NotAllowed") ? "Open Speaknib and allow the microphone." : "The microphone stopped (\(why)). Try again.")
      run("cancel()")
    } else if let why = message["broken"] as? String {
      fail("Speaknib stopped: \(why)")
    }
  }
}

extension Hearing: WKUIDelegate, WKNavigationDelegate {
  /// The person already allowed the app the microphone; this is the page's own question.
  func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
    decisionHandler(type == .microphone ? .grant : .deny)
  }

  /// iOS ends the page when memory is short.
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    let busy = state != .ready
    quiet()
    text = ""
    problem = busy ? "This device ran short of memory. Try again." : ""
    state = .closed
    open()
  }
}

/// Without this the page would keep the keyboard alive.
private final class Ear: NSObject, WKScriptMessageHandler {
  private weak var to: Hearing?
  init(_ to: Hearing) { self.to = to }
  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    if let it = message.body as? [String: Any] { to?.hear(it) }
  }
}

/// Gives the page its own files and the languages, and nothing else.
private final class Files: NSObject, WKURLSchemeHandler {
  private let own: (String) -> URL?
  private let models: () -> URL?
  private var going = Set<ObjectIdentifier>()

  init(own: @escaping (String) -> URL?, models: @escaping () -> URL?) {
    self.own = own
    self.models = models
  }

  func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
    let name = task.request.url?.lastPathComponent ?? ""
    let at = name.hasSuffix(".tzf") ? models()?.appendingPathComponent(name) : ["page.html", "worker.js", "engine.wasm"].contains(name) ? own(name) : nil
    guard let url = task.request.url, let at, let file = try? FileHandle(forReadingFrom: at) else {
      return task.didFailWithError(URLError(.fileDoesNotExist))
    }
    going.insert(ObjectIdentifier(task))
    task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: ["Content-Type": name.hasSuffix(".html") ? "text/html" : "application/octet-stream"])!)
    send(file, to: task)
  }

  /// In pieces, as a whole language would not fit in the keyboard.
  private func send(_ file: FileHandle, to task: WKURLSchemeTask) {
    guard going.contains(ObjectIdentifier(task)) else { return }
    let more = autoreleasepool { () -> Bool in
      guard let part = try? file.read(upToCount: 1 << 19), !part.isEmpty else { return false }
      task.didReceive(part)
      return true
    }
    guard more else {
      going.remove(ObjectIdentifier(task))
      return task.didFinish()
    }
    DispatchQueue.main.async { self.send(file, to: task) }
  }

  func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) { going.remove(ObjectIdentifier(task)) }
}
