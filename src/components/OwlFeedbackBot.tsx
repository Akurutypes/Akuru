import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  History,
  Lightbulb,
  Loader2,
  MessageSquareHeart,
  RotateCcw,
  Send,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { copyToClipboard, spawnRipple } from '../utils/storage';

type FeedbackKind = 'rate' | 'idea' | 'issue';
type ChatStage = 'menu' | 'rate' | 'compose' | 'history';

interface ChatMessage {
  id: string;
  from: 'owl' | 'user';
  text: string;
  stars?: number;
}

interface SavedFeedbackEntry {
  id: string;
  kind: FeedbackKind;
  rating: number | null;
  text: string;
  createdAt: string;
  sent?: boolean;
}

interface OwlFeedbackBotProps {
  lifted?: boolean;
  onNotify: (msg: string) => void;
}

const STORAGE_KEY = 'akuru_owl_feedback_v1';
const WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit';
const WEB3FORMS_ACCESS_KEY = 'f0c83ffb-47a3-4021-9dda-1a79c7a1351d';

const KIND_META: Record<FeedbackKind, { label: string; emoji: string; prompt: string }> = {
  rate: {
    label: 'Rate Akuru',
    emoji: '⭐',
    prompt: 'Want to add a short comment about what you loved or what we can polish?',
  },
  idea: {
    label: 'Share an Idea',
    emoji: '💡',
    prompt: 'Ooh, I love new ideas! Tell me a feature, Singlish word, or design tweak you want:',
  },
  issue: {
    label: 'Feedback / Issue',
    emoji: '🐞',
    prompt: 'Thanks for telling me! What happened or what felt tricky to use?',
  },
};

const STAR_REACTIONS: Record<number, string> = {
  1: 'Aww, sorry it felt bumpy! Tell me what we should fix first.',
  2: 'Thanks for being honest — every detail helps us improve!',
  3: 'Solid 3 stars! What would push Akuru to 5 stars for you?',
  4: 'Hoot! 4 stars makes my feathers puff up! Any little tweak you want?',
  5: 'WHOO-HOO! 5 stars!! You just made this owl’s whole night! ✨',
};

const CHIRPS = ['Hoot! 🦉', '✨', '❤️', 'Nice!', 'Whoo!'];

function loadSavedFeedback(): SavedFeedbackEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSavedFeedback(entries: SavedFeedbackEntry[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, 30)));
  } catch {
    // ignore storage quota errors
  }
}

function formatEntryPlainText(entry: SavedFeedbackEntry): string {
  const parts = [`[${KIND_META[entry.kind].label}]`];
  if (entry.rating) parts.push(`${entry.rating}/5 ★`);
  if (entry.text) parts.push(entry.text);
  return parts.join(' — ');
}

interface SendResult {
  ok: boolean;
  reason?: string;
}

async function sendEntryToOwnerEmail(entry: SavedFeedbackEntry): Promise<SendResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, reason: 'You appear to be offline.' };
  }
  const kindLabel = KIND_META[entry.kind].label;
  const subject = entry.rating
    ? `Akuru Owl ${kindLabel} (${entry.rating}/5 stars)`
    : `Akuru Owl ${kindLabel}`;

  try {
    const res = await fetch(WEB3FORMS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        access_key: WEB3FORMS_ACCESS_KEY,
        subject,
        from_name: 'Akuru Owl',
        name: 'Akuru Visitor',
        category: kindLabel,
        rating: entry.rating ? `${entry.rating} / 5 stars` : 'Not rated',
        message: entry.text || '(Star rating submitted without extra comment)',
        date: entry.createdAt,
        source: 'www.yachakaya.site',
        botcheck: '',
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.success === true) {
      return { ok: true };
    }
    return {
      ok: false,
      reason:
        (typeof data?.message === 'string' && data.message) ||
        `Mail server returned status ${res.status}.`,
    };
  } catch {
    return {
      ok: false,
      reason: 'Could not reach the mail service right now.',
    };
  }
}

interface CuteOwlSvgProps {
  className?: string;
  size?: number;
  hopping?: boolean;
  happy?: boolean;
}

const CuteOwlSvg: React.FC<CuteOwlSvgProps> = ({
  className = '',
  size = 46,
  hopping = false,
  happy = false,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={`${hopping ? 'owl-hop' : 'owl-idle'} ${className}`}
  >
    {/* Soft glow shadow */}
    <ellipse cx="32" cy="57" rx="14" ry="3.5" fill="rgba(0,0,0,0.28)" />

    {/* Little orange feet */}
    <path
      d="M24 52.5C24 54 22.5 55.5 20.5 55.5M24 52.5C24 54.3 24 55.8 24 56M24 52.5C24 54 25.5 55.5 27.2 55.5"
      stroke="#f17c4c"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <path
      d="M40 52.5C40 54 38.5 55.5 36.8 55.5M40 52.5C40 54.3 40 55.8 40 56M40 52.5C40 54 41.5 55.5 43.5 55.5"
      stroke="#f17c4c"
      strokeWidth="2.4"
      strokeLinecap="round"
    />

    {/* Ear tufts */}
    <path
      className="owl-ear-l"
      d="M19 19L15 8.5L26 14.5Z"
      fill="#393f56"
      stroke="#7b6cf6"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path
      className="owl-ear-r"
      d="M45 19L49 8.5L38 14.5Z"
      fill="#393f56"
      stroke="#7b6cf6"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />

    {/* Wings */}
    <path
      className="owl-wing-l"
      d="M15 31C8.5 33.5 7.5 43.5 13.5 48C16.2 46.2 17.6 42.2 17.5 37.5Z"
      fill="#5c52b5"
    />
    <path
      className="owl-wing-r"
      d="M49 31C55.5 33.5 56.5 43.5 50.5 48C47.8 46.2 46.4 42.2 46.5 37.5Z"
      fill="#5c52b5"
    />

    {/* Plump body */}
    <ellipse cx="32" cy="34" rx="18.5" ry="20.5" fill="#2c3144" stroke="#454c66" strokeWidth="1.4" />

    {/* Cozy cream belly */}
    <ellipse cx="32" cy="41.5" rx="11.5" ry="11" fill="#f4efe6" />
    {/* Tiny feather scallops */}
    <path
      d="M26 39C27.2 40.3 28.8 40.3 30 39M30 39C31.2 40.3 32.8 40.3 34 39M34 39C35.2 40.3 36.8 40.3 38 39"
      stroke="#cbbda6"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
    <path
      d="M28 43.5C29.2 44.8 30.8 44.8 32 43.5M32 43.5C33.2 44.8 34.8 44.8 36 43.5"
      stroke="#cbbda6"
      strokeWidth="1.4"
      strokeLinecap="round"
    />

    {/* Mini Akuru coral-orange scarf */}
    <path
      d="M17.5 31.5C23 35 41 35 46.5 31.5C47.2 33.2 46.8 34.7 45.6 35.4C40 38.6 24 38.6 18.4 35.4C17.2 34.7 16.8 33.2 17.5 31.5Z"
      fill="#f17c4c"
    />
    <path d="M38 35.2L41.5 42.5L36.5 43.2L34.5 35.6Z" fill="#df6333" />

    {/* Facial eye discs */}
    <circle cx="24.5" cy="24.5" r="8.2" fill="#f4f5f7" />
    <circle cx="39.5" cy="24.5" r="8.2" fill="#f4f5f7" />

    {/* Cute rosy cheeks */}
    <ellipse cx="18.2" cy="28.6" rx="2.6" ry="1.4" fill="#f48787" opacity="0.65" />
    <ellipse cx="45.8" cy="28.6" rx="2.6" ry="1.4" fill="#f48787" opacity="0.65" />

    {/* Eyes (happy curved or blinking round) */}
    {happy ? (
      <>
        <path
          d="M20.8 25.2C21.8 21.8 27.2 21.8 28.2 25.2"
          stroke="#17181c"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M35.8 25.2C36.8 21.8 42.2 21.8 43.2 25.2"
          stroke="#17181c"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </>
    ) : (
      <>
        <g className="owl-eye">
          <circle cx="25" cy="24.6" r="4.1" fill="#17181c" />
          <circle cx="26.5" cy="23.1" r="1.45" fill="#ffffff" />
          <circle cx="23.6" cy="26" r="0.65" fill="#ffffff" opacity="0.8" />
        </g>
        <g className="owl-eye">
          <circle cx="39" cy="24.6" r="4.1" fill="#17181c" />
          <circle cx="40.5" cy="23.1" r="1.45" fill="#ffffff" />
          <circle cx="37.6" cy="26" r="0.65" fill="#ffffff" opacity="0.8" />
        </g>
      </>
    )}

    {/* Tiny cute triangle beak */}
    <path
      d="M29.4 27.8H34.6L32 32.2Z"
      fill="#f17c4c"
      stroke="#d96030"
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
  </svg>
);

export const OwlFeedbackBot: React.FC<OwlFeedbackBotProps> = React.memo(({ lifted = false, onNotify }) => {
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<ChatStage>('menu');
  const [kind, setKind] = useState<FeedbackKind>('rate');
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [draftText, setDraftText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      from: 'owl',
      text: "Hoot hoot! I'm Akuru Owl. Tap an option below to rate Akuru, share an idea, or send feedback straight to Madhuka.",
    },
  ]);
  const [savedList, setSavedList] = useState<SavedFeedbackEntry[]>(() => loadSavedFeedback());

  // Playful owl click animations
  const [hopping, setHopping] = useState(false);
  const [happy, setHappy] = useState(false);
  const [burst, setBurst] = useState<{ id: number; text: string } | null>(null);
  const [showPeekBubble, setShowPeekBubble] = useState(false);
  const [mobileTyping, setMobileTyping] = useState(false);

  const hopTimerRef = useRef<number | null>(null);
  const happyTimerRef = useRef<number | null>(null);
  const burstTimerRef = useRef<number | null>(null);
  const autoMenuTimerRef = useRef<number | null>(null);
  const burstIdRef = useRef(0);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      if (!open) setShowPeekBubble(true);
    }, 2800);
    const hideT = window.setTimeout(() => setShowPeekBubble(false), 9500);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(hideT);
    };
  }, []);

  useEffect(() => {
    if (open && chatEndRef.current) {
      const mobile = window.matchMedia('(max-width: 767px)').matches;
      chatEndRef.current.scrollIntoView({ behavior: mobile ? 'auto' : 'smooth', block: 'end' });
    }
  }, [messages, stage, open]);

  useEffect(() => {
    const isMobile = () => window.matchMedia('(max-width: 767px)').matches;
    const isConverterField = (target: EventTarget | null) =>
      target instanceof HTMLTextAreaElement && Boolean(target.closest('#converter'));

    const onFocusIn = (e: FocusEvent) => {
      if (isMobile() && isConverterField(e.target)) {
        setMobileTyping(true);
      }
    };
    const onFocusOut = (e: FocusEvent) => {
      if (isConverterField(e.target)) {
        window.setTimeout(() => {
          const active = document.activeElement;
          if (!isConverterField(active)) setMobileTyping(false);
        }, 120);
      }
    };
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (hopTimerRef.current) window.clearTimeout(hopTimerRef.current);
      if (happyTimerRef.current) window.clearTimeout(happyTimerRef.current);
      if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);
      if (autoMenuTimerRef.current) window.clearTimeout(autoMenuTimerRef.current);
    };
  }, []);

  const clearAutoMenuTimer = () => {
    if (autoMenuTimerRef.current) {
      window.clearTimeout(autoMenuTimerRef.current);
      autoMenuTimerRef.current = null;
    }
  };

  const triggerOwlReaction = (customText?: string, keepHappyMs = 1100) => {
    setHopping(false);
    window.requestAnimationFrame(() => {
      setHopping(true);
    });
    setHappy(true);

    const chirp = customText || CHIRPS[Math.floor(Math.random() * CHIRPS.length)];
    burstIdRef.current += 1;
    setBurst({ id: burstIdRef.current, text: chirp });

    if (hopTimerRef.current) window.clearTimeout(hopTimerRef.current);
    if (happyTimerRef.current) window.clearTimeout(happyTimerRef.current);
    if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);

    hopTimerRef.current = window.setTimeout(() => setHopping(false), 660);
    happyTimerRef.current = window.setTimeout(() => setHappy(false), keepHappyMs);
    burstTimerRef.current = window.setTimeout(() => setBurst(null), 900);
  };

  const handleToggleOpen = () => {
    triggerOwlReaction(open ? 'Bye! 🦉' : 'Hoot! 🦉', 900);
    setShowPeekBubble(false);
    setOpen((prev) => !prev);
  };

  const appendMessage = (msg: Omit<ChatMessage, 'id'>) => {
    setMessages((prev) => [
      ...prev,
      { ...msg, id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}` },
    ]);
  };

  const handlePickKind = (nextKind: FeedbackKind) => {
    clearAutoMenuTimer();
    setKind(nextKind);
    setRating(0);
    setDraftText('');
    triggerOwlReaction(nextKind === 'rate' ? '⭐' : nextKind === 'idea' ? '💡' : '💬', 850);
    appendMessage({ from: 'user', text: `${KIND_META[nextKind].emoji} ${KIND_META[nextKind].label}` });
    if (nextKind === 'rate') {
      appendMessage({
        from: 'owl',
        text: 'How many stars would you give Akuru today?',
      });
      setStage('rate');
    } else {
      appendMessage({
        from: 'owl',
        text: KIND_META[nextKind].prompt,
      });
      setStage('compose');
    }
  };

  const handlePickStars = (stars: number) => {
    clearAutoMenuTimer();
    setRating(stars);
    triggerOwlReaction(stars >= 4 ? '❤️' : '✨', stars >= 4 ? 1400 : 900);
    appendMessage({ from: 'user', text: `${stars} / 5 stars`, stars });
    appendMessage({ from: 'owl', text: STAR_REACTIONS[stars] });
    setStage('compose');
  };

  const handleSubmitNote = async () => {
    if (isSending) return;
    const trimmed = draftText.trim();
    if (!trimmed && kind !== 'rate') {
      onNotify('Please type a short message first');
      return;
    }

    clearAutoMenuTimer();
    setIsSending(true);

    const entry: SavedFeedbackEntry = {
      id: `${Date.now()}`,
      kind,
      rating: kind === 'rate' ? rating || null : null,
      text: trimmed,
      createdAt: new Date().toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      sent: false,
    };

    appendMessage({
      from: 'user',
      text: trimmed || `Confirmed ${rating}/5 star rating`,
    });
    setDraftText('');

    const result = await sendEntryToOwnerEmail(entry);
    const finalized: SavedFeedbackEntry = { ...entry, sent: result.ok };

    setSavedList((prev) => {
      const next = [finalized, ...prev].slice(0, 30);
      persistSavedFeedback(next);
      return next;
    });

    setIsSending(false);

    if (result.ok) {
      triggerOwlReaction('Sent! 💌', 1500);
      appendMessage({
        from: 'owl',
        text:
          kind === 'rate'
            ? 'Hoot hoot! Your rating was sent straight to Madhuka. Anything else to share?'
            : 'Hoot hoot! Sent straight to Madhuka’s inbox. Anything else to share?',
      });
      onNotify('Sent to Madhuka ✓');
    } else {
      triggerOwlReaction('Saved! 📌', 1100);
      appendMessage({
        from: 'owl',
        text: `${result.reason || "Couldn't reach the mail service right now."} I saved your note locally — tap Retry anytime in your saved notes!`,
      });
      onNotify('Saved locally (retry later)');
    }

    // Smoothly return to the selection menu (Rate / Idea / Feedback)
    setRating(0);
    autoMenuTimerRef.current = window.setTimeout(() => {
      setStage('menu');
    }, 650);
  };

  const handleRetrySend = async (entry: SavedFeedbackEntry) => {
    if (retryingId) return;
    setRetryingId(entry.id);
    const result = await sendEntryToOwnerEmail(entry);
    setRetryingId(null);

    if (result.ok) {
      setSavedList((prev) => {
        const next = prev.map((it) => (it.id === entry.id ? { ...it, sent: true } : it));
        persistSavedFeedback(next);
        return next;
      });
      triggerOwlReaction('Sent! 💌', 1300);
      onNotify('Sent to Madhuka ✓');
    } else {
      onNotify(result.reason || 'Still unable to send — try again later');
    }
  };

  const handleReset = () => {
    clearAutoMenuTimer();
    setStage('menu');
    setRating(0);
    setDraftText('');
    setMessages([
      {
        id: `reset-${Date.now()}`,
        from: 'owl',
        text: 'Ready for more thoughts! What would you like to share?',
      },
    ]);
    triggerOwlReaction('Hoot! 🦉', 700);
  };

  const handleDeleteEntry = (id: string) => {
    setSavedList((prev) => {
      const next = prev.filter((item) => item.id !== id);
      persistSavedFeedback(next);
      return next;
    });
    onNotify('Removed saved note');
  };

  const handleCopyEntry = async (entry: SavedFeedbackEntry) => {
    await copyToClipboard(formatEntryPlainText(entry));
    setCopiedId(entry.id);
    onNotify('Copied feedback note ✓');
    window.setTimeout(() => setCopiedId((curr) => (curr === entry.id ? null : curr)), 1400);
  };

  const positionClass = lifted
    ? 'bottom-[138px] md:bottom-[104px]'
    : 'bottom-[max(18px,env(safe-area-inset-bottom))]';

  const hideForMobileTyping = mobileTyping && !open;

  return (
    <div
      className={`fixed right-3 sm:right-5 z-55 flex flex-col items-end gap-3 transition-[bottom,opacity,transform] duration-200 will-change-[transform,opacity] ${positionClass} ${
        hideForMobileTyping ? 'opacity-0 scale-75 pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Chat Card */}
      {open && (
        <div
          role="dialog"
          aria-label="Akuru Owl feedback chat"
          className="owl-chat-enter w-[calc(100vw-24px)] max-w-[356px] max-h-[min(520px,74dvh)] rounded-[24px] border border-[var(--border-strong)] bg-[var(--surface)] md:bg-[var(--surface)]/98 md:backdrop-blur-xl shadow-[0_20px_50px_rgba(0,0,0,0.46)] flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-[var(--border)] bg-[var(--surface-soft)]/70 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => triggerOwlReaction(undefined, 1100)}
              title="Tap Akuru Owl!"
              className="flex items-center gap-2.5 text-left cursor-pointer group min-w-0"
            >
              <div className="w-10 h-10 rounded-full bg-[var(--surface)] border border-[var(--border-strong)] flex items-center justify-center shrink-0 overflow-visible group-hover:border-[var(--orange)] transition-colors">
                <CuteOwlSvg size={38} hopping={hopping} happy={happy} />
              </div>
              <div className="min-w-0">
                <div className="font-brand text-[15px] font-bold text-[var(--text)] leading-tight">
                  Akuru Owl
                </div>
                <div className="text-[11.5px] text-[var(--text-muted)] truncate">
                  Direct to Madhuka&apos;s inbox
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              {savedList.length > 0 && (
                <button
                  type="button"
                  onClick={() => setStage(stage === 'history' ? 'menu' : 'history')}
                  title="Your saved feedback notes"
                  aria-label="Your saved feedback notes"
                  className={`h-8 px-2.5 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    stage === 'history'
                      ? 'bg-[var(--orange)] text-[var(--orange-text)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)]'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>{savedList.length}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleReset}
                title="Restart chat"
                aria-label="Restart chat"
                className="w-8 h-8 rounded-full text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Close chat"
                aria-label="Close feedback chat"
                className="w-8 h-8 rounded-full text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          {stage === 'history' ? (
            <div className="thin-scroll flex-1 overflow-y-auto p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[12px] font-semibold text-[var(--text)]">
                  Your notes ({savedList.length})
                </span>
                <button
                  type="button"
                  onClick={() => setStage('menu')}
                  className="text-[12px] font-semibold text-[var(--orange)] hover:underline cursor-pointer"
                >
                  Back to chat
                </button>
              </div>
              {savedList.map((item) => (
                <div
                  key={item.id}
                  className="rounded-[14px] border border-[var(--border)] bg-[var(--surface-soft)] p-3 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-semibold text-[var(--orange)]">
                      {KIND_META[item.kind].emoji} {KIND_META[item.kind].label}
                      {item.rating ? ` · ${item.rating}/5 ★` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteEntry(item.id)}
                      aria-label="Delete saved note"
                      className="text-[var(--text-muted)] hover:text-[#f48787] cursor-pointer p-0.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {item.text && (
                    <p className="text-[12.5px] text-[var(--text)] leading-snug break-words">
                      {item.text}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {item.createdAt} ·{' '}
                      <span className={item.sent ? 'text-[#4ce6a8]' : 'text-[var(--text-muted)]'}>
                        {item.sent ? 'Sent' : 'Not sent'}
                      </span>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyEntry(item)}
                        className="text-[11.5px] font-medium text-[var(--text-muted)] hover:text-[var(--text)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === item.id ? (
                          <Check className="w-3 h-3 text-[#4ce6a8]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                      {!item.sent && (
                        <button
                          type="button"
                          disabled={retryingId === item.id}
                          onClick={() => handleRetrySend(item)}
                          className="text-[11.5px] font-semibold text-[var(--orange)] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        >
                          {retryingId === item.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Send className="w-3 h-3" />
                          )}
                          <span>Retry send</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="thin-scroll flex-1 overflow-y-auto p-3.5 flex flex-col gap-2.5">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`owl-msg-enter flex ${
                    m.from === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-[16px] px-3.5 py-2.5 text-[13px] leading-relaxed ${
                      m.from === 'user'
                        ? 'bg-[var(--orange)] text-[var(--orange-text)] rounded-br-[5px] font-medium'
                        : 'bg-[var(--surface-soft)] text-[var(--text)] border border-[var(--border)] rounded-bl-[5px]'
                    }`}
                  >
                    {m.stars ? (
                      <span className="inline-flex items-center gap-0.5">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`w-3.5 h-3.5 ${
                              i < m.stars!
                                ? 'fill-current text-[var(--orange-text)]'
                                : 'opacity-35 text-[var(--orange-text)]'
                            }`}
                          />
                        ))}
                        <span className="ml-1.5 font-semibold">{m.stars}/5</span>
                      </span>
                    ) : (
                      m.text
                    )}
                  </div>
                </div>
              ))}

              {/* Menu Options */}
              {stage === 'menu' && (
                <div className="owl-msg-enter grid grid-cols-1 gap-2 pt-1">
                  <button
                    type="button"
                    onPointerDown={spawnRipple}
                    onClick={() => handlePickKind('rate')}
                    className="akuru-ripple-host akuru-btn-press w-full rounded-[14px] border border-[var(--border-strong)] bg-[var(--surface-soft)] hover:border-[var(--orange)] px-3.5 py-2.5 text-left flex items-center gap-2.5 cursor-pointer"
                  >
                    <Star className="w-4 h-4 text-[#fbbf24] fill-[#fbbf24]/25 shrink-0" />
                    <span className="text-[13px] font-semibold text-[var(--text)]">
                      Rate Akuru
                    </span>
                  </button>
                  <button
                    type="button"
                    onPointerDown={spawnRipple}
                    onClick={() => handlePickKind('idea')}
                    className="akuru-ripple-host akuru-btn-press w-full rounded-[14px] border border-[var(--border-strong)] bg-[var(--surface-soft)] hover:border-[#8b7cff] px-3.5 py-2.5 text-left flex items-center gap-2.5 cursor-pointer"
                  >
                    <Lightbulb className="w-4 h-4 text-[#8b7cff] shrink-0" />
                    <span className="text-[13px] font-semibold text-[var(--text)]">
                      Share an Idea or New Word
                    </span>
                  </button>
                  <button
                    type="button"
                    onPointerDown={spawnRipple}
                    onClick={() => handlePickKind('issue')}
                    className="akuru-ripple-host akuru-btn-press w-full rounded-[14px] border border-[var(--border-strong)] bg-[var(--surface-soft)] hover:border-[#4bc3e8] px-3.5 py-2.5 text-left flex items-center gap-2.5 cursor-pointer"
                  >
                    <MessageSquareHeart className="w-4 h-4 text-[#4bc3e8] shrink-0" />
                    <span className="text-[13px] font-semibold text-[var(--text)]">
                      Feedback or Report a Bug
                    </span>
                  </button>
                </div>
              )}

              {/* Star Rating Picker */}
              {stage === 'rate' && (
                <div className="owl-msg-enter rounded-[16px] border border-[var(--border-strong)] bg-[var(--surface-soft)] p-3 flex flex-col items-center gap-2">
                  <div className="flex items-center gap-1.5" role="group" aria-label="Rate 1 to 5 stars">
                    {[1, 2, 3, 4, 5].map((star) => {
                      const active = star <= (hoverRating || rating);
                      return (
                        <button
                          key={star}
                          type="button"
                          aria-label={`Rate ${star} out of 5 stars`}
                          onMouseEnter={() => setHoverRating(star)}
                          onMouseLeave={() => setHoverRating(0)}
                          onClick={() => handlePickStars(star)}
                          className="p-1 cursor-pointer transition-transform duration-150 hover:scale-125 active:scale-95"
                        >
                          <Star
                            className={`w-7 h-7 transition-colors ${
                              active
                                ? 'text-[#fbbf24] fill-[#fbbf24]'
                                : 'text-[var(--text-muted)] opacity-50'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-[11.5px] text-[var(--text-muted)]">
                    Tap a star to rate
                  </span>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>
          )}

          {/* Input Bar when composing */}
          {stage === 'compose' && (
            <div className="p-3 border-t border-[var(--border)] bg-[var(--surface-soft)]/70 flex flex-col gap-2">
              <textarea
                rows={2}
                value={draftText}
                disabled={isSending}
                onChange={(e) => setDraftText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSubmitNote();
                  }
                }}
                placeholder={
                  kind === 'rate'
                    ? 'Optional comment (or hit Send Rating)...'
                    : 'Type your idea or feedback...'
                }
                className="w-full resize-none rounded-[14px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-[16px] sm:text-[13px] text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--orange)] disabled:opacity-60"
              />
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={isSending}
                  onClick={() => {
                    clearAutoMenuTimer();
                    setRating(0);
                    setDraftText('');
                    setStage('menu');
                  }}
                  className="text-[12px] font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer px-1 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSending}
                  onPointerDown={spawnRipple}
                  onClick={() => void handleSubmitNote()}
                  className="akuru-ripple-host akuru-btn-press inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[12.5px] font-semibold bg-[var(--orange)] text-[var(--orange-text)] hover:bg-[var(--orange-hover)] cursor-pointer disabled:opacity-70"
                >
                  {isSending ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      <span>{kind === 'rate' && !draftText.trim() ? 'Send Rating' : 'Send'}</span>
                      <Send className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Floating Owl Trigger Button */}
      <div className="relative flex items-center gap-2.5">
        {!open && showPeekBubble && (
          <button
            type="button"
            onClick={handleToggleOpen}
            className="owl-msg-enter hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface)]/95 md:backdrop-blur-md px-3.5 py-2 text-[12.5px] font-semibold text-[var(--text)] shadow-[0_10px_28px_rgba(0,0,0,0.4)] cursor-pointer hover:border-[var(--orange)] transition-colors whitespace-nowrap"
          >
            <span>Rate or share ideas!</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleToggleOpen}
          aria-expanded={open}
          aria-label={open ? 'Close Akuru Owl feedback chat' : 'Open Akuru Owl feedback chat'}
          title="Rate Akuru or share ideas"
          className="owl-trigger relative w-[52px] h-[52px] sm:w-[62px] sm:h-[62px] rounded-full border-2 border-[var(--orange)]/80 bg-[var(--surface)] shadow-[0_10px_26px_rgba(0,0,0,0.42)] sm:shadow-[0_14px_34px_rgba(0,0,0,0.46)] flex items-center justify-center cursor-pointer transition-transform duration-200 hover:scale-108 active:scale-92 focus:outline-none focus:ring-3 focus:ring-[var(--accent-soft)]"
        >
          {/* Floating chirp/sparkle burst on click */}
          {burst && (
            <span
              key={burst.id}
              className="owl-burst absolute -top-2 left-1/2 pointer-events-none rounded-full bg-[#191b22] border border-[var(--orange)]/70 px-2 py-0.5 text-[11px] font-bold text-[#f4f5f7] whitespace-nowrap shadow-md"
            >
              {burst.text}
            </span>
          )}

          <CuteOwlSvg
            size={48}
            hopping={hopping}
            happy={happy}
            className="w-10 h-10 sm:w-12 sm:h-12"
          />

          {/* Tiny unread/saved dot */}
          {!open && (
            <span
              aria-hidden="true"
              className="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full bg-[var(--orange)] border-2 border-[var(--surface)] absolute -top-0.5 -right-0.5"
            />
          )}
        </button>
      </div>
    </div>
  );
});
OwlFeedbackBot.displayName = 'OwlFeedbackBot';
