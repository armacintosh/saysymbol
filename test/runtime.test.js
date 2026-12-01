import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_REMOTE_API, resolveApiBase, speakText } from "../public/runtime.js";

test("resolveApiBase returns empty string in standard web browser", () => {
  assert.equal(resolveApiBase({ protocol: "https:" }, undefined), "");
  assert.equal(resolveApiBase({ protocol: "http:" }, { isNativePlatform: () => false }), "");
});

test("resolveApiBase returns Railway URL in Capacitor native shell", () => {
  assert.equal(
    resolveApiBase({ protocol: "http:" }, { isNativePlatform: () => true }),
    DEFAULT_REMOTE_API
  );
  assert.equal(resolveApiBase({ protocol: "capacitor:" }, undefined), DEFAULT_REMOTE_API);
});

test("speakText uses Web Speech API when available", async () => {
  const spoken = [];
  class FakeUtterance {
    constructor(text) { this.text = text; }
  }
  const fakeSynth = {
    cancelCalled: false,
    cancel() { this.cancelCalled = true; },
    speak(u) { spoken.push(u); },
  };
  const engine = await speakText("hello water", { rate: 1.1 }, {
    speechSynthesis: fakeSynth,
    SpeechSynthesisUtterance: FakeUtterance,
  });
  assert.equal(engine, "web-speech");
  assert.equal(fakeSynth.cancelCalled, true);
  assert.equal(spoken[0].text, "hello water");
  assert.equal(spoken[0].rate, 1.1);
});

test("speakText falls back to Capacitor TextToSpeech when Web Speech is unavailable", async () => {
  const calls = [];
  const engine = await speakText("I want water", { rate: 0.9 }, {
    speechSynthesis: null,
    nativeTts: {
      async speak(opts) { calls.push(opts); },
    },
  });
  assert.equal(engine, "capacitor-tts");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].text, "I want water");
  assert.equal(calls[0].rate, 0.9);
});
