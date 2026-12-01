export const DEFAULT_REMOTE_API = "https://saysymbol-production.up.railway.app";

/**
 * Resolves the API base URL.
 * In a standard browser session served from our backend, relative "" works.
 * Inside a Capacitor native shell (capacitor://localhost or http://localhost without our Node server),
 * route /api/* calls to the deployed Railway backend.
 */
export function resolveApiBase(loc = globalThis.location, cap = globalThis.Capacitor) {
  if (cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform()) {
    return DEFAULT_REMOTE_API;
  }
  if (loc && loc.protocol === "capacitor:") {
    return DEFAULT_REMOTE_API;
  }
  return "";
}

/**
 * Speaks text using Web Speech API if available, or falls back to Capacitor TextToSpeech plugin.
 */
export async function speakText(text, opts = {}, deps = {}) {
  const clean = String(text || "").trim();
  if (!clean) return;

  const synth = deps.speechSynthesis ?? globalThis.speechSynthesis;
  const Utterance = deps.SpeechSynthesisUtterance ?? globalThis.SpeechSynthesisUtterance;
  if (synth && typeof synth.speak === "function" && Utterance) {
    synth.cancel();
    const u = new Utterance(clean);
    if (opts.voice) u.voice = opts.voice;
    if (opts.rate) u.rate = opts.rate;
    if (opts.pitch) u.pitch = opts.pitch;
    synth.speak(u);
    return "web-speech";
  }

  const nativeTts =
    deps.nativeTts ?? globalThis.Capacitor?.Plugins?.TextToSpeech;
  if (nativeTts && typeof nativeTts.speak === "function") {
    await nativeTts.speak({
      text: clean,
      rate: opts.rate || 1.0,
      pitch: opts.pitch || 1.0,
      lang: opts.lang || "en-US",
    });
    return "capacitor-tts";
  }

  return "unavailable";
}
