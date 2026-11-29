import json, os, subprocess, sys

here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, "audio")
os.makedirs(out, exist_ok=True)
for item in json.load(open(os.path.join(here, "dataset.json"))):
    for variant, rate in (("clean", 175), ("fast", 240)):
        stem = os.path.join(out, f"{item['id']}-{variant}")
        subprocess.run(["say", "-v", "Lekha", "-r", str(rate), "-o", stem + ".aiff", item["say"]], check=True)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", stem + ".aiff", "-af", "adelay=600|600,apad=pad_dur=1.0", "-ar", "16000", "-ac", "1", stem + ".wav"], check=True)
        os.remove(stem + ".aiff")
    clean = os.path.join(out, f"{item['id']}-clean.wav")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", clean, "-f", "lavfi", "-i", "anoisesrc=color=brown:amplitude=0.06:sample_rate=16000:seed=7",
                    "-filter_complex", "[0][1]amix=inputs=2:duration=first:normalize=0", "-ar", "16000", "-ac", "1", os.path.join(out, f"{item['id']}-noisy.wav")], check=True)
print("clips:", len(os.listdir(out)), file=sys.stderr)
