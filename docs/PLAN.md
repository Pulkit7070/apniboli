# ApniBoli build plan

ApniBoli is a voice agent for ASHA workers. It fills a maternal registration form from conversations in mixed Hindi dialects (Bhojpuri, Awadhi, Maithili), confirms each value out loud, accepts voice corrections, and finishes offline.

## Stack

- `packages/core`: shared contracts, the form schema, the form engine, and the offline rule extractor. Pure TypeScript.
- `apps/server`: Hono on Node. Proxies speech-to-text, text-to-speech, and LLM extraction. Stubs the government portal.
- `apps/web`: React and Vite in the browser. Mic capture, Silero VAD, barge-in, IndexedDB store, sync queue, and the UI.

## Turn loop

1. The browser VAD detects a spoken segment and hands 16 kHz mono audio to a `Transcriber`.
2. Online, the transcriber posts WAV to `POST /api/stt`. Offline, Vosk runs in the browser.
3. The transcript goes to an `Extractor`. Online that is `POST /api/extract` (LLM). Offline it is `ruleExtractor` from core.
4. `engine.apply(state, result)` returns the next `FormState` and the utterances to speak.
5. Every new state is written to the `LocalStore` before anything is spoken.
6. When the form is complete, `engine.toRecord` goes to the sync queue, which retries until `POST /api/records` accepts it.

## Contracts

`packages/core/src/contracts.ts` and `packages/core/src/schema.ts` are frozen. Every module codes against them. A thread that needs a contract change adapts locally and lists the change in its final report. It does not edit those files.

## Ownership

Each thread edits only its own paths. Anything else, including every `package.json` and `package-lock.json`, is read only. All dependencies are already installed.

| Thread | Owns |
| --- | --- |
| 1. Form engine | `packages/core/src/engine/**` |
| 2. Extraction | `packages/core/src/lexicon/**`, `apps/server/src/extract/**` |
| 3. Speech server | `apps/server/src/speech/**` |
| 4. Browser audio | `apps/web/src/audio/**`, `apps/web/public/**`, `apps/web/scripts/**` |
| 5. Offline and sync | `apps/web/src/store/**`, `apps/server/src/records/**` |
| 6. Agent loop and UI | `apps/web/src/agent/**`, `apps/web/src/ui/**` |

## Secrets

The server loads env files from `$APNIBOLI_ENV_FILE`, then `~/.config/apniboli/.env`, then the repo root `.env`. Keep keys in `~/.config/apniboli/.env` so every worktree sees them. See `.env.example` for names.

## Commands

- `npm install`
- `npm run typecheck`
- `npm test`
- `npm run dev` starts the server on 8787 and the web app on 5173, with `/api` proxied.

## Seams between threads

- `POST /api/stt` takes a 16 kHz mono 16-bit PCM WAV body and returns `SttResult`.
- `POST /api/tts` takes `TtsRequest` JSON and returns audio. It returns 204 when no TTS provider is configured, and the browser then speaks with `speechSynthesis` in `hi-IN`.
- `POST /api/extract` takes `ExtractRequest` and returns `ExtractionResult`. `awaiting` is `"confirm"` while the engine holds a `pendingConfirm`.
- `PUT /api/records/:id` takes `RegistrationRecord` and returns `SyncResponse`. The same id and revision always returns the same `portalRef`.
- `apps/web/src/audio` exports `createVoiceIO`, `createOfflineTranscriber`, and `encodeWav`. The agent loop uses `encodeWav` for the online transcriber.
- The server keeps portal data in `apps/server/.data/`, which is gitignored.
