import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AudioLines, Captions, Mic, MicOff, Volume2, X } from 'lucide-react';
import { requestVoiceChatReply, transcribeAudioClip } from '../utils/aiChatClient';
import type { AiLocationPayload } from '../utils/aiLocation';
import type { AiMemoryPayload } from '../utils/aiMemory';

type VoicePhase = 'listening' | 'thinking' | 'speaking' | 'paused' | 'error';

interface VoiceChatModalProps {
  open: boolean;
  speechLang: 'en-US' | 'si-LK';
  onChangeSpeechLang: (lang: 'en-US' | 'si-LK') => void;
  memoryPayload?: AiMemoryPayload;
  locationPayload?: AiLocationPayload;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

type SpeechRecLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: {
    resultIndex: number;
    results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
  }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

function getSpeechRec(): (new () => SpeechRecLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecLike;
    webkitSpeechRecognition?: new () => SpeechRecLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/<!--SUGGESTIONS:[\s\S]*?-->/g, '')
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_`>#~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitSpeechChunks(text: string): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= 150) return [clean];
  const sentences = clean.match(/[^.!?।\n]+[.!?।]?/g) || [clean];
  const chunks: string[] = [];
  let buf = '';
  for (const s of sentences) {
    const part = s.trim();
    if (!part) continue;
    if (buf && buf.length + part.length + 1 > 160) {
      chunks.push(buf);
      buf = part;
    } else {
      buf = buf ? `${buf} ${part}` : part;
    }
  }
  if (buf) chunks.push(buf);
  return chunks.length > 0 ? chunks : [clean];
}

export const VoiceChatModal: React.FC<VoiceChatModalProps> = ({
  open,
  speechLang,
  onChangeSpeechLang,
  memoryPayload,
  locationPayload,
  onClose,
  onNotify,
}) => {
  const [phase, setPhase] = useState<VoicePhase>('listening');
  const [muted, setMuted] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [heardText, setHeardText] = useState('');
  const [replyText, setReplyText] = useState('');
  const [statusHint, setStatusHint] = useState('Speak whenever you’re ready');
  const [audioLevel, setAudioLevel] = useState(0);
  const [turnCount, setTurnCount] = useState(0);
  const [usingRecorder, setUsingRecorder] = useState(false);

  const activeRef = useRef(false);
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  const langRef = useRef(speechLang);
  langRef.current = speechLang;
  const memoryRef = useRef(memoryPayload);
  memoryRef.current = memoryPayload;
  const locationRef = useRef(locationPayload);
  locationRef.current = locationPayload;

  const voiceHistoryRef = useRef<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const recRef = useRef<SpeechRecLike | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const speechBufRef = useRef({ final: '', interim: '' });
  const forceRecorderRef = useRef(false);

  // MediaRecorder + Web Audio VAD refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafLevelRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelCaptureRef = useRef(false);
  const speechEpochRef = useRef(0);

  const clearTimersAndAudio = useCallback(() => {
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (rafLevelRef.current) {
      window.cancelAnimationFrame(rafLevelRef.current);
      rafLevelRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const stopCaptureOnly = useCallback(
    (discard = true) => {
      clearTimersAndAudio();
      cancelCaptureRef.current = discard;

      const rec = recRef.current;
      recRef.current = null;
      if (rec) {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        try {
          if (discard) rec.abort();
          else rec.stop();
        } catch {
          // ignore
        }
      }

      const mr = mediaRecorderRef.current;
      mediaRecorderRef.current = null;
      if (mr && mr.state !== 'inactive') {
        try {
          mr.stop();
        } catch {
          // ignore
        }
      }

      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;

      if (audioCtxRef.current) {
        const ctx = audioCtxRef.current;
        audioCtxRef.current = null;
        void ctx.close().catch(() => {});
      }
      setUsingRecorder(false);
    },
    [clearTimersAndAudio]
  );

  const stopAll = useCallback(() => {
    speechEpochRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    stopCaptureOnly(true);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, [stopCaptureOnly]);

  const startListeningRef = useRef<() => void>(() => {});

  const speakResponse = useCallback((text: string) => {
    if (!activeRef.current) return;
    const clean = cleanTextForSpeech(text);
    if (!clean) {
      if (!mutedRef.current) startListeningRef.current();
      else setPhase('paused');
      return;
    }

    setReplyText(clean);
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setPhase('speaking');
      setStatusHint('Voice playback isn’t supported in this browser — reading caption');
      globalThis.setTimeout(() => {
        if (!activeRef.current) return;
        if (!mutedRef.current) startListeningRef.current();
        else setPhase('paused');
      }, 2800);
      return;
    }

    const epoch = ++speechEpochRef.current;
    window.speechSynthesis.cancel();
    setPhase('speaking');
    setStatusHint('Tap orb to interrupt');

    const chunks = splitSpeechChunks(clean);
    const voices = window.speechSynthesis.getVoices?.() || [];
    const targetPrefix = langRef.current === 'si-LK' ? 'si' : 'en';
    const preferredVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix) && v.localService) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix)) ||
      null;

    let idx = 0;
    const speakNext = () => {
      if (!activeRef.current || speechEpochRef.current !== epoch) return;
      if (idx >= chunks.length) {
        if (!mutedRef.current) startListeningRef.current();
        else {
          setPhase('paused');
          setStatusHint('Microphone muted');
        }
        return;
      }

      const utter = new SpeechSynthesisUtterance(chunks[idx++]);
      utter.lang = langRef.current;
      if (preferredVoice) utter.voice = preferredVoice;
      utter.rate = 1.02;
      utter.onend = () => {
        speakNext();
      };
      utter.onerror = () => {
        if (!activeRef.current || speechEpochRef.current !== epoch) return;
        if (!mutedRef.current) startListeningRef.current();
        else setPhase('paused');
      };
      window.speechSynthesis.speak(utter);
    };

    speakNext();
  }, []);

  const submitSpokenText = useCallback(
    async (spoken: string) => {
      const clean = spoken.trim();
      if (!clean || !activeRef.current) {
        if (activeRef.current && !mutedRef.current) startListeningRef.current();
        return;
      }

      stopCaptureOnly(true);
      setHeardText(clean);
      setReplyText('');
      setPhase('thinking');
      setStatusHint('Thinking…');

      const nextHistory = [...voiceHistoryRef.current, { role: 'user' as const, content: clean }];
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const answer = await requestVoiceChatReply({
          messages: nextHistory,
          speechLang: langRef.current,
          memory: memoryRef.current,
          location: locationRef.current,
          signal: controller.signal,
        });
        if (!activeRef.current || controller.signal.aborted) return;

        const cleanAnswer = cleanTextForSpeech(answer) || answer.trim();
        voiceHistoryRef.current = [
          ...nextHistory,
          { role: 'assistant' as const, content: cleanAnswer },
        ].slice(-12);
        setTurnCount((n) => n + 1);
        speakResponse(cleanAnswer);
      } catch (err) {
        if (controller.signal.aborted || !activeRef.current) return;
        const msg =
          err instanceof Error && err.message ? err.message : 'Could not reach Akuru AI.';
        setPhase('error');
        setStatusHint(msg);
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
      }
    },
    [speakResponse, stopCaptureOnly]
  );

  const startRecorderVadTurn = useCallback(async () => {
    if (!activeRef.current || mutedRef.current) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setPhase('error');
      setStatusHint('Microphone isn’t supported in this browser');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setPhase('error');
      setStatusHint('Voice recording isn’t supported in this browser');
      return;
    }

    stopCaptureOnly(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!activeRef.current || mutedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const mimeType = preferredTypes.find((t) => {
        try {
          return MediaRecorder.isTypeSupported(t);
        } catch {
          return false;
        }
      });
      const mr = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      streamRef.current = stream;
      mediaRecorderRef.current = mr;
      chunksRef.current = [];
      cancelCaptureRef.current = false;
      setUsingRecorder(true);
      setPhase('listening');
      setStatusHint('Speak now — pauses automatically when you finish');

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      mr.onstop = () => {
        const cancelled = cancelCaptureRef.current;
        const actualMime = mr.mimeType || mimeType || 'audio/webm';
        const blobs = chunksRef.current;
        chunksRef.current = [];
        stopCaptureOnly(true);
        if (cancelled || !activeRef.current || blobs.length === 0) return;

        const clip = new Blob(blobs, { type: actualMime });
        if (clip.size < 450) {
          if (!mutedRef.current) startListeningRef.current();
          return;
        }

        setPhase('thinking');
        setStatusHint('Understanding speech…');

        const reader = new FileReader();
        reader.onload = async () => {
          if (!activeRef.current) return;
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          const commaIdx = dataUrl.indexOf(',');
          const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
          if (!b64) {
            if (!mutedRef.current) startListeningRef.current();
            return;
          }
          const langCode = langRef.current === 'si-LK' ? 'si' : 'en';
          const res = await transcribeAudioClip(b64, actualMime, langCode);
          if (!activeRef.current) return;
          if (res.text) {
            void submitSpokenText(res.text);
          } else {
            setStatusHint('Didn’t catch that — speak again');
            if (!mutedRef.current) startListeningRef.current();
          }
        };
        reader.readAsDataURL(clip);
      };

      mr.start(200);

      // Web Audio VAD + live orb audio level
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        try {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          src.connect(analyser);
          const data = new Uint8Array(analyser.fftSize);

          let heardSpeech = false;
          let lastSpeechAt = performance.now();
          const startedAt = performance.now();

          const tick = () => {
            if (!activeRef.current || mediaRecorderRef.current !== mr) return;
            analyser.getByteTimeDomainData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) {
              const v = (data[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / data.length);
            setAudioLevel(Math.min(1, rms * 6.5));

            const now = performance.now();
            if (rms > 0.028) {
              if (!heardSpeech) {
                heardSpeech = true;
                setStatusHint('Listening…');
              }
              lastSpeechAt = now;
            } else if (heardSpeech && now - lastSpeechAt > 1250) {
              cancelCaptureRef.current = false;
              try {
                mr.stop();
              } catch {
                // ignore
              }
              return;
            } else if (!heardSpeech && now - startedAt > 15000) {
              // Restart clean window so we don't upload long silent recordings
              cancelCaptureRef.current = true;
              try {
                mr.stop();
              } catch {
                // ignore
              }
              if (activeRef.current && !mutedRef.current) startListeningRef.current();
              return;
            }

            rafLevelRef.current = window.requestAnimationFrame(tick);
          };

          rafLevelRef.current = window.requestAnimationFrame(tick);
        } catch {
          // AudioContext optional; user can still tap orb to send
        }
      }
    } catch (err) {
      stopCaptureOnly(true);
      const name =
        err && typeof err === 'object' && 'name' in err ? String((err as { name: string }).name) : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setPhase('error');
        setStatusHint('Microphone permission blocked — allow mic access in browser settings');
      } else {
        setPhase('error');
        setStatusHint('Could not access your microphone');
      }
    }
  }, [stopCaptureOnly, submitSpokenText]);

  const startListening = useCallback(() => {
    if (!activeRef.current || mutedRef.current) {
      setPhase('paused');
      setStatusHint('Microphone muted');
      return;
    }

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setPhase('error');
      setStatusHint('Voice mode requires HTTPS');
      return;
    }

    const Ctor = getSpeechRec();
    if (!Ctor || forceRecorderRef.current) {
      void startRecorderVadTurn();
      return;
    }

    stopCaptureOnly(true);
    setPhase('listening');
    setStatusHint(langRef.current === 'si-LK' ? 'Listening in Sinhala…' : 'Listening…');
    speechBufRef.current = { final: '', interim: '' };
    const startedAt = Date.now();
    let gotAnySpeech = false;

    const commitBufferedSpeech = () => {
      const text = `${speechBufRef.current.final} ${speechBufRef.current.interim}`.trim();
      speechBufRef.current = { final: '', interim: '' };
      if (text) {
        void submitSpokenText(text);
      } else if (activeRef.current && !mutedRef.current) {
        startListeningRef.current();
      }
    };

    try {
      const rec = new Ctor();
      recRef.current = rec;
      rec.lang = langRef.current;
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event) => {
        if (!activeRef.current || recRef.current !== rec) return;
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) finalChunk += ` ${piece}`;
          else interimChunk += piece;
        }
        if (finalChunk.trim()) {
          speechBufRef.current.final = `${speechBufRef.current.final} ${finalChunk.trim()}`.trim();
        }
        speechBufRef.current.interim = interimChunk.trim();

        const preview = `${speechBufRef.current.final} ${speechBufRef.current.interim}`.trim();
        if (preview) {
          gotAnySpeech = true;
          setHeardText(preview);
          setAudioLevel(0.45 + Math.random() * 0.35);
          if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = window.setTimeout(() => {
            if (activeRef.current && recRef.current === rec) {
              commitBufferedSpeech();
            }
          }, 1150);
        }
      };

      rec.onerror = (e) => {
        if (!activeRef.current || recRef.current !== rec) return;
        const code = e.error || '';
        if (code === 'not-allowed') {
          stopCaptureOnly(true);
          setPhase('error');
          setStatusHint('Microphone permission blocked — allow mic access in browser settings');
          return;
        }
        if (code === 'audio-capture') {
          stopCaptureOnly(true);
          setPhase('error');
          setStatusHint('No microphone found on this device');
          return;
        }
        if (
          code === 'network' ||
          code === 'service-not-allowed' ||
          code === 'language-not-supported'
        ) {
          forceRecorderRef.current = true;
          stopCaptureOnly(true);
          void startRecorderVadTurn();
          return;
        }
        if (code === 'no-speech' && activeRef.current && !mutedRef.current) {
          // Wait gracefully; onend will restart
          return;
        }
      };

      rec.onend = () => {
        if (!activeRef.current || recRef.current !== rec) return;
        recRef.current = null;
        if (silenceTimerRef.current) {
          window.clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        setAudioLevel(0);

        const buffered = `${speechBufRef.current.final} ${speechBufRef.current.interim}`.trim();
        if (buffered) {
          commitBufferedSpeech();
          return;
        }

        // If browser SpeechRecognition silently died right after starting, switch to MediaRecorder VAD
        if (!gotAnySpeech && Date.now() - startedAt < 900) {
          forceRecorderRef.current = true;
          void startRecorderVadTurn();
          return;
        }

        if (!mutedRef.current) {
          window.setTimeout(() => {
            if (activeRef.current && !mutedRef.current && !recRef.current) {
              startListeningRef.current();
            }
          }, 160);
        }
      };

      rec.start();
    } catch {
      forceRecorderRef.current = true;
      void startRecorderVadTurn();
    }
  }, [startRecorderVadTurn, stopCaptureOnly, submitSpokenText]);

  startListeningRef.current = startListening;

  useEffect(() => {
    if (!open) {
      activeRef.current = false;
      stopAll();
      return;
    }

    activeRef.current = true;
    voiceHistoryRef.current = [];
    setHeardText('');
    setReplyText('');
    setTurnCount(0);
    setMuted(false);
    mutedRef.current = false;

    const timer = window.setTimeout(() => {
      if (activeRef.current) startListeningRef.current();
    }, 80);

    return () => {
      window.clearTimeout(timer);
      activeRef.current = false;
      stopAll();
    };
  }, [open, stopAll]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  if (!open) return null;

  const handleOrbTap = () => {
    if (phase === 'speaking') {
      speechEpochRef.current += 1;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (!muted) startListening();
      else {
        setPhase('paused');
        setStatusHint('Microphone muted');
      }
      return;
    }

    if (phase === 'listening' && usingRecorder && mediaRecorderRef.current?.state === 'recording') {
      cancelCaptureRef.current = false;
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
      return;
    }

    if (phase === 'listening' && recRef.current) {
      const buffered = `${speechBufRef.current.final} ${speechBufRef.current.interim}`.trim();
      if (buffered) {
        void submitSpokenText(buffered);
      }
      return;
    }

    if (phase === 'paused' || phase === 'error') {
      setMuted(false);
      mutedRef.current = false;
      startListening();
    }
  };

  const handleToggleMute = () => {
    if (muted) {
      setMuted(false);
      mutedRef.current = false;
      startListening();
      onNotify('Microphone on');
    } else {
      setMuted(true);
      mutedRef.current = true;
      stopCaptureOnly(true);
      setPhase('paused');
      setStatusHint('Microphone muted — tap Mic to resume');
    }
  };

  const handleToggleLang = () => {
    const next = speechLang === 'en-US' ? 'si-LK' : 'en-US';
    onChangeSpeechLang(next);
    langRef.current = next;
    onNotify(next === 'si-LK' ? 'Speech mode: Sinhala' : 'Speech mode: English');
    if (phase === 'listening' && !muted) {
      stopCaptureOnly(true);
      window.setTimeout(() => {
        if (activeRef.current && !mutedRef.current) startListeningRef.current();
      }, 120);
    }
  };

  const orbScale =
    phase === 'listening'
      ? 1 + audioLevel * 0.24
      : phase === 'speaking'
        ? 1.07
        : phase === 'thinking'
          ? 0.96
          : 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Akuru AI Speech Mode"
      className="akuru-modal-enter fixed inset-0 z-80 bg-[var(--bg)] text-[var(--text)] flex flex-col justify-between pt-safe pb-safe"
    >
      {/* Clean top bar */}
      <header className="h-14 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] inline-flex items-center justify-center shrink-0">
            <AudioLines className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="font-brand text-[15px] font-semibold tracking-tight leading-none">
              Speech mode
            </div>
            <div className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
              Pure voice conversation · {turnCount === 0 ? 'Live' : `${turnCount} turn${turnCount === 1 ? '' : 's'}`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleToggleLang}
            title="Switch voice language"
            className="h-8 px-3 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-soft)] text-[12px] font-semibold text-[var(--text)] cursor-pointer transition-colors"
          >
            {speechLang === 'si-LK' ? 'සිංහල (SI)' : 'English (EN)'}
          </button>

          <button
            type="button"
            onClick={() => setShowCaptions((v) => !v)}
            title={showCaptions ? 'Hide captions' : 'Show captions'}
            aria-pressed={showCaptions}
            className={`w-8 h-8 rounded-full border inline-flex items-center justify-center cursor-pointer transition-colors ${
              showCaptions
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Captions className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Center reactive orb + live captions */}
      <main className="flex-1 min-h-0 flex flex-col items-center justify-center px-6 gap-8">
        <div className="relative flex items-center justify-center">
          {/* Outer atmospheric halo */}
          <div
            aria-hidden="true"
            style={{
              transform: `scale(${orbScale * 1.18})`,
              transition: 'transform 140ms ease-out',
            }}
            className={`absolute w-52 h-52 sm:w-60 sm:h-60 rounded-full blur-2xl opacity-35 pointer-events-none ${
              phase === 'error'
                ? 'bg-[var(--coral)]'
                : phase === 'paused'
                  ? 'bg-[var(--border-strong)]'
                  : 'bg-[var(--accent)]'
            }`}
          />

          {/* Main interactive orb */}
          <button
            type="button"
            onClick={handleOrbTap}
            aria-label={
              phase === 'speaking'
                ? 'Tap to interrupt speaking'
                : phase === 'listening'
                  ? 'Tap when finished speaking'
                  : 'Resume voice conversation'
            }
            style={{
              transform: `scale(${orbScale})`,
              transition: 'transform 120ms ease-out',
            }}
            className={`relative w-40 h-40 sm:w-48 sm:h-48 rounded-full flex items-center justify-center cursor-pointer border transition-colors ${
              phase === 'speaking'
                ? 'border-[var(--accent)] bg-[radial-gradient(circle_at_35%_30%,var(--accent),#1a73e8_65%,#0b2545_100%)] text-white shadow-[0_0_50px_rgba(138,180,248,0.28)]'
                : phase === 'thinking'
                  ? 'border-[var(--accent)]/60 bg-[radial-gradient(circle_at_35%_30%,rgba(138,180,248,0.45),var(--surface)_75%)] text-[var(--accent)]'
                  : phase === 'error'
                    ? 'border-[var(--coral)]/60 bg-[var(--surface)] text-[var(--coral)]'
                    : phase === 'paused'
                      ? 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-muted)]'
                      : 'border-[var(--accent)]/70 bg-[radial-gradient(circle_at_35%_30%,rgba(138,180,248,0.38),var(--surface)_72%)] text-[var(--text)]'
            }`}
          >
            {phase === 'thinking' ? (
              <span className="flex items-center gap-1.5" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-current animate-bounce" />
                <span
                  className="w-2.5 h-2.5 rounded-full bg-current animate-bounce"
                  style={{ animationDelay: '0.15s' }}
                />
                <span
                  className="w-2.5 h-2.5 rounded-full bg-current animate-bounce"
                  style={{ animationDelay: '0.3s' }}
                />
              </span>
            ) : phase === 'speaking' ? (
              <Volume2 className="w-11 h-11 animate-pulse" />
            ) : phase === 'paused' ? (
              <MicOff className="w-10 h-10" />
            ) : (
              <AudioLines
                className={`w-12 h-12 ${phase === 'listening' ? 'text-[var(--accent)]' : ''}`}
              />
            )}
          </button>
        </div>

        <div className="w-full max-w-[540px] flex flex-col items-center text-center gap-3">
          <div className="text-[13.5px] font-medium text-[var(--text-muted)]">{statusHint}</div>

          {showCaptions && (heardText || replyText) && (
            <div className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left flex flex-col gap-1.5 max-h-[160px] overflow-y-auto thin-scroll">
              {heardText && (
                <p className="m-0 text-[13px] text-[var(--text-muted)] leading-relaxed">
                  <span className="font-semibold text-[var(--text)]">You: </span>
                  {heardText}
                </p>
              )}
              {replyText && (
                <p className="m-0 text-[14px] text-[var(--text)] leading-relaxed font-mixed">
                  <span className="font-semibold text-[var(--accent)]">Akuru: </span>
                  {replyText}
                </p>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Bottom controls */}
      <footer className="px-6 pb-8 pt-2 flex items-center justify-center gap-6 shrink-0">
        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
          title={muted ? 'Resume microphone' : 'Mute microphone'}
          className={`w-14 h-14 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors border ${
            muted
              ? 'bg-[var(--coral)] text-[var(--coral-text)] border-transparent'
              : 'bg-[var(--surface)] hover:bg-[var(--surface-soft)] text-[var(--text)] border-[var(--border)]'
          }`}
        >
          {muted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="End speech mode"
          title="End speech mode"
          className="w-14 h-14 rounded-full bg-[#ea4335] hover:bg-[#d93025] text-white inline-flex items-center justify-center cursor-pointer transition-colors"
        >
          <X className="w-6 h-6" />
        </button>
      </footer>
    </div>
  );
};
