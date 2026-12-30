import Compression
import CryptoKit
import Foundation

struct Problem: LocalizedError {
  let errorDescription: String?
  init(_ text: String) { errorDescription = text }
}

/// The downloaded languages and the chosen one.
enum Store {
  private static let defaults = UserDefaults.standard

  /// The language to listen for, or when detecting, the one spoken last.
  static var model: String? { defaults.string(forKey: "model") }
  static var lang: String? { defaults.string(forKey: "lang") }
  static var welcomed: Bool {
    get { defaults.bool(forKey: "welcomed") }
    set { defaults.set(newValue, forKey: "welcomed") }
  }

  private static func folder() throws -> URL {
    var url = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true).appendingPathComponent("models")
    try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    var keep = URLResourceValues()
    // can be downloaded again
    keep.isExcludedFromBackup = true
    try url.setResourceValues(keep)
    return url
  }

  static func file(_ name: String) throws -> URL {
    guard name.range(of: "^[a-z-]+\\.tzf$", options: .regularExpression) != nil else { throw Problem("Unknown model: \(name)") }
    return try folder().appendingPathComponent(name)
  }

  static func downloaded() -> [String] {
    ((try? FileManager.default.contentsOfDirectory(atPath: folder().path)) ?? []).filter { $0.hasSuffix(".tzf") }
  }

  /// Every language the person speaks, as "model|language", downloaded or not.
  static var languages: [String] {
    get { defaults.stringArray(forKey: "languages") ?? model.flatMap { model in lang.map { ["\(model)|\($0)"] } } ?? [] }
    set { defaults.set(newValue, forKey: "languages") }
  }

  /// The languages that the keyboard can switch between.
  static func ready() -> [String] {
    let files = downloaded()
    return languages.filter { it in files.contains { it.hasPrefix("\($0)|") } }
  }

  /// Listen for whichever of the person's languages is spoken.
  static var auto: Bool { defaults.object(forKey: "auto") as? Bool ?? true && ready().count > 1 }

  static func detect() { defaults.set(true, forKey: "auto") }

  /// Detecting found this one.
  static func spoke(_ lang: String) {
    guard let it = ready().map({ $0.split(separator: "|").map(String.init) }).first(where: { $0.last == lang }) else { return }
    defaults.set(it[0], forKey: "model")
    defaults.set(lang, forKey: "lang")
  }

  /// What to listen for, for the engine: the one spoken last first.
  static func among() -> [[String: String]] {
    let now = "\(model ?? "")|\(lang ?? "")"
    let all = ready()
    let listen = auto ? all.filter { $0 == now } + all.filter { $0 != now } : all.filter { $0 == now }
    return listen.compactMap { it in
      let parts = it.split(separator: "|").map(String.init)
      return (try? file(parts[0]).path).map { ["path": $0, "lang": parts[1]] }
    }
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
    defaults.set(model, forKey: "model")
    defaults.set(lang, forKey: "lang")
    defaults.set(false, forKey: "auto")
  }

  static func download(_ name: String, from url: URL, size: Int, sha256: String, progress: @escaping (Double) -> Void) async throws {
    let target = try file(name)
    let watcher = Watcher(size: size, progress: progress)
    let (gz, response) = try await URLSession.shared.download(from: url, delegate: watcher)
    defer { try? FileManager.default.removeItem(at: gz) }
    guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw Problem("Download failed. Try again.") }
    let data = try Data(contentsOf: gz, options: .mappedIfSafe)
    let hash = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    guard hash == sha256 else { throw Problem("The download is damaged. Try again.") }
    try gunzip(data).write(to: target, options: .atomic)
  }

  /// The hash was checked, so this is a gzip file of ours: the header may only have a file name.
  private static func gunzip(_ data: Data) throws -> Data {
    guard data.count > 18, data[0] == 0x1f, data[1] == 0x8b, data[3] & ~0x08 == 0 else { throw Problem("The download is damaged. Try again.") }
    var at = 10
    if data[3] & 0x08 != 0 { at = (data[at...].firstIndex(of: 0) ?? at) + 1 }
    var body = data[at..<(data.count - 8)]
    var out = Data()
    let filter = try InputFilter<Data>(.decompress, using: .zlib) { n in
      let part = body.prefix(n)
      body = body.dropFirst(n)
      return part
    }
    while let part = try filter.readData(ofLength: 1 << 20), !part.isEmpty { out.append(part) }
    return out
  }

  private final class Watcher: NSObject, URLSessionTaskDelegate {
    private let size: Int
    private let progress: (Double) -> Void
    private var watching: NSKeyValueObservation?

    init(size: Int, progress: @escaping (Double) -> Void) {
      self.size = size
      self.progress = progress
    }

    func urlSession(_ session: URLSession, didCreateTask task: URLSessionTask) {
      var shown = 0.0
      watching = task.observe(\.countOfBytesReceived) { [size, progress] task, _ in
        let part = min(1, Double(task.countOfBytesReceived) / Double(size))
        if part - shown >= 0.01 {
          shown = part
          progress(part)
        }
      }
    }
  }
}
