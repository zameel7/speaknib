import Compression
import CryptoKit
import Foundation

struct Problem: LocalizedError {
  let errorDescription: String?
  init(_ text: String) { errorDescription = text }
}

/// Downloads languages to where the keyboard finds them.
enum Store {
  static var welcomed: Bool {
    get { UserDefaults.standard.bool(forKey: "welcomed") }
    set { UserDefaults.standard.set(newValue, forKey: "welcomed") }
  }

  /// Until 1.0.0 the app kept everything to itself.
  static func moveIn() {
    let files = FileManager.default, old = URL.applicationSupportDirectory
    for (from, to) in [("models", Shelf.models), ("words", Shelf.words)] {
      let from = old.appendingPathComponent(from)
      if let to, files.fileExists(atPath: from.path), !files.fileExists(atPath: to.path) { try? files.moveItem(at: from, to: to) }
    }
    guard Shelf.choices != .standard, Shelf.choices.object(forKey: "languages") == nil else { return }
    for key in ["model", "lang", "languages", "auto"] {
      if let it = UserDefaults.standard.object(forKey: key) { Shelf.choices.set(it, forKey: key) }
    }
  }

  /// A folder of the shelf, made if it is missing, that no backup takes.
  static func folder(_ at: URL?) throws -> URL {
    guard var at else { throw Problem("Speaknib's folder could not be opened.") }
    try FileManager.default.createDirectory(at: at, withIntermediateDirectories: true)
    var keep = URLResourceValues()
    keep.isExcludedFromBackup = true
    try at.setResourceValues(keep)
    return at
  }

  static func file(_ name: String) throws -> URL {
    guard name.range(of: "^[a-z-]+\\.tzf$", options: .regularExpression) != nil else { throw Problem("Unknown model: \(name)") }
    return try folder(Shelf.models).appendingPathComponent(name)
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
