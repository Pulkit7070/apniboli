import { useEffect, useRef, useState } from "react";
import { createOfflineTranscriber, createVoiceIO } from "../audio";

type Capture = "idle" | "starting" | "listening" | "transcribing";
type Recording = { voice: ReturnType<typeof createVoiceIO>; timer?: ReturnType<typeof setTimeout> };

export function useHindiDictation(onTranscript: (text: string) => void) {
  const [capture, setCapture] = useState<Capture>("idle");
  const [error, setError] = useState("");
  const active = useRef<Recording | null>(null);
  const transcriber = useRef<ReturnType<typeof createOfflineTranscriber> | null>(null);
  function stopCapture() {
    const recording = active.current;
    active.current = null;
    if (!recording) return;
    clearTimeout(recording.timer);
    void recording.voice.stop().catch(() => {});
  }

  useEffect(() => stopCapture, []);

  async function record(hints?: { readonly words?: readonly string[] }) {
    if (active.current) return;
    const recording: Recording = { voice: createVoiceIO() };
    active.current = recording;
    setCapture("starting");
    setError("");
    try {
      await recording.voice.start({
        onSpeechStart() {},
        onUtterance: async (audio, rate) => {
          if (active.current !== recording || !recording.timer) return;
          clearTimeout(recording.timer);
          delete recording.timer;
          setCapture("transcribing");
          try {
            await recording.voice.stop();
            if (active.current !== recording) return;
            transcriber.current ??= createOfflineTranscriber();
            const { text } = await transcriber.current.transcribe(audio, rate, hints);
            if (active.current !== recording) return;
            const transcript = text.trim();
            active.current = null;
            setCapture("idle");
            if (transcript) {
              onTranscript(transcript);
            } else setError("No speech was recognized. Try again or type your answer.");
          } catch {
            if (active.current === recording) setError("Could not transcribe the note. Try again or type your answer.");
          } finally {
            if (active.current === recording) {
              active.current = null;
              setCapture("idle");
            }
          }
        },
      });
      if (active.current !== recording) return;
      setCapture("listening");
      recording.timer = setTimeout(() => {
        stopCapture();
        setCapture("idle");
        setError("No speech was captured. Try again or type your answer.");
      }, 20000);
    } catch {
      if (active.current === recording) {
        stopCapture();
        setCapture("idle");
        setError("Microphone unavailable. You can type your answer.");
      }
    }
  }

  function cancel() {
    stopCapture();
    setCapture("idle");
  }

  const status = { idle: "", starting: "Opening microphone…", listening: "Listening. Pause when finished.", transcribing: "Transcribing on this device…" };
  return { capture, status: status[capture], error, setError, record, cancel };
}
