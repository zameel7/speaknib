import AVFoundation
import ExpoModulesCore

public class SpeaknibModule: Module {
  public func definition() -> ModuleDefinition {
    Name("Speaknib")

    Events("onProgress", "onLevel")

    OnCreate { Store.moveIn() }

    Function("state") { () -> [String: Any?] in
      let keyboards = UserDefaults.standard.stringArray(forKey: "AppleKeyboards") ?? []
      return [
        "button": keyboards.contains { $0.hasPrefix("\(Bundle.main.bundleIdentifier ?? "").") },
        "microphone": AVAudioSession.sharedInstance().recordPermission == .granted,
        "auto": Shelf.auto,
        "model": Shelf.model,
        "lang": Shelf.lang,
        "downloaded": Shelf.downloaded(),
        "languages": Shelf.languages.map { $0.split(separator: "|").map(String.init) }.filter { $0.count == 2 }.map { ["model": $0[0], "lang": $0[1]] },
        "welcomed": Store.welcomed,
      ]
    }

    AsyncFunction("download") { (file: String, url: URL, size: Int, sha256: String) in
      try await Store.download(file, from: url, size: size, sha256: sha256) { [weak self] done in
        self?.sendEvent("onProgress", ["file": file, "done": done])
      }
    }

    Function("choose") { (model: String, lang: String) in
      Shelf.choose(model, lang)
    }

    Function("detect") {
      Shelf.detect()
    }

    Function("read") { (name: String) in Memory.read(name) }

    Function("write") { (name: String, json: String) in try Memory.write(name, json) }

    Function("copy") { (text: String) in UIPasteboard.general.string = text }

    Function("forget") { (at: Double) in try Memory.forget(at) }

    AsyncFunction("readContacts") { () async throws -> Int? in try await Memory.readContacts() }

    Function("setLanguages") { (all: [[String: String]]) in
      Shelf.languages = all.compactMap { it in it["model"].flatMap { model in it["lang"].map { "\(model)|\($0)" } } }
    }

    Function("setWelcomed") { (done: Bool) in Store.welcomed = done }

    AsyncFunction("requestMicrophone") { (promise: Promise) in
      AVAudioSession.sharedInstance().requestRecordPermission { promise.resolve($0) }
    }

    // the welcome shows the voice as a line
    AsyncFunction("listen") {
      try Meter.shared.start { [weak self] in self?.sendEvent("onLevel", ["level": $0]) }
    }.runOnQueue(.main)

    AsyncFunction("stopListening") { Meter.shared.stop() }.runOnQueue(.main)

    AsyncFunction("openAppInfo") { self.openSettings() }.runOnQueue(.main)

    AsyncFunction("openButtonSettings") { self.openSettings() }.runOnQueue(.main)
  }

  private func openSettings() {
    if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
  }
}
