import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AudioLines, Captions, Mic, MicOff, X } from 'lucide-react';
import {
  requestNeuralTts,
  requestVoiceChatReply,
  transcribeAudioClip,
} from '../utils/aiChatClient';
import type { AiLocationPayload } from '../utils/aiLocation';
import type { AiMemoryPayload } from '../utils/aiMemory';

type VoicePhase = 'listening' | 'thinking' | 'speaking' | 'paused' | 'error';
type VoiceStyle = 'female' | 'male';

const VOICE_STYLE_STORAGE_KEY = 'akuru_voice_gender';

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
  onaudiostart: (() => void) | null;
  onspeechstart: (() => void) | null;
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

// Shared unlocked playback AudioContext so browsers allow async neural voice playback
let sharedPlaybackCtx: AudioContext | null = null;

function getOrCreatePlaybackCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedPlaybackCtx || sharedPlaybackCtx.state === 'closed') {
    try {
      sharedPlaybackCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return sharedPlaybackCtx;
}

export function unlockBrowserSpeech(): void {
  if (typeof window === 'undefined') return;
  try {
    const ctx = getOrCreatePlaybackCtx();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  } catch {
    // ignore
  }
  if ('speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.resume?.();
      const primer = new SpeechSynthesisUtterance(' ');
      primer.volume = 0;
      primer.rate = 10;
      window.speechSynthesis.speak(primer);
    } catch {
      // ignore browser restrictions
    }
  }
}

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

function pickNaturalBrowserVoice(
  voices: SpeechSynthesisVoice[],
  lang: 'en-US' | 'si-LK',
  voiceStyle: VoiceStyle
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const prefix = lang === 'si-LK' ? 'si' : 'en';
  const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  const pool = matching.length > 0 ? matching : voices;

  const preferredFemale = /(ava|aria|jenny|libby|sonia|samantha|karen|moira|zira|google uk english female|google us english)/i;
  const preferredMale = /(andrew|brian|guy|daniel|ryan|thomas|google uk english male)/i;

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const n = v.name || '';
    let s = 0;
    if (/natural|neural/i.test(n)) s += 100;
    if (/online/i.test(n)) s += 70;
    if (/google/i.test(n)) s += 55;
    if (/enhanced|premium|siri/i.test(n)) s += 45;
    if (voiceStyle === 'female' && preferredFemale.test(n)) s += 25;
    if (voiceStyle === 'male' && preferredMale.test(n)) s += 25;
    if (!v.localService) s += 10;
    if (/espeak|festival|compact|david|mark/i.test(n)) s -= 40;
    return s;
  };

  return [...pool].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] || null;
}

interface SpeechWaveCanvasProps {
  phase: VoicePhase;
  micLevelRef: React.MutableRefObject<number>;
  botEnergyRef: React.MutableRefObject<number>;
  botBandsRef: React.MutableRefObject<Float32Array>;
  hasLiveBotBandsRef: React.MutableRefObject<boolean>;
}

const SpeechWaveCanvas: React.FC<SpeechWaveCanvasProps> = ({
  phase,
  micLevelRef,
  botEnergyRef,
  botBandsRef,
  hasLiveBotBandsRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let smoothedEnergy = 0.08;
    let t = 0;
    const barCount = 19;
    const barHeights = new Float32Array(barCount);

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(240, Math.round(rect.width * dpr));
      const targetH = Math.max(240, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const radius = Math.min(w, h) * 0.41;

      const styles = getComputedStyle(document.documentElement);
      const accent = styles.getPropertyValue('--accent').trim() || '#8ab4f8';
      const coral = styles.getPropertyValue('--coral').trim() || '#f28b82';
      const muted = styles.getPropertyValue('--text-muted').trim() || '#9aa0a6';
      const isDark = document.documentElement.getAttribute('data-theme') !== 'light';

      const currentPhase = phaseRef.current;
      t += currentPhase === 'speaking' ? 0.072 : currentPhase === 'thinking' ? 0.056 : 0.038;

      if (currentPhase === 'speaking') {
        if (hasLiveBotBandsRef.current) {
          // Real audio AnalyserNode energy
          const target = Math.min(1, Math.max(0.08, botEnergyRef.current));
          smoothedEnergy += (target - smoothedEnergy) * 0.34;
        } else {
          // Fallback cadence for browser SpeechSynthesis
          botEnergyRef.current *= 0.9;
          const cadence =
            0.34 +
            0.24 * Math.abs(Math.sin(t * 2.9)) +
            0.15 * Math.abs(Math.sin(t * 5.2 + 0.7)) +
            0.09 * Math.sin(t * 7.6);
          const target = Math.min(1, Math.max(cadence, botEnergyRef.current));
          smoothedEnergy += (target - smoothedEnergy) * 0.25;
        }
      } else if (currentPhase === 'listening') {
        const mic = micLevelRef.current;
        const idleBreath = 0.08 + 0.04 * Math.sin(t * 1.5);
        const target = Math.max(idleBreath, Math.min(1, mic));
        smoothedEnergy += (target - smoothedEnergy) * 0.28;
      } else if (currentPhase === 'thinking') {
        const target = 0.28 + 0.1 * Math.sin(t * 2.3);
        smoothedEnergy += (target - smoothedEnergy) * 0.15;
      } else {
        smoothedEnergy += (0.04 - smoothedEnergy) * 0.12;
      }

      ctx.clearRect(0, 0, w, h);

      const baseColor =
        currentPhase === 'error' ? coral : currentPhase === 'paused' ? muted : accent;

      // 1) Reactive outer halo
      const glowGrad = ctx.createRadialGradient(
        cx,
        cy,
        radius * 0.16,
        cx,
        cy,
        radius * (1.08 + smoothedEnergy * 0.32)
      );
      glowGrad.addColorStop(
        0,
        currentPhase === 'speaking'
          ? isDark
            ? `rgba(138, 180, 248, ${0.18 + smoothedEnergy * 0.22})`
            : `rgba(26, 115, 232, ${0.14 + smoothedEnergy * 0.18})`
          : currentPhase === 'listening'
            ? isDark
              ? `rgba(138, 180, 248, ${0.12 + smoothedEnergy * 0.22})`
              : `rgba(26, 115, 232, ${0.09 + smoothedEnergy * 0.18})`
            : isDark
              ? 'rgba(138, 180, 248, 0.10)'
              : 'rgba(26, 115, 232, 0.08)'
      );
      glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.4, 0, Math.PI * 2);
      ctx.fill();

      // Concentric pulse rings driven by speech energy
      const ringCount = currentPhase === 'speaking' ? 3 : 2;
      for (let r = 0; r < ringCount; r++) {
        const waveCycle = (t * 0.48 + r / ringCount) % 1;
        const rRadius = radius * (0.78 + waveCycle * (0.28 + smoothedEnergy * 0.25));
        const alpha =
          currentPhase === 'paused' || currentPhase === 'error'
            ? 0.12
            : Math.max(0, (1 - waveCycle) * (0.2 + smoothedEnergy * 0.42));

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = baseColor;
        ctx.lineWidth = (1.6 + smoothedEnergy * 1.6) * dpr;
        ctx.beginPath();
        ctx.arc(cx, cy, rRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Main circular speech stage border
      ctx.save();
      ctx.fillStyle = isDark ? 'rgba(30, 31, 32, 0.8)' : 'rgba(255, 255, 255, 0.9)';
      ctx.strokeStyle = baseColor;
      ctx.globalAlpha = currentPhase === 'paused' ? 0.35 : 0.48 + smoothedEnergy * 0.48;
      ctx.lineWidth = (currentPhase === 'speaking' ? 2.5 : 1.8) * dpr;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * (0.79 + smoothedEnergy * 0.06), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Clip interior for flowing ribbons & bars
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius * (0.76 + smoothedEnergy * 0.06), 0, Math.PI * 2);
      ctx.clip();

      const spanW = radius * 1.54;
      const startX = cx - spanW / 2;

      // 2) Flowing multi-ribbon sine waves responding to speech energy
      const waveConfigs = [
        { amp: 0.4, freq: 2.3, speed: 2.0, alpha: 0.34, width: 2.6, color: accent },
        { amp: 0.3, freq: 3.1, speed: -2.6, alpha: 0.25, width: 2.0, color: '#60a5fa' },
        { amp: 0.24, freq: 4.1, speed: 3.3, alpha: 0.2, width: 1.6, color: '#a78bfa' },
      ];

      for (const cfg of waveConfigs) {
        if (currentPhase === 'error') continue;
        ctx.save();
        ctx.globalAlpha =
          currentPhase === 'speaking'
            ? cfg.alpha + smoothedEnergy * 0.34
            : currentPhase === 'listening'
              ? cfg.alpha * 0.72 + smoothedEnergy * 0.28
              : cfg.alpha * 0.55;
        ctx.strokeStyle = currentPhase === 'paused' ? muted : cfg.color;
        ctx.lineWidth = cfg.width * dpr;
        ctx.beginPath();
        const steps = 64;
        for (let i = 0; i <= steps; i++) {
          const p = i / steps;
          const x = startX + p * spanW;
          const windowFade = Math.sin(p * Math.PI);
          const waveY =
            Math.sin(p * Math.PI * cfg.freq + t * cfg.speed) *
            radius *
            cfg.amp *
            smoothedEnergy *
            windowFade;
          const y = cy + waveY;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 3) 19 responsive symmetric frequency bars driven by real audio when speaking
      const totalBarSpan = radius * 1.24;
      const stepX = totalBarSpan / (barCount - 1);
      const barWidth = Math.max(3 * dpr, stepX * 0.44);
      const maxBarH = radius * 0.98;
      const minBarH = 5.5 * dpr;
      const liveBands = botBandsRef.current;
      const useLiveBands = currentPhase === 'speaking' && hasLiveBotBandsRef.current;

      for (let i = 0; i < barCount; i++) {
        const norm = (i / (barCount - 1)) * 2 - 1;
        const bell = Math.cos(norm * Math.PI * 0.48);

        let desired = minBarH;
        if (useLiveBands) {
          desired = minBarH + maxBarH * bell * Math.min(1, liveBands[i] * 1.25);
        } else if (currentPhase === 'speaking') {
          const ripple =
            0.5 +
            0.32 * Math.sin(t * 5.6 - Math.abs(norm) * 3.8) +
            0.18 * Math.cos(t * 8.4 + i * 0.9);
          desired = minBarH + maxBarH * bell * smoothedEnergy * Math.max(0.24, ripple);
        } else if (currentPhase === 'listening') {
          const micWave = 0.52 + 0.48 * Math.sin(t * 4.5 + i * 0.65);
          desired = minBarH + maxBarH * bell * (0.08 + smoothedEnergy * 0.92 * micWave);
        } else if (currentPhase === 'thinking') {
          const sweep = Math.max(0, Math.sin(t * 3.4 - i * 0.45));
          desired = minBarH + maxBarH * 0.34 * bell * (0.25 + sweep * 0.75);
        } else {
          desired = minBarH + 2 * dpr * bell;
        }

        barHeights[i] += (desired - barHeights[i]) * (useLiveBands ? 0.38 : 0.28);
        const bh = Math.max(minBarH, barHeights[i]);
        const bx = cx + norm * (totalBarSpan / 2) - barWidth / 2;
        const by = cy - bh / 2;

        ctx.save();
        ctx.fillStyle =
          currentPhase === 'error'
            ? coral
            : currentPhase === 'paused'
              ? muted
              : accent;
        ctx.globalAlpha =
          currentPhase === 'speaking'
            ? 0.84 + bell * 0.16
            : currentPhase === 'listening'
              ? 0.7 + smoothedEnergy * 0.3
              : currentPhase === 'thinking'
                ? 0.72
                : 0.42;
        ctx.beginPath();
        const r = Math.min(barWidth / 2, bh / 2);
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(bx, by, barWidth, bh, r);
        } else {
          ctx.moveTo(bx + r, by);
          ctx.arcTo(bx + barWidth, by, bx + barWidth, by + bh, r);
          ctx.arcTo(bx + barWidth, by + bh, bx, by + bh, r);
          ctx.arcTo(bx, by + bh, bx, by, r);
          ctx.arcTo(bx, by, bx + barWidth, by, r);
          ctx.closePath();
        }
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [botBandsRef, botEnergyRef, hasLiveBotBandsRef, micLevelRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="w-[280px] h-[280px] sm:w-[330px] sm:h-[330px] block pointer-events-none"
    />
  );
};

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
  const [voiceStyle, setVoiceStyle] = useState<VoiceStyle>(() => {
    try {
      return window.localStorage.getItem(VOICE_STYLE_STORAGE_KEY) === 'male' ? 'male' : 'female';
    } catch {
      return 'female';
    }
  });
  const [muted, setMuted] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [heardText, setHeardText] = useState('');
  const [replyText, setReplyText] = useState('');
  const [statusHint, setStatusHint] = useState('Listening…');
  const [turnCount, setTurnCount] = useState(0);
  const [usingRecorder, setUsingRecorder] = useState(false);
  const [hdVoiceActive, setHdVoiceActive] = useState(false);

  const activeRef = useRef(false);
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  const langRef = useRef(speechLang);
  langRef.current = speechLang;
  const voiceStyleRef = useRef<VoiceStyle>(voiceStyle);
  voiceStyleRef.current = voiceStyle;
  const memoryRef = useRef(memoryPayload);
  memoryRef.current = memoryPayload;
  const locationRef = useRef(locationPayload);
  locationRef.current = locationPayload;

  const voiceHistoryRef = useRef<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const recRef = useRef<SpeechRecLike | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const audioWatchdogRef = useRef<number | null>(null);
  const speechBufRef = useRef({ final: '', interim: '' });
  const forceRecorderRef = useRef(false);

  // Canvas real-time audio driver refs (60fps, zero React re-renders)
  const micLevelRef = useRef(0);
  const botEnergyRef = useRef(0);
  const botBandsRef = useRef<Float32Array>(new Float32Array(19));
  const hasLiveBotBandsRef = useRef(false);

  // Neural audio playback refs
  const playbackSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const botAnalyserRafRef = useRef<number | null>(null);

  // MediaRecorder + Web Audio VAD refs (reuses sharedPlaybackCtx so VAD is never stuck suspended)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const rafLevelRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelCaptureRef = useRef(false);
  const speechEpochRef = useRef(0);
  const ttsKeepAliveRef = useRef<number | null>(null);
  const ttsFallbackTimerRef = useRef<number | null>(null);

  const clearTimersAndAudio = useCallback(() => {
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (audioWatchdogRef.current) {
      window.clearTimeout(audioWatchdogRef.current);
      audioWatchdogRef.current = null;
    }
    if (rafLevelRef.current) {
      window.cancelAnimationFrame(rafLevelRef.current);
      rafLevelRef.current = null;
    }
    micLevelRef.current = 0;
  }, []);

  const stopBotPlayback = useCallback(() => {
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    if (botAnalyserRafRef.current) {
      window.cancelAnimationFrame(botAnalyserRafRef.current);
      botAnalyserRafRef.current = null;
    }
    hasLiveBotBandsRef.current = false;
    botEnergyRef.current = 0;
    botBandsRef.current.fill(0);
    if (playbackSourceRef.current) {
      try {
        playbackSourceRef.current.onended = null;
        playbackSourceRef.current.stop();
        playbackSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      playbackSourceRef.current = null;
    }
    if (ttsKeepAliveRef.current) {
      window.clearInterval(ttsKeepAliveRef.current);
      ttsKeepAliveRef.current = null;
    }
    if (ttsFallbackTimerRef.current) {
      window.clearTimeout(ttsFallbackTimerRef.current);
      ttsFallbackTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const stopCaptureOnly = useCallback(
    (discard = true) => {
      clearTimersAndAudio();
      cancelCaptureRef.current = discard;

      const rec = recRef.current;
      recRef.current = null;
      if (rec) {
        rec.onaudiostart = null;
        rec.onspeechstart = null;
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

      if (micSourceRef.current) {
        try {
          micSourceRef.current.disconnect();
        } catch {
          // ignore
        }
        micSourceRef.current = null;
      }
      if (micAnalyserRef.current) {
        try {
          micAnalyserRef.current.disconnect();
        } catch {
          // ignore
        }
        micAnalyserRef.current = null;
      }
      setUsingRecorder(false);
    },
    [clearTimersAndAudio]
  );

  const stopAll = useCallback(() => {
    speechEpochRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    stopBotPlayback();
    stopCaptureOnly(true);
  }, [stopBotPlayback, stopCaptureOnly]);

  const startListeningRef = useRef<() => void>(() => {});

  const speakWithBrowserFallback = useCallback(
    (clean: string, epoch: number) => {
      if (!activeRef.current || speechEpochRef.current !== epoch) return;
      setHdVoiceActive(false);

      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setPhase('speaking');
        setStatusHint('Reading reply…');
        globalThis.setTimeout(() => {
          if (!activeRef.current || speechEpochRef.current !== epoch) return;
          if (!mutedRef.current) startListeningRef.current();
          else setPhase('paused');
        }, Math.min(5500, Math.max(2000, clean.length * 42)));
        return;
      }

      window.speechSynthesis.cancel();
      window.speechSynthesis.resume?.();
      setPhase('speaking');
      setStatusHint('Akuru is speaking · Tap wave to interrupt');
      botEnergyRef.current = 0.72;

      const chunks = splitSpeechChunks(clean);
      const voices = window.speechSynthesis.getVoices?.() || [];
      const bestVoice = pickNaturalBrowserVoice(voices, langRef.current, voiceStyleRef.current);

      ttsKeepAliveRef.current = window.setInterval(() => {
        if (!activeRef.current || speechEpochRef.current !== epoch) return;
        try {
          window.speechSynthesis.resume?.();
        } catch {
          // ignore
        }
      }, 3200);

      let idx = 0;
      const finishSpeaking = () => {
        if (!activeRef.current || speechEpochRef.current !== epoch) return;
        stopBotPlayback();
        if (!mutedRef.current) {
          window.setTimeout(() => {
            if (activeRef.current && speechEpochRef.current === epoch && !mutedRef.current) {
              startListeningRef.current();
            }
          }, 80);
        } else {
          setPhase('paused');
          setStatusHint('Microphone muted');
        }
      };

      const speakNext = () => {
        if (!activeRef.current || speechEpochRef.current !== epoch) return;
        if (ttsFallbackTimerRef.current) {
          window.clearTimeout(ttsFallbackTimerRef.current);
          ttsFallbackTimerRef.current = null;
        }
        if (idx >= chunks.length) {
          finishSpeaking();
          return;
        }

        const chunkText = chunks[idx++];
        const utter = new SpeechSynthesisUtterance(chunkText);
        utter.lang = langRef.current;
        if (bestVoice) utter.voice = bestVoice;
        utter.rate = voiceStyleRef.current === 'male' ? 1.01 : 0.99;
        utter.pitch = voiceStyleRef.current === 'female' ? 1.02 : 0.96;

        let advanced = false;
        const advanceOnce = () => {
          if (advanced) return;
          advanced = true;
          if (ttsFallbackTimerRef.current) {
            window.clearTimeout(ttsFallbackTimerRef.current);
            ttsFallbackTimerRef.current = null;
          }
          speakNext();
        };

        utter.onstart = () => {
          if (!activeRef.current || speechEpochRef.current !== epoch) return;
          botEnergyRef.current = 0.85;
        };

        utter.onboundary = (ev) => {
          if (!activeRef.current || speechEpochRef.current !== epoch) return;
          const pos = typeof ev.charIndex === 'number' ? ev.charIndex : 0;
          const word = chunkText.slice(pos, pos + 14).split(/\s+/)[0] || '';
          botEnergyRef.current = Math.min(1, 0.52 + Math.min(word.length, 9) * 0.055);
        };

        utter.onend = advanceOnce;
        utter.onerror = advanceOnce;

        ttsFallbackTimerRef.current = window.setTimeout(
          advanceOnce,
          Math.max(5000, chunkText.length * 105)
        );

        try {
          window.speechSynthesis.speak(utter);
        } catch {
          advanceOnce();
        }
      };

      window.setTimeout(() => {
        if (activeRef.current && speechEpochRef.current === epoch) {
          speakNext();
        }
      }, 45);
    },
    [stopBotPlayback]
  );

  const speakResponse = useCallback(
    async (text: string) => {
      if (!activeRef.current) return;
      const clean = cleanTextForSpeech(text);
      if (!clean) {
        if (!mutedRef.current) startListeningRef.current();
        else setPhase('paused');
        return;
      }

      const epoch = ++speechEpochRef.current;
      stopBotPlayback();
      setReplyText(clean);
      setPhase('thinking');
      setStatusHint('Preparing voice…');

      const controller = new AbortController();
      ttsAbortRef.current = controller;

      // 1) Try natural human-like neural voice from Worker (/tts)
      const neural = await requestNeuralTts({
        text: clean,
        lang: langRef.current,
        voice: voiceStyleRef.current,
        signal: controller.signal,
      });

      if (!activeRef.current || speechEpochRef.current !== epoch) return;

      if (neural) {
        const ctx = getOrCreatePlaybackCtx();
        if (ctx) {
          try {
            if (ctx.state === 'suspended') {
              await ctx.resume().catch(() => {});
            }
            const audioBuf = await ctx.decodeAudioData(neural.buffer.slice(0));
            if (!activeRef.current || speechEpochRef.current !== epoch) return;

            const src = ctx.createBufferSource();
            src.buffer = audioBuf;
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.72;
            src.connect(analyser);
            analyser.connect(ctx.destination);

            playbackSourceRef.current = src;
            hasLiveBotBandsRef.current = true;
            setHdVoiceActive(true);
            setPhase('speaking');
            setStatusHint('Akuru is speaking · Tap wave to interrupt');

            const freq = new Uint8Array(analyser.frequencyBinCount);
            const time = new Uint8Array(analyser.fftSize);
            const bands = botBandsRef.current;
            const bandCount = bands.length;

            const driveWave = () => {
              if (!activeRef.current || speechEpochRef.current !== epoch) return;
              analyser.getByteTimeDomainData(time);
              analyser.getByteFrequencyData(freq);

              let sum = 0;
              for (let i = 0; i < time.length; i++) {
                const v = (time[i] - 128) / 128;
                sum += v * v;
              }
              const rms = Math.sqrt(sum / time.length);
              botEnergyRef.current = Math.min(1, rms * 5.2);

              // Symmetric vocal frequency mapping (center = voice fundamentals)
              const half = Math.floor(bandCount / 2);
              const usableBins = Math.min(48, freq.length);
              for (let i = 0; i < bandCount; i++) {
                const dist = Math.abs(i - half);
                const binStart = Math.floor((dist / (half + 1)) * usableBins * 0.65);
                const binEnd = Math.min(usableBins, binStart + 3);
                let bSum = 0;
                for (let b = binStart; b < binEnd; b++) bSum += freq[b];
                const avg = bSum / Math.max(1, binEnd - binStart) / 255;
                bands[i] = Math.min(1, avg * 1.45 + rms * 1.8);
              }

              botAnalyserRafRef.current = window.requestAnimationFrame(driveWave);
            };
            botAnalyserRafRef.current = window.requestAnimationFrame(driveWave);

            src.onended = () => {
              if (!activeRef.current || speechEpochRef.current !== epoch) return;
              stopBotPlayback();
              if (!mutedRef.current) {
                window.setTimeout(() => {
                  if (activeRef.current && speechEpochRef.current === epoch && !mutedRef.current) {
                    startListeningRef.current();
                  }
                }, 80);
              } else {
                setPhase('paused');
                setStatusHint('Microphone muted');
              }
            };

            src.start(0);
            return;
          } catch {
            // Fall through to best local voice
          }
        }
      }

      // 2) Graceful fallback to highest-ranked natural local voice
      speakWithBrowserFallback(clean, epoch);
    },
    [speakWithBrowserFallback, stopBotPlayback]
  );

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
        void speakResponse(cleanAnswer);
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
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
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
      setStatusHint('Listening… speak naturally');

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      mr.onstop = () => {
        const cancelled = cancelCaptureRef.current;
        const rawMime = mr.mimeType || mimeType || 'audio/webm';
        const cleanMime = (rawMime.split(';')[0] || 'audio/webm').trim();
        const blobs = chunksRef.current;
        chunksRef.current = [];
        stopCaptureOnly(true);
        if (cancelled || !activeRef.current || blobs.length === 0) return;

        const clip = new Blob(blobs, { type: cleanMime });
        if (clip.size < 450) {
          if (!mutedRef.current) startListeningRef.current();
          return;
        }

        setPhase('thinking');
        setStatusHint('Listening done · Understanding…');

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
          const res = await transcribeAudioClip(b64, cleanMime, langCode);
          if (!activeRef.current) return;
          if (res.text) {
            void submitSpokenText(res.text);
          } else if (res.unavailable) {
            setPhase('error');
            setStatusHint('Could not connect to voice server — tap wave to retry');
          } else {
            setStatusHint('Didn’t catch that — speak a bit louder');
            if (!mutedRef.current) startListeningRef.current();
          }
        };
        reader.readAsDataURL(clip);
      };

      mr.start(150);

      // Fast, responsive adaptive Web Audio VAD reusing the unlocked shared AudioContext
      const ctx = getOrCreatePlaybackCtx();
      if (ctx) {
        try {
          if (ctx.state === 'suspended') {
            await ctx.resume().catch(() => {});
          }
          if (ctx.state !== 'running') {
            setStatusHint('Listening… tap wave when done speaking');
          } else {
            const src = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 512;
            src.connect(analyser);
            micSourceRef.current = src;
            micAnalyserRef.current = analyser;
            const data = new Uint8Array(analyser.fftSize);

            let heardSpeech = false;
            let activeFrames = 0;
            let lastSpeechAt = performance.now();
            const startedAt = performance.now();
            let noiseFloor = Infinity;

            const tick = () => {
              if (!activeRef.current || mediaRecorderRef.current !== mr) return;
              if (ctx.state !== 'running') {
                setStatusHint('Listening… tap wave when done speaking');
                return;
              }
              analyser.getByteTimeDomainData(data);
              let sum = 0;
              for (let i = 0; i < data.length; i++) {
                const v = (data[i] - 128) / 128;
                sum += v * v;
              }
              const rms = Math.sqrt(sum / data.length);
              micLevelRef.current = Math.min(1, rms * 11);

              const now = performance.now();
              if (now - startedAt < 180) {
                if (rms < noiseFloor) noiseFloor = rms;
              }
              const baseFloor = Number.isFinite(noiseFloor) ? noiseFloor : 0.005;
              const speechThreshold = Math.max(0.0065, Math.min(0.024, baseFloor * 1.55 + 0.003));

              if (rms > speechThreshold) {
                activeFrames += 1;
                if (!heardSpeech && activeFrames >= 2) {
                  heardSpeech = true;
                  setStatusHint('Hearing you…');
                }
                lastSpeechAt = now;
              } else {
                activeFrames = 0;
              }

              if (heardSpeech && (now - lastSpeechAt > 900 || now - startedAt > 15000)) {
                cancelCaptureRef.current = false;
                try {
                  mr.stop();
                } catch {
                  // ignore
                }
                return;
              }
              if (!heardSpeech && now - startedAt > 14000) {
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
          }
        } catch {
          setStatusHint('Listening… tap wave when done speaking');
        }
      } else {
        setStatusHint('Listening… tap wave when done speaking');
      }
    } catch (err) {
      stopCaptureOnly(true);
      const name =
        err && typeof err === 'object' && 'name' in err ? String((err as { name: string }).name) : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
        setPhase('error');
        setStatusHint('Microphone permission blocked — allow mic access in browser settings');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setPhase('error');
        setStatusHint('No microphone found on this device');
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
      setStatusHint('Speech mode requires HTTPS');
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
    let audioBound = false;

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

      // 2.4s fallback to real mic recorder + live VAD if browser SpeechRecognition never binds
      audioWatchdogRef.current = window.setTimeout(() => {
        if (!activeRef.current || recRef.current !== rec || audioBound || gotAnySpeech) return;
        stopCaptureOnly(true);
        void startRecorderVadTurn();
      }, 2400);

      rec.onaudiostart = () => {
        audioBound = true;
        if (audioWatchdogRef.current) {
          window.clearTimeout(audioWatchdogRef.current);
          audioWatchdogRef.current = null;
        }
      };

      rec.onspeechstart = () => {
        audioBound = true;
        if (audioWatchdogRef.current) {
          window.clearTimeout(audioWatchdogRef.current);
          audioWatchdogRef.current = null;
        }
        micLevelRef.current = 0.52;
      };

      rec.onresult = (event) => {
        if (!activeRef.current || recRef.current !== rec) return;
        audioBound = true;
        if (audioWatchdogRef.current) {
          window.clearTimeout(audioWatchdogRef.current);
          audioWatchdogRef.current = null;
        }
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
          micLevelRef.current = 0.62 + Math.random() * 0.34;
          if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
          // Fast 750ms turn detection
          silenceTimerRef.current = window.setTimeout(() => {
            if (activeRef.current && recRef.current === rec) {
              commitBufferedSpeech();
            }
          }, 750);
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
        if (code === 'no-speech') {
          stopCaptureOnly(true);
          if (!mutedRef.current) startListeningRef.current();
          return;
        }
        if (code === 'network' || code === 'service-not-allowed' || code === 'language-not-supported') {
          forceRecorderRef.current = true;
        }
        stopCaptureOnly(true);
        void startRecorderVadTurn();
      };

      rec.onend = () => {
        if (!activeRef.current || recRef.current !== rec) return;
        recRef.current = null;
        clearTimersAndAudio();

        const buffered = `${speechBufRef.current.final} ${speechBufRef.current.interim}`.trim();
        if (buffered) {
          commitBufferedSpeech();
          return;
        }

        if (!gotAnySpeech && !audioBound && Date.now() - startedAt < 1800) {
          void startRecorderVadTurn();
          return;
        }

        if (!mutedRef.current) {
          window.setTimeout(() => {
            if (activeRef.current && !mutedRef.current && !recRef.current) {
              startListeningRef.current();
            }
          }, 120);
        }
      };

      rec.start();
    } catch {
      forceRecorderRef.current = true;
      void startRecorderVadTurn();
    }
  }, [clearTimersAndAudio, startRecorderVadTurn, stopCaptureOnly, submitSpokenText]);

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
    }, 60);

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

  const handleWaveTap = () => {
    unlockBrowserSpeech();

    if (phase === 'speaking' || phase === 'thinking') {
      speechEpochRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
      stopBotPlayback();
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
      } else {
        forceRecorderRef.current = true;
        stopCaptureOnly(true);
        void startRecorderVadTurn();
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
    unlockBrowserSpeech();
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
      }, 90);
    }
  };

  const handleToggleVoiceStyle = () => {
    const next: VoiceStyle = voiceStyle === 'female' ? 'male' : 'female';
    setVoiceStyle(next);
    voiceStyleRef.current = next;
    try {
      window.localStorage.setItem(VOICE_STYLE_STORAGE_KEY, next);
    } catch {
      // ignore storage quota/privacy errors
    }
    onNotify(next === 'female' ? 'Voice: Female' : 'Voice: Male');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Akuru AI Speech Mode"
      className="akuru-modal-enter fixed inset-0 z-80 bg-[var(--bg)] text-[var(--text)] flex flex-col justify-between pt-safe pb-safe"
    >
      {/* Clean top bar */}
      <header className="h-14 px-4 sm:px-6 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] inline-flex items-center justify-center shrink-0">
            <AudioLines className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="font-brand text-[15px] font-semibold tracking-tight leading-none">
              Speech mode
            </div>
            <div className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
              {hdVoiceActive ? 'HD Voice' : 'Live voice'} ·{' '}
              {turnCount === 0 ? 'Ready' : `${turnCount} turn${turnCount === 1 ? '' : 's'}`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleToggleVoiceStyle}
            title="Switch AI voice (Female / Male)"
            className="h-8 px-2.5 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-soft)] text-[12px] font-medium text-[var(--text)] cursor-pointer transition-colors"
          >
            {voiceStyle === 'female' ? 'Female' : 'Male'}
          </button>

          <button
            type="button"
            onClick={handleToggleLang}
            title="Switch voice language"
            className="h-8 px-2.5 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-soft)] text-[12px] font-semibold text-[var(--text)] cursor-pointer transition-colors"
          >
            {speechLang === 'si-LK' ? 'සිං' : 'EN'}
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

      {/* Center Big Reactive Speech Wave + live captions */}
      <main className="flex-1 min-h-0 flex flex-col items-center justify-center px-6 gap-5">
        <button
          type="button"
          onClick={handleWaveTap}
          aria-label={
            phase === 'speaking'
              ? 'Tap wave to interrupt speaking'
              : phase === 'listening'
                ? 'Tap when finished speaking'
                : 'Resume voice conversation'
          }
          className="relative rounded-full flex items-center justify-center cursor-pointer focus-visible:outline-none select-none transition-transform active:scale-[0.98]"
        >
          <SpeechWaveCanvas
            phase={phase}
            micLevelRef={micLevelRef}
            botEnergyRef={botEnergyRef}
            botBandsRef={botBandsRef}
            hasLiveBotBandsRef={hasLiveBotBandsRef}
          />
        </button>

        <div className="w-full max-w-[540px] flex flex-col items-center text-center gap-3">
          <div className="text-[13.5px] font-medium text-[var(--text-muted)]">{statusHint}</div>

          {showCaptions && (heardText || replyText) && (
            <div className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left flex flex-col gap-1.5 max-h-[150px] overflow-y-auto thin-scroll">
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
