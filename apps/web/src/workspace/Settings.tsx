import { useCallback, useEffect, useRef, useState } from 'react';

type Microphone =
  | { kind: 'idle' | 'requesting' }
  | { kind: 'active'; level: number; device: string; sampleRate: number; silent: boolean }
  | { kind: 'error'; message: string };

type Permission = PermissionState | 'unknown';

type Playback =
  | { kind: 'idle' | 'playing' }
  | { kind: 'error'; message: string };

type Copy = 'idle' | 'copied' | 'failed';

const SILENCE_LEVEL = 2;
const SILENCE_MS = 4000;
const VOICE_WAIT_MS = 3000;

function isHindi(voice: SpeechSynthesisVoice) {
  return /^hi(?:[-_]|$)/i.test(voice.lang);
}

function describeMicrophoneError(error: unknown) {
  const name = error instanceof DOMException || error instanceof Error ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'Microphone permission was denied. Allow access in your browser settings and try again.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No microphone was found. Connect a microphone and try again.';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'The microphone is busy or blocked. Close other apps using it and try again.';
    case 'OverconstrainedError':
      return 'The selected microphone is no longer available. Choose another input and try again.';
    case 'SecurityError':
      return 'Microphone access is blocked on this page. Open the app over HTTPS or localhost.';
    case 'AbortError':
      return 'The microphone stopped before the test could start. Try again.';
    default:
      return 'Could not start the microphone. Check that it is connected and available.';
  }
}

function describeSpeechError(code: string) {
  switch (code) {
    case 'canceled':
    case 'interrupted':
      return 'The Hindi sample was interrupted.';
    case 'audio-busy':
    case 'audio-hardware':
      return 'The speaker is busy or unavailable. Check your audio output and try again.';
    case 'synthesis-unavailable':
    case 'voice-unavailable':
    case 'language-unavailable':
      return 'The Hindi voice is not available right now. Reinstall it in system settings and try again.';
    case 'not-allowed':
      return 'The browser blocked speech playback. Interact with the page and try again.';
    default:
      return 'Could not play the Hindi sample.';
  }
}

export function Settings() {
  const [microphone, setMicrophone] = useState<Microphone>({ kind: 'idle' });
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([]);
  const [inputId, setInputId] = useState('');
  const [permission, setPermission] = useState<Permission>('unknown');
  const [online, setOnline] = useState(() => navigator.onLine);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voicesLoaded, setVoicesLoaded] = useState(false);
  const [playback, setPlayback] = useState<Playback>({ kind: 'idle' });
  const [copy, setCopy] = useState<Copy>('idle');
  const stopMicrophone = useRef<(() => void) | null>(null);
  const sample = useRef<SpeechSynthesisUtterance | null>(null);
  const speech = typeof window.speechSynthesis === 'undefined' ? undefined : window.speechSynthesis;
  const secure = window.isSecureContext;
  const canEnumerate = typeof navigator.mediaDevices?.enumerateDevices === 'function';
  const canCapture = typeof navigator.mediaDevices?.getUserMedia === 'function';

  const refreshInputs = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const found = devices.filter((device) => device.kind === 'audioinput');
      setInputs(found);
      setInputId((current) => (current && !found.some((device) => device.deviceId === current) ? '' : current));
    } catch {
      setInputs([]);
    }
  }, []);

  useEffect(() => {
    const updateConnection = () => setOnline(navigator.onLine);
    const updateVoices = () => {
      const list = speech?.getVoices() ?? [];
      setVoices(list);
      if (list.length > 0) setVoicesLoaded(true);
    };
    const voiceWait = window.setTimeout(() => setVoicesLoaded(true), VOICE_WAIT_MS);
    const devices = navigator.mediaDevices;
    const onDeviceChange = () => void refreshInputs();

    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);
    speech?.addEventListener('voiceschanged', updateVoices);
    devices?.addEventListener?.('devicechange', onDeviceChange);
    updateConnection();
    updateVoices();
    void refreshInputs();

    let status: PermissionStatus | undefined;
    let disposed = false;
    const onPermissionChange = () => {
      if (!status) return;
      setPermission(status.state);
      void refreshInputs();
    };
    navigator.permissions
      ?.query({ name: 'microphone' as PermissionName })
      .then((result) => {
        if (disposed) return;
        status = result;
        setPermission(result.state);
        result.addEventListener('change', onPermissionChange);
      })
      .catch(() => setPermission('unknown'));

    return () => {
      disposed = true;
      window.clearTimeout(voiceWait);
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
      speech?.removeEventListener('voiceschanged', updateVoices);
      devices?.removeEventListener?.('devicechange', onDeviceChange);
      status?.removeEventListener('change', onPermissionChange);
      stopMicrophone.current?.();
      if (sample.current) {
        sample.current = null;
        speech?.cancel();
      }
    };
  }, [speech, refreshInputs]);

  async function startMicrophone() {
    if (stopMicrophone.current) return;
    if (!secure) {
      setMicrophone({ kind: 'error', message: 'Microphone testing needs a secure connection. Open the app over HTTPS or localhost.' });
      return;
    }
    if (!canCapture || typeof window.AudioContext === 'undefined') {
      setMicrophone({ kind: 'error', message: 'This browser does not support microphone testing. Try a recent version of Chrome, Edge, Firefox or Safari.' });
      return;
    }

    let stream: MediaStream | undefined;
    let context: AudioContext | undefined;
    let frame = 0;

    function stop() {
      stopMicrophone.current = null;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });
      if (context && context.state !== 'closed') {
        void context.close().catch(() => undefined);
      }
    }

    function fail(message: string) {
      if (stopMicrophone.current !== stop) return;
      stop();
      setMicrophone({ kind: 'error', message });
    }

    stopMicrophone.current = stop;
    setMicrophone({ kind: 'requesting' });

    try {
      const input = await navigator.mediaDevices.getUserMedia({
        audio: inputId ? { deviceId: { exact: inputId } } : true,
      });
      if (stopMicrophone.current !== stop) {
        input.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = input;
      const firstTrack = input.getAudioTracks()[0];
      if (!firstTrack) {
        fail('The browser returned no audio from the microphone. Try another input.');
        return;
      }
      const track = firstTrack;
      track.onended = () => fail('The microphone was disconnected during the test. Reconnect it and try again.');
      void refreshInputs();

      context = new AudioContext();
      const analyser = context.createAnalyser();
      context.createMediaStreamSource(input).connect(analyser);
      await context.resume();
      if (stopMicrophone.current !== stop) return;
      if (context.state !== 'running') {
        fail('Audio processing could not start. Click the page and try the test again.');
        return;
      }

      const device = track.label || 'Default microphone';
      const sampleRate = context.sampleRate;
      const samples = new Float32Array(analyser.fftSize);
      let heardAt = performance.now();
      function measure(now: number) {
        analyser.getFloatTimeDomainData(samples);
        const power = samples.reduce((sum, value) => sum + value * value, 0);
        const level = Math.min(100, Math.round(Math.sqrt(power / samples.length) * 100));
        if (level > SILENCE_LEVEL) heardAt = now;
        const silent = !track.enabled || track.muted || now - heardAt > SILENCE_MS;
        setMicrophone({ kind: 'active', level, device, sampleRate, silent });
        frame = requestAnimationFrame(measure);
      }
      measure(performance.now());
    } catch (error) {
      fail(describeMicrophoneError(error));
    }
  }

  function endMicrophone() {
    stopMicrophone.current?.();
    setMicrophone({ kind: 'idle' });
  }

  const offlineVoice = voices.find((candidate) => candidate.localService && isHindi(candidate));
  const onlineVoice = voices.find((candidate) => !candidate.localService && isHindi(candidate));
  const voice = offlineVoice ?? (online ? onlineVoice : undefined);

  function playSample() {
    if (!voice || !speech || sample.current) return;
    const utterance = new SpeechSynthesisUtterance('नमस्ते। आप अपनी बोली में बोल सकते हैं।');
    utterance.voice = voice;
    utterance.lang = voice.lang;
    sample.current = utterance;
    utterance.onend = () => {
      if (sample.current !== utterance) return;
      sample.current = null;
      setPlayback({ kind: 'idle' });
    };
    utterance.onerror = (event) => {
      if (sample.current !== utterance) return;
      sample.current = null;
      setPlayback({ kind: 'error', message: describeSpeechError(event.error) });
    };
    setPlayback({ kind: 'playing' });
    try {
      speech.cancel();
      speech.speak(utterance);
    } catch {
      sample.current = null;
      setPlayback({ kind: 'error', message: describeSpeechError('') });
    }
  }

  function stopSample() {
    sample.current = null;
    speech?.cancel();
    setPlayback({ kind: 'idle' });
  }

  const micInUse = microphone.kind === 'requesting' || microphone.kind === 'active';
  const micStatus = {
    idle: 'Ready to test',
    requesting: 'Waiting for permission',
    active: 'Listening',
    error: 'Test unavailable',
  }[microphone.kind];
  const permissionLabel = {
    granted: 'Allowed',
    denied: 'Blocked',
    prompt: 'Not asked yet',
    unknown: 'Unknown',
  }[permission];
  const voiceLabel = !speech
    ? 'Speech playback unavailable'
    : voice
      ? `${voice.name}${voice.localService ? '' : ' (needs internet)'}`
      : !voicesLoaded
        ? 'Checking installed voices'
        : onlineVoice
          ? 'Hindi voice needs internet'
          : 'No installed Hindi voice detected';
  const inputLabel = (device: MediaDeviceInfo, index: number) => device.label || `Microphone ${index + 1}`;
  const choices = inputs.filter((device) => device.deviceId && device.deviceId !== 'default');
  const selectedInput = choices.find((device) => device.deviceId === inputId);

  const diagnostics = [
    `Secure context: ${secure ? 'yes' : 'no'}`,
    `Microphone API: ${canCapture ? 'available' : 'missing'}`,
    `Microphone permission: ${permissionLabel}`,
    `Microphones found: ${canEnumerate ? inputs.length : 'unknown'}`,
    `Selected input: ${selectedInput ? inputLabel(selectedInput, choices.indexOf(selectedInput)) : 'System default'}`,
    `Microphone test: ${micStatus}${microphone.kind === 'error' ? ` (${microphone.message})` : ''}`,
    ...(microphone.kind === 'active' ? [`Active device: ${microphone.device}`, `Sample rate: ${microphone.sampleRate} Hz`] : []),
    `Speech playback: ${speech ? 'available' : 'missing'}`,
    `Voices installed: ${voices.length} (Hindi offline: ${offlineVoice ? 'yes' : 'no'}, Hindi online: ${onlineVoice ? 'yes' : 'no'})`,
    `Connection: ${online ? 'online' : 'offline'}`,
    `Browser: ${navigator.userAgent}`,
  ].join('\n');

  async function copyDiagnostics() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(diagnostics);
      setCopy('copied');
    } catch {
      setCopy('failed');
    }
  }

  return (
    <div className="grid gap-4">
      <h1>Settings</h1>
      <section className="ws-card">
        <h2>Microphone</h2>
        <p>Speak at your normal volume and watch the input level.</p>
        <span className="ws-chip" role="status">{micStatus}</span>
        <span className="ws-chip">Permission: {permissionLabel}</span>
        {permission === 'denied' && microphone.kind !== 'error' && (
          <p role="alert">Microphone access is blocked for this site. Allow it in your browser settings, then test again.</p>
        )}
        {microphone.kind === 'error' && <p role="alert">{microphone.message}</p>}
        {canEnumerate && (
          <div>
            <label htmlFor="settings-mic-input">Input device</label>
            <select
              id="settings-mic-input"
              value={inputId}
              disabled={micInUse}
              onChange={(event) => setInputId(event.target.value)}
            >
              <option value="">System default</option>
              {choices.map((device, index) => (
                <option key={device.deviceId} value={device.deviceId}>{inputLabel(device, index)}</option>
              ))}
            </select>
            {inputs.length === 0 && <p>No microphones detected yet. Connect one or run the test to grant access.</p>}
            {inputs.length > 0 && inputs.every((device) => !device.label) && (
              <p>Device names appear after you allow microphone access.</p>
            )}
          </div>
        )}
        {microphone.kind === 'active' && (
          <div>
            <label htmlFor="settings-mic-level">Microphone level</label>
            <meter id="settings-mic-level" min={0} max={100} low={SILENCE_LEVEL + 1} value={microphone.level} />
            <p>Using {microphone.device} at {microphone.sampleRate} Hz.</p>
            {microphone.silent && (
              <p role="alert">No sound detected. Check that the microphone is unmuted and not too far away.</p>
            )}
          </div>
        )}
        <button className="ws-button" type="button" onClick={() => (micInUse ? endMicrophone() : void startMicrophone())}>
          {micInUse ? 'Stop test' : microphone.kind === 'error' ? 'Try again' : 'Test microphone'}
        </button>
      </section>
      <section className="ws-card">
        <h2>Hindi voice</h2>
        <span className="ws-chip" role="status">{voiceLabel}</span>
        {speech && voicesLoaded && !offlineVoice && (
          <p>Install a Hindi voice in your device's language settings so prompts play without internet.</p>
        )}
        <button
          className="ws-button"
          type="button"
          disabled={!voice && playback.kind !== 'playing'}
          onClick={playback.kind === 'playing' ? stopSample : playSample}
        >
          {playback.kind === 'playing' ? 'Stop sample' : 'Play Hindi sample'}
        </button>
        {playback.kind === 'error' && <p role="alert">{playback.message}</p>}
      </section>
      <section className="ws-card">
        <h2>Connection</h2>
        <span className="ws-chip" role="status">{online ? 'Online' : 'Offline'}</span>
        {!online && <p>Registrations are saved on this device and sent when the connection returns.</p>}
      </section>
      <section className="ws-card">
        <h2>Diagnostics</h2>
        <p>Share this report with support if a device check fails.</p>
        <pre className="whitespace-pre-wrap break-words text-sm">{diagnostics}</pre>
        <button className="ws-button" type="button" onClick={() => void copyDiagnostics()}>
          Copy diagnostics
        </button>
        {copy === 'copied' && <p role="status">Diagnostics copied.</p>}
        {copy === 'failed' && <p role="alert">Could not copy. Select the report above and copy it manually.</p>}
      </section>
    </div>
  );
}
