/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: "keyboard",
  name: "SpeaknibKeyboard",
  displayName: "Speaknib",
  bundleIdentifier: ".keyboard",
  deploymentTarget: "16.4",
  frameworks: ["UIKit", "WebKit"],
  entitlements: { "com.apple.security.application-groups": ["group.com.speaknib.www"] },
};
