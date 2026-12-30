import Foundation

/// How the app and its keyboard talk. iOS gives keyboards no microphone, so the app listens and the keyboard types.
///
/// The app writes what it is doing into the shared folder. The keyboard only reads there, which iOS allows without
/// Full Access, and asks for things with signals that carry no data.
struct Shared: Codable {
  enum Phase: String, Codable { case off, ready, listening, finishing }

  var phase = Phase.off
  /// While listening: the words so far.
  var text = ""
  /// Counts the finished dictations, so that each is typed once.
  var number = 0
  var result = ""
  var finished = Date.distantPast
  var lang = ""
  /// The language in use, or "auto", for people who speak several. Empty for those who speak one.
  var speaking = ""
  /// Why the last dictation gave nothing.
  var problem = ""

  static let group = "group.com.speaknib.www"
  private static let file = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?.appendingPathComponent("state.json")

  static func read() -> Shared {
    guard let file, let data = try? Data(contentsOf: file) else { return Shared() }
    return (try? JSONDecoder().decode(Shared.self, from: data)) ?? Shared()
  }

  func write() {
    guard let file = Shared.file, let data = try? JSONEncoder().encode(self) else { return }
    // readable while the phone is locked too: a dictation may end then
    try? data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    Signal.changed.send()
  }
}

enum Signal: String {
  /// From the app: read the shared state again.
  case changed
  /// From the keyboard.
  case toggle, cancel, language

  private var name: String { "com.speaknib.www.\(rawValue)" }

  func send() {
    CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(), CFNotificationName(name as CFString), nil, nil, true)
  }

  /// Calls back on the main thread, for as long as the returned object lives.
  func observe(_ then: @escaping () -> Void) -> AnyObject { Observer(name, then) }

  private final class Observer {
    private let then: () -> Void

    init(_ name: String, _ then: @escaping () -> Void) {
      self.then = then
      CFNotificationCenterAddObserver(
        CFNotificationCenterGetDarwinNotifyCenter(), Unmanaged.passUnretained(self).toOpaque(),
        { _, me, _, _, _ in
          guard let me else { return }
          let observer = Unmanaged<Observer>.fromOpaque(me).takeUnretainedValue()
          DispatchQueue.main.async { observer.then() }
        }, name as CFString, nil, .deliverImmediately)
    }

    deinit {
      CFNotificationCenterRemoveEveryObserver(CFNotificationCenterGetDarwinNotifyCenter(), Unmanaged.passUnretained(self).toOpaque())
    }
  }
}
