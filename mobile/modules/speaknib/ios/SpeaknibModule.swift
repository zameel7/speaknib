import AVFoundation
import ExpoModulesCore

public class SpeaknibModule: Module {
  public func definition() -> ModuleDefinition {
    Name("Speaknib")

    Events("onProgress", "onLevel", "onSession")

    OnCreate {
      DispatchQueue.main.async {
        Listener.shared.onChange = { [weak self] in self?.sendEvent("onSession") }
      }
    }

    Function("state") { () -> [String: Any?] in
      let keyboards = UserDefaults.standard.stringArray(forKey: "AppleKeyboards") ?? []
      return [
        "button": keyboards.contains { $0.hasPrefix("\(Bundle.main.bundleIdentifier ?? "").") },
        "microphone": AVAudioSession.sharedInstance().recordPermission == .granted,
        "auto": Store.auto,
        "model": Store.model,
        "lang": Store.lang,
        "downloaded": Store.downloaded(),
        "languages": Store.languages.map { $0.split(separator: "|").map(String.init) }.filter { $0.count == 2 }.map { ["model": $0[0], "lang": $0[1]] },
        "welcomed": Store.welcomed,
        "session": Listener.shared.until.map { $0.timeIntervalSince1970 * 1000 },
      ]
    }

    AsyncFunction("download") { (file: String, url: URL, size: Int, sha256: String) in
      try await Store.download(file, from: url, size: size, sha256: sha256) { [weak self] done in
        self?.sendEvent("onProgress", ["file": file, "done": done])
      }
      await MainActor.run { Listener.shared.languagesChanged() }
    }

    Function("choose") { (model: String, lang: String) in
      Store.choose(model, lang)
      DispatchQueue.main.async { Listener.shared.languagesChanged() }
    }

    Function("detect") {
      Store.detect()
      DispatchQueue.main.async { Listener.shared.languagesChanged() }
    }

    Function("read") { (name: String) in Memory.read(name) }

    Function("write") { (name: String, json: String) in try Memory.write(name, json) }

    Function("copy") { (text: String) in UIPasteboard.general.string = text }

    Function("forget") { (at: Double) in try Memory.forget(at) }

    AsyncFunction("readContacts") { () async throws -> Int? in try await Memory.readContacts() }

    Function("setLanguages") { (all: [[String: String]]) in
      Store.languages = all.compactMap { it in it["model"].flatMap { model in it["lang"].map { "\(model)|\($0)" } } }
      DispatchQueue.main.async { Listener.shared.languagesChanged() }
    }

    Function("setWelcomed") { (done: Bool) in Store.welcomed = done }

    AsyncFunction("requestMicrophone") { (promise: Promise) in
      AVAudioSession.sharedInstance().requestRecordPermission { promise.resolve($0) }
    }

    AsyncFunction("startSession") { try Listener.shared.start() }.runOnQueue(.main)

    AsyncFunction("endSession") { Listener.shared.stop() }.runOnQueue(.main)

    // the welcome shows the voice as a line; it uses the session that the next steps need anyway
    AsyncFunction("listen") {
      Listener.shared.onLevel = { [weak self] in self?.sendEvent("onLevel", ["level": $0]) }
      try Listener.shared.start()
    }.runOnQueue(.main)

    AsyncFunction("stopListening") { Listener.shared.onLevel = nil }.runOnQueue(.main)

    AsyncFunction("openAppInfo") { self.openSettings() }.runOnQueue(.main)

    AsyncFunction("openButtonSettings") { self.openSettings() }.runOnQueue(.main)
  }

  private func openSettings() {
    if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
  }
}
