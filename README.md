<img src="apps/web/public/brand/apni-boli-logo.png" width="300" alt="Apni Boli">

# Apni Boli

Created in [T3 Code](https://t3.codes).

Apni Boli is a hackathon prototype for maternal health outreach. A health worker
registers a patient by voice: prompts are spoken in Hindi, answers are
transcribed in the browser, and completed records go to a local demo portal.
The workspace UI is in English. All patient data in the app is fictional.

## Run it with Docker

You need Docker with Compose v2. No API keys are needed.

```sh
docker compose up --build -d
```

Open http://localhost:8091 in Chromium and allow microphone access.

The Compose project is named `apniboli-keyless`, so it runs next to other
Apni Boli stacks without sharing their containers, volumes or port. To use a
different port, set `APNIBOLI_PORT`:

```sh
APNIBOLI_PORT=9000 docker compose up --build -d
```

Check that it is up:

```sh
docker compose ps
curl http://localhost:8091/api/health
```

`docker compose ps` shows the container as `healthy` once the server answers.

Stop it with `docker compose down`. Add `-v` to also delete the saved portal
records.

### What keyless means

The container runs with every provider key set to an empty value:
`ANTHROPIC_API_KEY`, `SARVAM_API_KEY`, `DEEPGRAM_API_KEY`, `GROQ_API_KEY` and
`WHISPER_SERVER_URL`. Your host environment and any `.env` file are not passed
in, and `.env` files are excluded from the image build. The app then uses only
local components:

| Part | Keyless behavior |
| --- | --- |
| Speech recognition | Bundled Vosk Hindi model, runs in the browser |
| Voice activity detection | Silero VAD, runs in the browser |
| Hindi prompts | The browser's installed Hindi voice. The question stays on screen if no voice is available |
| Record submission | Local demo portal inside the container |

### Data and settings

Portal records are stored in the `portal-data` volume at `/data` in the
container, so they survive restarts. Drafts, visit changes, follow-ups and
patient notes are stored in the browser.

Two optional settings simulate a slow or unreliable portal:

| Variable | Default | Effect |
| --- | --- | --- |
| `PORTAL_LATENCY_MS` | `150` | Delay before each portal response |
| `PORTAL_FAILURE_RATE` | `0` | Share of submissions that fail with 503, from `0` to `1` |

For example, `PORTAL_FAILURE_RATE=0.3 docker compose up -d` lets you demo the
retry queue.

The image runs as the non-root `node` user and has a built-in health check on
`/api/health`.

## Demo the workspace

1. Open **Voice intake** from the English workspace.
2. Try practice mode first. It uses sample adapters and separate storage.
3. Complete a sample registration with fictional details. Prompts are spoken in
   Hindi, and the transcript stays in the language spoken.
4. Open **Registration history** to inspect and export the record.

5. Open **Patients**, select a sample patient, and choose **Dictate next action**
   under **After the visit**. Speak one short action in Hindi, review or edit
   the transcript, and choose a due date. Typing is available if the mic is
   unavailable. The browser loads the speech model on the first transcription.
6. Open **Follow-ups** to find and resolve the action. Return to the patient
   profile to see the outcome. Actions and their status stay in this browser.

The patient directory and insights use fictional demo data. See
[`.env.example`](.env.example) for optional development settings.

## Develop without Docker

Use Node 24.

```sh
npm ci
npm run voice:assets
npm run dev
```

`npm run typecheck` and `npm test` run the checks.

## Public Vercel demo

The hosted demo uses browser transcription and prompts. The demo endpoint
returns a reference without retaining the submitted answers. 
