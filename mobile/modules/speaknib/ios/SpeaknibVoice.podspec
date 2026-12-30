Pod::Spec.new do |s|
  s.name = 'SpeaknibVoice' # not Speaknib: that is the Swift module of the app itself
  s.version = '0.1.0'
  s.summary = 'Offline dictation'
  s.license = 'Apache-2.0'
  s.author = 'zameel7'
  s.homepage = 'https://speaknib.com'
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.source = { git: 'https://github.com/zameel7/speaknib.git' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
  # built by scripts/engine-ios.sh
  s.vendored_frameworks = 'SpeaknibEngine.xcframework'
  s.frameworks = 'AVFoundation'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
