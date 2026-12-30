// Counts visits and downloads with PostHog. No cookies, nothing kept in the browser, no recordings, and none for
// people whose browser asks not to be tracked.
const project = document.currentScript.dataset.key;
if (location.hostname === "speaknib.com" && !navigator.globalPrivacyControl && navigator.doNotTrack !== "1") {
  const s = document.createElement("script");
  s.src = "https://us-assets.i.posthog.com/static/array.js";
  s.onload = () => {
    window.posthog.init(project, {
      api_host: "https://us.i.posthog.com",
      cookieless_mode: "always",
      person_profiles: "never",
      autocapture: false,
      disable_session_recording: true,
      disable_surveys: true,
      advanced_disable_flags: true,
      capture_pageview: true,
      capture_pageleave: true,
    });
    document.addEventListener("click", (e) => {
      const a = e.target.closest?.("a, [data-copy]");
      if (!a) return;
      const file = a.href?.match(/releases\/download\/.*?([^/]+)$/)?.[1];
      if (file) window.posthog.capture("download", { file }, { transport: "sendBeacon" });
      else if (a.dataset.copy) window.posthog.capture("copy_brew");
    });
  };
  document.head.append(s);
}
