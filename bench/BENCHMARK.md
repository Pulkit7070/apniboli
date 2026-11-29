# Apni Boli benchmark

Question: when a field worker answers a form by speaking Hindi, how much of what
they say ends up as a value the form can accept, without fixing it by hand?

## Method

- 40 answers a worker gives on a scheme form: mobile numbers, ages, amounts in
  hazaar and lakh, land in bigha, haan/nahi, crop and occupation choices, names
  and places, and a date.
- Each answer is spoken three ways (clean, fast, and with added background
  noise), 120 clips in all. Audio comes from the macOS Hindi voice (Lekha), so it
  is synthetic speech, not field recordings.
- Every clip is transcribed by the same on-device Hindi recognizer Apni Boli
  ships (Vosk, small Hindi model), in the browser, as the app runs it. For
  mobile-number questions the app tells the recognizer to expect digit words,
  and the benchmark does the same. The last
  12 clips run with the network switched off.
- Each transcript is scored two ways against the value the form needs:
  - **Dictation style**: the words are typed into the field as heard. This is
    what a dictation tool produces (Wispr Flow, Gboard voice typing, macOS
    dictation). Generous rules: digits anywhere in the text count for number and
    phone fields, and an exact option label counts for choice fields.
  - **Apni Boli**: the transcript goes through `parseAnswer`, which turns it into
    a typed value for that question (number, mobile, yes/no, option, date, text).
- Both sides use the same transcript, so the difference comes only from what
  happens after recognition.

## Results (120 clips)

| | Form-ready | Wrong value saved without warning |
|---|---|---|
| Dictation style | 20% (24) | 96 need fixing by hand |
| Apni Boli | 93.3% (112) | 0 |

Apni Boli's 8 misses were all recognizer errors (a dropped digit, or साठ heard
as सात). None were saved silently: 5 were rejected and asked again (not 10
digits), and 3 were numbers that Apni Boli reads back for a spoken yes before
saving. When a mobile number comes back short, the app asks for it in two
halves of five digits, which this one-shot benchmark does not count.

The first run scored 90%. Two of its misses were the recognizer merging "हाँ जी"
into "हाजी" and "हाँ" into "हाथ"; Apni Boli now accepts those merges when said
alone as an answer. Because that fix came from misses this benchmark found, the
yes/no score is no longer an independent measure.

By answer type, form-ready:

| Type | Clips | Dictation style | Apni Boli |
|---|---|---|---|
| Numbers, amounts, land | 45 | 0% | 93.3% |
| Mobile number | 18 | 0% | 72.2% (rest rejected, never saved wrong) |
| Yes / No | 18 | 0% | 100% |
| Choice | 18 | 33.3% | 100% |
| Name and place | 18 | 100% | 100% |
| Date | 3 | 0% | 100% |

By audio: clean 20% vs 95%, fast 20% vs 87.5%, noisy 20% vs 97.5%.
Offline (network off): 12 of 12 transcribed, 100% form-ready with Apni Boli.
Median on-device transcription time: 0.40 s per answer.

## Effort for the 9-question Google Form

| | Taps | Typed characters | Spoken |
|---|---|---|---|
| Typing by hand | 10 | 37 | 0 |
| Dictation tool | 16 | 13 (numbers retyped) | names and places |
| Apni Boli | 7 | 0 | 9 answers + 3 confirmations |

Second form for the same person (Kisan loan intake, 11 questions): typing and
dictation ask all 11 again; Apni Boli asked 8, filling name, mobile and village
from saved details.

## What other tools do, from their own pages

Wispr Flow ([India page](https://wisprflow.ai/india), [pricing](https://wisprflow.ai/pricing)),
checked on 30 Nov 2026:

- "No. Flow requires an internet connection to transcribe your speech."
- Supports Hindi and Hinglish; Pro is ₹400 per user per month, and the free plan
  has a weekly word limit.
- No mention of filling forms, picking multiple-choice options, saving a
  person's details, or reading questions aloud.

## Limits of this benchmark

- Speech is synthetic (one voice), not recorded from field workers.
- Wispr Flow and Gboard were not run. Their recognizers are likely stronger than
  the small offline model used here; the dictation-style column measures what
  verbatim text does to a form, not their recognition accuracy. A better
  recognizer would raise both columns.
- The effort table counts taps and characters; it does not time real users.

## Reproduce

```
npm install --no-save playwright@1.65.1 && npx playwright install chromium
python3 bench/make-audio.py
npm run dev -w @apniboli/web
node bench/transcribe.mjs http://localhost:5173 bench bench/transcripts.json
npx tsx bench/score.ts
npx tsx bench/effort.ts
```
