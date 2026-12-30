import AVFoundation

/// How loud it is, for the wave in the welcome. Nothing is recorded or recognized.
final class Meter {
  static let shared = Meter()
  private var engine: AVAudioEngine?

  func start(_ onLevel: @escaping (Float) -> Void) throws {
    stop()
    let session = AVAudioSession.sharedInstance()
    guard session.recordPermission == .granted else { return }
    try session.setCategory(.record, mode: .measurement)
    try session.setActive(true)
    let engine = AVAudioEngine()
    let format = engine.inputNode.outputFormat(forBus: 0)
    guard format.sampleRate > 0, format.channelCount > 0 else { throw Problem("No microphone was found.") }
    engine.inputNode.installTap(onBus: 0, bufferSize: 2048, format: format) { buffer, _ in
      guard let samples = buffer.floatChannelData?[0] else { return }
      let loud = UnsafeBufferPointer(start: samples, count: Int(buffer.frameLength)).reduce(0) { max($0, abs($1)) }
      DispatchQueue.main.async { onLevel(loud) }
    }
    self.engine = engine
    try engine.start()
  }

  /// The keyboard needs the microphone next.
  func stop() {
    guard let engine else { return }
    self.engine = nil
    engine.inputNode.removeTap(onBus: 0)
    engine.stop()
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }
}
