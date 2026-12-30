import Contacts
import Foundation
import SpeaknibEngine

/// The Rust engine (mobile/engine), and what the app remembers with it: own words, names, styles, and if the person
/// wants, what was said. It stays in a folder that no backup takes.
enum Memory {
  static let engine: UnsafeMutableRawPointer = speaknib_open(((try? Store.folder(Shelf.words)) ?? URL.temporaryDirectory).path)

  /// Counts what the keyboard typed since the last time, and keeps it if the person wants that.
  static func takeIn() {
    guard let folder = Shelf.said else { return }
    for file in ((try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []).sorted(by: { $0.path < $1.path }) {
      if let data = try? Data(contentsOf: file) { _ = speaknib_note(engine, String(decoding: data, as: UTF8.self)) }
      try? FileManager.default.removeItem(at: file)
    }
  }

  /// "words", "names", "settings", "said" and "stats", as JSON.
  static func read(_ name: String) -> String {
    takeIn()
    return take(speaknib_read(engine, name))
  }

  static func write(_ name: String, _ json: String) throws {
    guard speaknib_write(engine, name, json) else { throw Problem("That could not be saved.") }
  }

  static func forget(_ at: Double) throws {
    guard speaknib_forget(engine, UInt64(max(0, at))) else { throw Problem("That could not be deleted.") }
  }

  /// Reads names only: no numbers, addresses or anything else. Gives how many, or nil when the person said no.
  static func readContacts() async throws -> Int? {
    let store = CNContactStore()
    // a no comes as an error
    guard (try? await store.requestAccess(for: .contacts)) == true else { return nil }
    let request = CNContactFetchRequest(keysToFetch: [CNContactGivenNameKey, CNContactMiddleNameKey, CNContactFamilyNameKey].map { $0 as CNKeyDescriptor })
    var all = Set<String>()
    try store.enumerateContacts(with: request) { person, _ in
      let name = [person.givenName, person.middleName, person.familyName].filter { !$0.isEmpty }.joined(separator: " ")
      if name.contains(where: \.isLetter), !name.contains("@") { all.insert(name) }
    }
    try write("names", String(decoding: JSONEncoder().encode(all.sorted()), as: UTF8.self))
    return all.count
  }

  static func take(_ text: UnsafeMutablePointer<CChar>?) -> String {
    guard let text else { return "" }
    defer { speaknib_free_text(text) }
    return String(cString: text)
  }
}
