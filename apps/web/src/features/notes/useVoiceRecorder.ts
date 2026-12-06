import { useEffect, useRef, useState } from 'react';

export type Phase = 'idle' | 'recording' | 'recorded';
export type Problem = 'denied' | 'noMic' | 'unsupported' | 'failed';

const PROBLEM_BY_ERROR: Record<string, Problem> = {
  NotAllowedError: 'denied',
  SecurityError: 'denied',
  NotFoundError: 'noMic',
  OverconstrainedError: 'noMic',
};

const errorName = (err: unknown) =>
  typeof err === 'object' && err !== null && 'name' in err ? String(err.name) : '';

/** MediaRecorder state: phase, elapsed seconds, mic problem, and the recorded blob. */
export function useVoiceRecorder({
  onSend,
  autoStart,
}: {
  onSend: (audio: Blob) => void;
  autoStart: boolean;
}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [seconds, setSeconds] = useState(0);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [audio, setAudio] = useState<Blob | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  useEffect(() => {
    if (phase !== 'recording') return;
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 500);
    return () => clearInterval(timer);
  }, [phase]);

  // Release the microphone if the component goes away mid-recording.
  useEffect(
    () => () => {
      const r = recorder.current;
      if (r) r.onstop = null;
      if (r && r.state !== 'inactive') r.stop();
      r?.stream.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  const start = async () => {
    setProblem(null);
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setProblem('unsupported');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const next = new MediaRecorder(stream);
      chunks.current = [];
      next.ondataavailable = (e) => chunks.current.push(e.data);
      next.onstop = () => stream.getTracks().forEach((track) => track.stop());
      recorder.current = next;
      next.start();
      setSeconds(0);
      setPhase('recording');
    } catch (err) {
      setProblem(PROBLEM_BY_ERROR[errorName(err)] ?? 'failed');
    }
  };

  // The sending handler is installed here so it closes over this render's `onSend`.
  const stop = () => {
    const r = recorder.current;
    if (!r || r.state === 'inactive') return;
    r.onstop = () => {
      r.stream.getTracks().forEach((track) => track.stop());
      const blob = new Blob(chunks.current, {
        type: r.mimeType || chunks.current[0]?.type || 'audio/webm',
      });
      setAudio(blob);
      setPhase('recorded');
      onSend(blob);
    };
    r.stop();
  };

  const discard = () => {
    const r = recorder.current;
    if (r) {
      r.onstop = null;
      if (r.state !== 'inactive') r.stop();
      r.stream.getTracks().forEach((track) => track.stop());
    }
    recorder.current = null;
    setAudio(null);
    setSeconds(0);
    setPhase('idle');
  };

  const autoStarted = useRef(false);
  useEffect(() => {
    if (!autoStart || autoStarted.current) return;
    autoStarted.current = true;
    void start();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once on mount
  }, []);

  return { phase, seconds, problem, audio, start, stop, discard };
}
