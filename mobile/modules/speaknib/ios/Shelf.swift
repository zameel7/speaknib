import Foundation

/// What the app and its keyboard share: the folder with the languages, the person's choices, and the words to remember.
/// The app sets it all up, and the keyboard dictates by itself with it. Without Full Access iOS lets it only read here.
enum Shelf {
  static let group = "group.com.speaknib.www"
  static let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)
  static let choices = UserDefaults(suiteName: group) ?? .standard

  static var models: URL? { root?.appendingPathComponent("models") }
  /// The engine's folder: words.json, names.json, settings.json and so on.
  static var words: URL? { root?.appendingPathComponent("words") }
  /// Dictations that the keyboard made and the app has not counted yet.
  static var said: URL? { root?.appendingPathComponent("said") }

  /// The language to listen for, or when detecting, the one spoken last.
  static var model: String? { choices.string(forKey: "model") }
  static var lang: String? { choices.string(forKey: "lang") }

  static func downloaded() -> [String] {
    guard let models else { return [] }
    return ((try? FileManager.default.contentsOfDirectory(atPath: models.path)) ?? []).filter { $0.hasSuffix(".tzf") }
  }

  /// Every language the person speaks, as "model|language", downloaded or not.
  static var languages: [String] {
    get { choices.stringArray(forKey: "languages") ?? model.flatMap { model in lang.map { ["\(model)|\($0)"] } } ?? [] }
    set { choices.set(newValue, forKey: "languages") }
  }

  /// The languages that the keyboard can switch between.
  static func ready() -> [String] {
    let files = downloaded()
    return languages.filter { it in files.contains { it.hasPrefix("\($0)|") } }
  }

  /// Listen for whichever of the person's languages is spoken.
  static var auto: Bool { choices.object(forKey: "auto") as? Bool ?? true && ready().count > 1 }

  static func detect() { choices.set(true, forKey: "auto") }

  /// Detecting found this one.
  static func spoke(_ lang: String) {
    guard let it = ready().map({ $0.split(separator: "|").map(String.init) }).first(where: { $0.last == lang }) else { return }
    choices.set(it[0], forKey: "model")
    choices.set(lang, forKey: "lang")
  }

  /// What to listen for, for the engine: file and language, the one spoken last first.
  static func among() -> [(file: String, lang: String)] {
    let now = "\(model ?? "")|\(lang ?? "")"
    let all = ready()
    let listen = auto ? all.filter { $0 == now } + all.filter { $0 != now } : all.filter { $0 == now }
    return listen.map { $0.split(separator: "|").map(String.init) }.filter { $0.count == 2 }.map { ($0[0], $0[1]) }
  }

  static func next() {
    let all = ready()
    guard !all.isEmpty else { return }
    // after the last one comes detecting
    let at = auto ? 0 : (all.firstIndex(of: "\(model ?? "")|\(lang ?? "")") ?? -1) + 1
    if at == all.count { return detect() }
    let to = all[at].split(separator: "|").map(String.init)
    choose(to[0], to[1])
  }

  static func choose(_ model: String, _ lang: String) {
    if !languages.contains("\(model)|\(lang)") { languages.append("\(model)|\(lang)") }
    choices.set(model, forKey: "model")
    choices.set(lang, forKey: "lang")
    choices.set(false, forKey: "auto")
  }

  /// One of the engine's files as JSON, or nil.
  static func remembered(_ name: String) -> Data? { words.flatMap { try? Data(contentsOf: $0.appendingPathComponent("\(name).json")) } }
}
