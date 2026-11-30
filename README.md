<img src="apps/web/public/brand/apni-boli-logo.png" width="300" alt="Apni Boli">

# Apni Boli

Demo video: https://youtu.be/vSr_S7MZK-E · Live: https://apniboli.vercel.app · Pitch deck: docs/Apni-Boli-Pitch-Deck.pdf · Benchmark: bench/BENCHMARK.md

Created in [T3 Code](https://t3.codes).

Apni Boli is a voice-first fieldwork prototype for outreach, service visits, and
handoffs. The English workspace includes a spoken daily brief and a schedule
builder. Maternal outreach is one example with Hindi voice intake and a local
demo portal. Use fictional records throughout.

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


## Field workflows

- **Forms** lets a worker build any form: as many questions as needed, in
  Hindi and English, with text, number, phone, yes/no, date, or choice answers
  and optional read-back. Templates cover a ration card survey, a Kisan loan
  intake, and a kirana shop survey. Each question is asked aloud and answered by
  voice or typing, parsed on the device (including amounts such as "दो हज़ार
  पांच सौ"). The filled summary opens in WhatsApp or the SMS app, addressed to
  the captured mobile number; the worker taps send. Forms and entries are stored
  in this browser. Sending without a tap would need the WhatsApp Business API or
  an SMS gateway, which this prototype does not include.
- **Google Forms** can be filled by voice: paste a public form link (or its
  editor link) and Apni Boli reads the questions through `/api/gform`, which only
  fetches `docs.google.com/forms` and `forms.gle` and refuses redirects to
  sign-in. At the end it opens the Google Form with every answer pre-filled; the
  worker checks it and presses Submit. Forms that need sign-in, file upload,
  grids, or multiple sections of conditional logic are not supported.
- **Saved people** remember details such as name, mobile, village, district,
  age and occupation. When a new form starts, choose the person and every
  matching question is filled from their saved details; only the rest is asked.
  Details stay in this browser.
- **Submit and queue**: a finished Google Form can be submitted from Apni Boli
  (`/api/gsubmit` posts it to Google and only reports success when Google
  confirms). With no signal it waits on the phone and sends itself when the
  connection returns.
- **Spoken corrections**: saying a field and a new value, such as "गलत, गांव का
  नाम सीतापुर है", changes that earlier answer. Common Hindi words match English
  options ("किसान" picks Farmer), and merged replies like "हाजी" count as yes.
- **ID card scan**: a photo of an ID card fills a saved person's name, age and
  gender, read in the browser with tesseract.js (needs signal the first time to
  download the reader). The ID number is not saved.
- **Daily report**: today's counts from this phone, sent to a supervisor on
  WhatsApp or SMS.
- **Offline voice**: a service worker keeps the voice detector and speech model
  files after first use, so answering by voice works with no network.
- **Hands-free voice**: each question is read aloud, the microphone opens on its
  own, and the answer is shown as "You said: ..." before it is saved. Answers
  that matter (phone numbers, amounts, dates) are read back for a spoken yes.
- **Daily brief** transcribes a short Hindi question and reads due visits by area.
  Complete an outstanding visit or retry it tomorrow.
- **Handoffs** captures a short dictated note and tracks assignment,
  acknowledgement, arrival, and closure on this device. It does not send
  notifications or share status between devices.
- **Schedules** offers general check-in, service onboarding, and illustrative
  newborn outreach templates. Review and edit the dates before saving to Visits.

## Accounts and sync

Workers can create an account with their name, block, email and password (no
confirmation email), on the live site and in Docker builds. Signed in, their
saved people, own forms, saved entries and Google Form submissions sync to
Supabase and follow them to any phone; deleting on one phone deletes on the
others. Signing out syncs once more, then clears that worker's data from the
phone, so a shared phone does not leak one worker's records to the next.
Without an account, everything stays on the phone as before.

Data is one table, `worker_data` (`supabase/migrations/`), with row-level
security: a signed-in worker can read and write only their own rows, and
signed-out requests are refused. The web build reads `VITE_SUPABASE_URL` and the
**publishable** key from `apps/web/.env.production`; both are public by design.
To use your own project, replace them, run the migration, turn off email
confirmations, and set the site URL to your app's address.
