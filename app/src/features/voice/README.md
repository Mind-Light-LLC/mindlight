# Voice feature

Reusable voice primitives shared across surfaces (Phil composer, form fields, map search). Part of the voice integration program — see [docs/engineering/VOICE_INTEGRATION_PLAN.md](../../../docs/engineering/VOICE_INTEGRATION_PLAN.md).

## Exports (import via `@features/voice` only — no deep imports)

- `useVoiceDictation(appendTranscript, options)` — hold-to-talk dictation on the browser Web Speech API. Emits the recognized transcript to `appendTranscript`; the host decides where it lands. Returns `{ isListening, speechSupported, toggleListening, start, stopListening }`.
- `VoiceMicButton` — accessible mic toggle (real `<button>`, aria-pressed listening state, no motion by default).
- `isVoiceDictationEnabled()` — reads the `VITE_VOICE_DICTATION` flag at call time. Off by default; when off, dictation affordances do not render and host surfaces behave exactly as before.

## Status

- Phase 1 (this feature): dictation primitive, built and unit-tested. Web Speech transport; an OpenAI transcription relay can back the same surface later without changing the hook contract (plan sec 3.1).
- Phase 2+ (map voice agent, OpenAI Realtime): design only, see [VOICE_PHASE2_PLUS_DESIGN.md](../../../docs/engineering/VOICE_PHASE2_PLUS_DESIGN.md). The realtime session hook (`useOpenAiRealtimeSession`) will live here when built.

## Notes

- `usePhilVoiceInput` (`@features/phil`) wraps `useVoiceDictation`, preserving Phil's entitlement-teaser API. New surfaces should use `useVoiceDictation` directly.
- Web Speech support is uneven (Safari partial, Firefox off); always gate UI on `speechSupported`. Voice is additive, never the only path.
