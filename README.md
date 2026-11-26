<img src="assets/icon.svg" width="64" height="64" alt="">

# Wispr Xcaler

Created in [T3 Code](https://t3.codes).

## Run the hackathon prototype

Run `docker compose up --build` and open http://localhost:8080 in Chromium.
The build bundles the included Hindi speech model and installs the browser audio
assets. No API keys are needed. Allow microphone access and use fictional
registration details. Hindi prompt playback uses the browser's installed
Hindi voice. The question remains visible if speech playback is unavailable.

The app saves drafts in browser storage and sends completed records to a
local demo portal. The portal reference is for this prototype. Practice mode
uses sample adapters and separate storage.

## Demo the workspace

Open **Voice intake** from the English workspace. Prompts are spoken in Hindi,
and the captured transcript stays in the language spoken. Try the practice mode
or complete a sample registration and open **Registration history** to inspect
and export it. The patient directory and insights use fictional demo data.
Visit changes, follow-ups and patient notes are stored in this browser.
