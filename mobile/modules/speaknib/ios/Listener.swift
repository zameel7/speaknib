import AVFoundation
import SpeaknibEngine

/// Holds the microphone while a listening session is on, and turns speech into text when the keyboard asks.
///
/// iOS lets an app start the microphone only while it is open, so a session starts there and goes on in the
/// background. Until a dictation begins, the sound is thrown away as it comes.
final class Listener {
  static let shared = Listener()

  /// How long a session lasts without a dictation.
  static let idle: TimeInterval = 10 * 60

  var onChange: (() -> Void)?
  var onLevel: ((Float) -> Void)?
  private(set) var until: Date?

  private let engine = AVAudioEngine()
  /// Recognition, and everything below it, happens here.
  private let work = DispatchQueue(label: "dictation", qos: .userInitiated)
  private var dictation: UnsafeMutableRawPointer?
  private var waiting: [Float] = []

  // on the main thread
  private var state = Shared()
  private var observers: [AnyObject] = []
  private var end: Timer?

  private init() {
    state.number = Shared.read().number
    observers = [Signal.toggle.observe { [weak self] in self?.toggle() }, Signal.cancel.observe { [weak self] in self?.cancel() }, Signal.language.observe { [weak self] in self?.nextLanguage() }]
    NotificationCenter.default.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] note in
      // a phone call, for example: the microphone is gone, and only the person can start it again
      if (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) == AVAudioSession.InterruptionType.began.rawValue { self?.stop() }
    }
    NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in
      // headphones came or went
      guard let self, self.until != nil else { return }
      do { try self.listen() } catch { self.stop() }
    }
    // what an earlier run of the app left behind is not true any more
    state.write()
  }

  func start() throws {
    guard AVAudioSession.sharedInstance().recordPermission == .granted else { throw Problem("Allow the microphone first.") }
    try listen()
    extend()
    if state.phase == .off { update { $0.phase = .ready } }
    languagesChanged()
  }

  func stop() {
    if state.phase == .listening { cancel() }
    end?.invalidate()
    until = nil
    engine.inputNode.removeTap(onBus: 0)
    engine.stop()
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    update { $0.phase = .off }
    onChange?()
  }

  private func listen() throws {
    let audio = AVAudioSession.sharedInstance()
    try audio.setCategory(.playAndRecord, mode: .default, options: [.mixWithOthers, .defaultToSpeaker, .allowBluetoothHFP])
    try audio.setActive(true)
    let input = engine.inputNode
    input.removeTap(onBus: 0)
    let from = input.outputFormat(forBus: 0)
    guard from.sampleRate > 0, let to = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 16_000, channels: 1, interleaved: false), let converter = AVAudioConverter(from: from, to: to) else {
      throw Problem("The microphone could not be opened.")
    }
    input.installTap(onBus: 0, bufferSize: 2048, format: from) { [weak self] buffer, _ in
      guard let out = AVAudioPCMBuffer(pcmFormat: to, frameCapacity: AVAudioFrameCount(Double(buffer.frameLength) * 16_000 / from.sampleRate) + 32) else { return }
      var given = false
      converter.convert(to: out, error: nil) { _, status in
        status.pointee = given ? .noDataNow : .haveData
        given = true
        return buffer
      }
      guard let samples = out.floatChannelData?[0], out.frameLength > 0 else { return }
      self?.hear(Array(UnsafeBufferPointer(start: samples, count: Int(out.frameLength))))
    }
    engine.prepare()
    try engine.start()
  }

  private func hear(_ pcm: [Float]) {
    let level = pcm.reduce(0) { max($0, abs($1)) }
    DispatchQueue.main.async { self.onLevel?(level) }
    work.async {
      guard let dictation = self.dictation else { return }
      self.waiting += pcm
      // a tenth of a second at a time is often enough
      guard self.waiting.count >= 1600 else { return }
      let text = Memory.take(speaknib_push(dictation, self.waiting, self.waiting.count))
      self.waiting = []
      DispatchQueue.main.async { if self.state.phase == .listening, self.state.text != text { self.update { $0.text = text } } }
    }
  }

  /// Tells the keyboard which language is on ("auto": whichever is spoken), and has its model ready for the next dictation.
  func languagesChanged() {
    let speaking = Store.auto ? "auto" : Store.ready().count > 1 ? Store.lang ?? "" : ""
    if speaking != state.speaking { update { $0.speaking = speaking } }
    if until != nil, let path = Store.among().first?["path"] { work.async { _ = speaknib_warm(Memory.engine, path) } }
  }

  private func nextLanguage() {
    guard state.phase == .ready else { return }
    Store.next()
    languagesChanged()
    onChange?()
  }

  private func toggle() {
    switch state.phase {
    case .ready: begin()
    case .listening: finish()
    case .off, .finishing: state.write()
    }
  }

  private func begin() {
    let among = Store.among()
    guard !among.isEmpty, let json = try? JSONEncoder().encode(among) else {
      update { $0.problem = "Choose a language in Speaknib first." }
      return
    }
    extend()
    update {
      $0.phase = .listening
      $0.text = ""
      $0.problem = ""
    }
    work.async {
      self.dictation = speaknib_start(Memory.engine, String(decoding: json, as: UTF8.self))
      if self.dictation == nil {
        DispatchQueue.main.async {
          self.update {
            $0.phase = .ready
            $0.problem = "This language could not be opened. Download it again in Speaknib."
          }
        }
      }
    }
  }

  private func finish() {
    update { $0.phase = .finishing }
    // people tap on their last syllable
    work.asyncAfter(deadline: .now() + 0.25) {
      guard let dictation = self.dictation else { return }
      if !self.waiting.isEmpty { _ = Memory.take(speaknib_push(dictation, self.waiting, self.waiting.count)) }
      let now = Date()
      let day = Int(((now.timeIntervalSince1970 + Double(TimeZone.current.secondsFromGMT(for: now))) / 86_400).rounded(.down))
      let end = "{\"at\":\(Int(now.timeIntervalSince1970 * 1000)),\"day\":\(day)}"
      let said = (try? JSONDecoder().decode([String: String].self, from: Data(Memory.take(speaknib_finish(dictation, end)).utf8))) ?? [:]
      let (text, lang) = (said["text"] ?? "", said["lang"] ?? "")
      self.drop()
      DispatchQueue.main.async {
        guard self.state.phase == .finishing else { return }
        self.extend()
        if !text.isEmpty, Store.auto { Store.spoke(lang) }
        self.update {
          $0.phase = .ready
          $0.text = ""
          $0.lang = lang
          if text.isEmpty {
            $0.problem = "No speech heard."
          } else {
            $0.number += 1
            $0.result = text
            $0.finished = Date()
          }
        }
        // the words stay in the shared folder only as long as the keyboard needs to fetch them
        DispatchQueue.main.asyncAfter(deadline: .now() + 20) { [number = self.state.number] in
          if self.state.number == number, !self.state.result.isEmpty { self.update { $0.result = "" } }
        }
      }
    }
  }

  private func cancel() {
    work.async { self.drop() }
    if state.phase == .listening || state.phase == .finishing {
      update {
        $0.phase = .ready
        $0.text = ""
      }
    }
  }

  private func drop() {
    if let dictation { speaknib_free(dictation) }
    dictation = nil
    waiting = []
  }

  private func extend() {
    until = Date().addingTimeInterval(Listener.idle)
    end?.invalidate()
    end = Timer.scheduledTimer(withTimeInterval: Listener.idle, repeats: false) { [weak self] _ in self?.stop() }
    onChange?()
  }

  private func update(_ change: (inout Shared) -> Void) {
    change(&state)
    state.write()
  }
}
