import { useEffect, useRef, useState } from 'react';

type Microphone =
  | { kind: 'idle' | 'requesting' }
  | { kind: 'active'; level: number }
  | { kind: 'error'; message: string };

export function Settings() {
  const [microphone, setMicrophone] = useState<Microphone>({ kind: 'idle' });
  const [online, setOnline] = useState(() => navigator.onLine);
  const [voice, setVoice] = useState<SpeechSynthesisVoice>();
  const [playback, setPlayback] = useState<'idle' | 'playing' | 'error'>('idle');
  const stopMicrophone = useRef<(() => void) | null>(null);
  const sample = useRef<SpeechSynthesisUtterance | null>(null);
  const speech = window.speechSynthesis;

  useEffect(() => {
    const updateConnection = () => setOnline(navigator.onLine);
    const updateVoice = () => {
      setVoice(speech?.getVoices().find(
        (candidate) => candidate.localService && /^hi(?:[-_]|$)/i.test(candidate.lang),
      ));
    };

    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);
    speech?.addEventListener('voiceschanged', updateVoice);
    updateConnection();
    updateVoice();

    return () => {
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
      speech?.removeEventListener('voiceschanged', updateVoice);
      stopMicrophone.current?.();
      if (sample.current) {
        sample.current = null;
        speech?.cancel();
      }
    };
  }, [speech]);

  async function startMicrophone() {
    if (stopMicrophone.current) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) {
      setMicrophone({ kind: 'error', message: 'Microphone testing requires a supported browser and a secure connection.' });
      return;
    }

    let stream: MediaStream | undefined;
    let context: AudioContext | undefined;
    let frame = 0;

    function stop() {
      stopMicrophone.current = null;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
      if (context && context.state !== 'closed') {
        void context.close().catch(() => undefined);
      }
    }

    stopMicrophone.current = stop;
    setMicrophone({ kind: 'requesting' });

    try {
      const input = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (stopMicrophone.current !== stop) {
        input.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = input;
      context = new AudioContext();
      const analyser = context.createAnalyser();
      context.createMediaStreamSource(stream).connect(analyser);
      await context.resume();
      if (stopMicrophone.current !== stop) return;

      const samples = new Float32Array(analyser.fftSize);
      function measure() {
        analyser.getFloatTimeDomainData(samples);
        const power = samples.reduce((sum, value) => sum + value * value, 0);
        const level = Math.min(100, Math.round(Math.sqrt(power / samples.length) * 100));
        setMicrophone({ kind: 'active', level });
        frame = requestAnimationFrame(measure);
      }
      measure();
    } catch (error) {
      if (stopMicrophone.current !== stop) return;
      stop();
      const message = error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'Microphone permission was denied. Allow access in your browser settings and try again.'
        : 'Could not start the microphone. Check that it is connected and available.';
      setMicrophone({ kind: 'error', message });
    }
  }

  function playSample() {
    if (!voice || !speech || sample.current) return;
    const utterance = new SpeechSynthesisUtterance('नमस्ते। आप अपनी बोली में बोल सकते हैं।');
    utterance.voice = voice;
    utterance.lang = voice.lang;
    sample.current = utterance;
    utterance.onend = () => {
      if (sample.current !== utterance) return;
      sample.current = null;
      setPlayback('idle');
    };
    utterance.onerror = () => {
      if (sample.current !== utterance) return;
      sample.current = null;
      setPlayback('error');
    };
    setPlayback('playing');
    speech.speak(utterance);
  }

  const micInUse = microphone.kind === 'requesting' || microphone.kind === 'active';
  const micStatus = {
    idle: 'Ready to test',
    requesting: 'Waiting for permission',
    active: 'Permission granted',
    error: 'Test unavailable',
  }[microphone.kind];

  return (
    <div className="grid gap-4">
      <h1>Settings</h1>
      <section className="ws-card">
        <h2>Microphone</h2>
        <p>Speak at your normal volume and watch the input level.</p>
        <span className="ws-chip" role="status">{micStatus}</span>
        {microphone.kind === 'error' && <p role="alert">{microphone.message}</p>}
        {microphone.kind === 'active' && (
          <div>
            <label htmlFor="settings-mic-level">Microphone level</label>
            <meter id="settings-mic-level" min={0} max={100} value={microphone.level} />
          </div>
        )}
        <button className="ws-button" type="button" onClick={() => {
          if (micInUse) {
            stopMicrophone.current?.();
            setMicrophone({ kind: 'idle' });
          } else {
            void startMicrophone();
          }
        }}>
          {micInUse ? 'Stop test' : 'Test microphone'}
        </button>
      </section>
      <section className="ws-card">
        <h2>Hindi voice</h2>
        <span className="ws-chip" role="status">
          {voice?.name ?? (speech ? 'No installed Hindi voice detected' : 'Speech playback unavailable')}
        </span>
        <button className="ws-button" type="button" disabled={!voice || playback === 'playing'} onClick={playSample}>
          {playback === 'playing' ? 'Playing sample' : 'Play Hindi sample'}
        </button>
        {playback === 'error' && <p role="alert">Could not play the Hindi sample.</p>}
      </section>
      <section className="ws-card">
        <h2>Connection</h2>
        <span className="ws-chip" role="status">{online ? 'Online' : 'Offline'}</span>
      </section>
    </div>
  );
}
