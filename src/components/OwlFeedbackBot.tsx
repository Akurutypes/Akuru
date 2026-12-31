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

const IDLE_MINIMIZE_MS = 5000;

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
  4: 'Toot! 4 stars makes my big ears flap! Any little tweak you want?',
  5: 'TOOT-TOOT! 5 stars!! You just made this little tusker’s whole day! ✨',
};

const CHIRPS = ['Toot! 🐘', '✨', '❤️', 'Nice!', 'Yay!'];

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
    ? `Akuru Tusker ${kindLabel} (${entry.rating}/5 stars)`
    : `Akuru Tusker ${kindLabel}`;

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
        from_name: 'Akuru Tusker',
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

interface CuteTuskerSvgProps {
  className?: string;
  size?: number;
  hopping?: boolean;
  happy?: boolean;
}

const CuteTuskerSvg: React.FC<CuteTuskerSvgProps> = ({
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
    {/* Soft ground shadow */}
    <ellipse cx="32" cy="57.5" rx="15" ry="3.2" fill="rgba(0,0,0,0.22)" />

    {/* Big floppy ears */}
    <path
      d="M20.5 19.5C9.5 14 4.5 23.5 7 34.5C9 42.5 16.5 41.5 21 35Z"
      fill="#768599"
      stroke="#4b5869"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M43.5 19.5C54.5 14 59.5 23.5 57 34.5C55 42.5 47.5 41.5 43 35Z"
      fill="#768599"
      stroke="#4b5869"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    {/* Soft rosy inner ears */}
    <path
      d="M18.2 22.8C11.8 19.5 9.2 25.5 10.8 32.5C12 37 16 36.2 19 32Z"
      fill="#edb2b8"
      opacity="0.72"
    />
    <path
      d="M45.8 22.8C52.2 19.5 54.8 25.5 53.2 32.5C52 37 48 36.2 45 32Z"
      fill="#edb2b8"
      opacity="0.72"
    />

    {/* Cute chubby feet */}
    <ellipse cx="23.5" cy="51.8" rx="6" ry="4.4" fill="#7c8b9e" stroke="#4b5869" strokeWidth="1.3" />
    <ellipse cx="40.5" cy="51.8" rx="6" ry="4.4" fill="#7c8b9e" stroke="#4b5869" strokeWidth="1.3" />
    {/* Little ivory toenails */}
    <path d="M20.2 54.2C20.2 52.8 21.8 52.8 21.8 54.2" stroke="#f7f3e8" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M23.5 54.5C23.5 53.1 25.1 53.1 25.1 54.5" stroke="#f7f3e8" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M38.9 54.5C38.9 53.1 40.5 53.1 40.5 54.5" stroke="#f7f3e8" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M42.2 54.2C42.2 52.8 43.8 52.8 43.8 54.2" stroke="#f7f3e8" strokeWidth="1.7" strokeLinecap="round" />

    {/* Plump rounded body / head */}
    <ellipse cx="32" cy="33.5" rx="17.5" ry="18.2" fill="#8b9ab0" stroke="#4b5869" strokeWidth="1.4" />
    {/* Subtle forehead highlight */}
    <ellipse cx="32" cy="21" rx="9" ry="4.5" fill="#a2b1c4" opacity="0.5" />

    {/* Tiny hair tuft on top */}
    <path
      d="M29.8 15.8C29.5 13 31 11.2 32.2 11M32 15.6C32.4 12.8 34 11.8 35.4 12.2"
      stroke="#4b5869"
      strokeWidth="1.4"
      strokeLinecap="round"
    />

    {/* Cute tiny Sri Lankan golden-coral forehead dot */}
    <circle cx="32" cy="20.2" r="2.1" fill="#f59e0b" />
    <circle cx="32" cy="20.2" r="0.9" fill="#fef3c7" />

    {/* Rosy cheeks */}
    <ellipse cx="19" cy="33.6" rx="3" ry="1.6" fill="#f49292" opacity="0.65" />
    <ellipse cx="45" cy="33.6" rx="3" ry="1.6" fill="#f49292" opacity="0.65" />

    {/* Expressive eyes (happy arcs or sparkling round) */}
    {happy ? (
      <>
        <path
          d="M21 28.4C22.2 24.8 26.8 24.8 28 28.4"
          stroke="#1c2330"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M36 28.4C37.2 24.8 41.8 24.8 43 28.4"
          stroke="#1c2330"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </>
    ) : (
      <>
        <g>
          <circle cx="24.5" cy="27.6" r="3.9" fill="#1c2330" />
          <circle cx="25.9" cy="26.2" r="1.4" fill="#ffffff" />
          <circle cx="23.2" cy="29" r="0.6" fill="#ffffff" opacity="0.85" />
        </g>
        <g>
          <circle cx="39.5" cy="27.6" r="3.9" fill="#1c2330" />
          <circle cx="40.9" cy="26.2" r="1.4" fill="#ffffff" />
          <circle cx="38.2" cy="29" r="0.6" fill="#ffffff" opacity="0.85" />
        </g>
      </>
    )}

    {/* Big cute curved ivory tusks! */}
    <path
      d="M26.2 35.5C20.5 39.2 14.5 41.8 9.2 38.4C8.3 37.8 7.6 38.8 8.3 40C11.4 45.8 20.6 46.8 27.6 41.2Z"
      fill="#fffdf5"
      stroke="#cbbca3"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M37.8 35.5C43.5 39.2 49.5 41.8 54.8 38.4C55.7 37.8 56.4 38.8 55.7 40C52.6 45.8 43.4 46.8 36.4 41.2Z"
      fill="#fffdf5"
      stroke="#cbbca3"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    {/* Crisp inner tusk gleam */}
    <path
      d="M24.2 39.5C19.2 42.4 14 42.8 10.6 40.3"
      stroke="#ffffff"
      strokeWidth="1.3"
      strokeLinecap="round"
      opacity="0.9"
    />
    <path
      d="M39.8 39.5C44.8 42.4 50 42.8 53.4 40.3"
      stroke="#ffffff"
      strokeWidth="1.3"
      strokeLinecap="round"
      opacity="0.9"
    />

    {/* Cute happy curling trunk */}
    <path
      d="M26.6 32.5C26.2 39 26.8 46.2 29.8 49.5C32.5 52.3 37.2 51.2 38.2 47.4C38.8 45.1 37.2 43.6 35.5 44.2C34.2 44.7 34.4 46.6 35.4 46.8C34.5 47.8 32.8 47.6 32.4 46.1C31.7 43.4 35.4 40.6 36.2 32.5"
      fill="#8b9ab0"
      stroke="#4b5869"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Little trunk creases */}
    <path d="M28.6 37.2C30.4 38 33.4 38 34.8 37.1" stroke="#5b6a7d" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M28.6 41.2C30.2 42 32.6 41.9 33.9 41.2" stroke="#5b6a7d" strokeWidth="1.2" strokeLinecap="round" />
    {/* Cute tiny pink trunk tip smile */}
    <circle cx="36.2" cy="45.8" r="0.9" fill="#4b5869" />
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
      text: "Toot toot! I'm Akuru Tusker. Tap an option below to rate Akuru, share an idea, or send feedback straight to Madhuka.",
    },
  ]);
  const [savedList, setSavedList] = useState<SavedFeedbackEntry[]>(() => loadSavedFeedback());

  // Playful tusker animations & 5s auto-minimize to side edge
  const [hopping, setHopping] = useState(false);
  const [happy, setHappy] = useState(false);
  const [burst, setBurst] = useState<{ id: number; text: string } | null>(null);
  const [showPeekBubble, setShowPeekBubble] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [mobileTyping, setMobileTyping] = useState(false);

  const hopTimerRef = useRef<number | null>(null);
  const happyTimerRef = useRef<number | null>(null);
  const burstTimerRef = useRef<number | null>(null);
  const autoMenuTimerRef = useRef<number | null>(null);
  const idleMinimizeTimerRef = useRef<number | null>(null);
  const burstIdRef = useRef(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      if (!open && !minimized) setShowPeekBubble(true);
    }, 1200);
    const hideT = window.setTimeout(() => setShowPeekBubble(false), IDLE_MINIMIZE_MS - 300);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(hideT);
    };
  }, []);

  // Automatically tuck the tusker smoothly to the right edge after 5s idle when closed
  useEffect(() => {
    if (idleMinimizeTimerRef.current) {
      window.clearTimeout(idleMinimizeTimerRef.current);
      idleMinimizeTimerRef.current = null;
    }
    if (open || hovered || minimized) return;
    idleMinimizeTimerRef.current = window.setTimeout(() => {
      setShowPeekBubble(false);
      setMinimized(true);
    }, IDLE_MINIMIZE_MS);
    return () => {
      if (idleMinimizeTimerRef.current) {
        window.clearTimeout(idleMinimizeTimerRef.current);
        idleMinimizeTimerRef.current = null;
      }
    };
  }, [open, hovered, minimized]);

  // Minimize & close immediately when user clicks/taps outside the Tusker widget or presses Escape
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target || rootRef.current?.contains(target)) return;
      setHovered(false);
      setShowPeekBubble(false);
      setOpen(false);
      setMinimized(true);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHovered(false);
        setShowPeekBubble(false);
        setOpen(false);
        setMinimized(true);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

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
      if (idleMinimizeTimerRef.current) window.clearTimeout(idleMinimizeTimerRef.current);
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
    setMinimized(false);
    setHovered(false);
    setShowPeekBubble(false);
    triggerOwlReaction(open ? 'Bye! 🐘' : 'Toot! 🐘', 900);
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
            ? 'Toot toot! Your rating was sent straight to Madhuka. Anything else to share?'
            : 'Toot toot! Sent straight to Madhuka’s inbox. Anything else to share?',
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
    triggerOwlReaction('Toot! 🐘', 700);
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
      ref={rootRef}
      className={`fixed right-3 sm:right-5 z-55 flex flex-col items-end gap-3 transition-[opacity,transform] duration-200 will-change-[transform,opacity] ${positionClass} ${
        hideForMobileTyping ? 'opacity-0 scale-75 pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Chat Card */}
      {open && (
        <div
          role="dialog"
          aria-label="Akuru Tusker feedback chat"
          className="owl-chat-enter w-[calc(100vw-24px)] max-w-[356px] max-h-[min(520px,74dvh)] rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-[var(--border)] bg-[var(--surface-soft)]/70 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => triggerOwlReaction(undefined, 1100)}
              title="Tap Akuru Tusker!"
              className="flex items-center gap-2.5 text-left cursor-pointer group min-w-0"
            >
              <div className="w-10 h-10 rounded-full bg-[var(--surface)] border border-[var(--border-strong)] flex items-center justify-center shrink-0 overflow-visible group-hover:border-[var(--orange)] transition-colors">
                <CuteTuskerSvg size={38} hopping={hopping} happy={happy} />
              </div>
              <div className="min-w-0">
                <div className="font-brand text-[15px] font-bold text-[var(--text)] leading-tight">
                  Akuru Tusker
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
                onClick={() => {
                  setHovered(false);
                  setOpen(false);
                }}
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

      {/* Floating Tusker Trigger Button (auto-tucks smoothly to side edge after 5s idle) */}
      <div
        className="relative flex items-center gap-2.5"
        onMouseEnter={() => {
          setHovered(true);
          setMinimized(false);
        }}
        onMouseLeave={() => {
          setHovered(false);
        }}
      >
        {!open && showPeekBubble && !minimized && (
          <button
            type="button"
            onClick={handleToggleOpen}
            className="owl-msg-enter hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--text)] cursor-pointer hover:bg-[var(--surface-soft)] transition-colors whitespace-nowrap"
          >
            <span>Rate or share ideas!</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleToggleOpen}
          onFocus={() => {
            setHovered(true);
            setMinimized(false);
          }}
          onBlur={() => setHovered(false)}
          aria-expanded={open}
          aria-label={open ? 'Close Akuru Tusker feedback chat' : 'Open Akuru Tusker feedback chat'}
          title="Rate Akuru or share ideas"
          className={`owl-trigger relative w-[52px] h-[52px] sm:w-[58px] sm:h-[58px] rounded-full border border-[var(--border-strong)] bg-[var(--surface)] flex items-center justify-center cursor-pointer transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.2,0,0,1)] active:scale-95 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
            minimized && !open
              ? 'translate-x-[34px] sm:translate-x-[44px] opacity-85 hover:opacity-100'
              : 'translate-x-0 opacity-100 hover:scale-105'
          }`}
        >
          {/* Floating toot/sparkle burst on click */}
          {burst && (
            <span
              key={burst.id}
              className="owl-burst absolute -top-2 left-1/2 pointer-events-none rounded-md bg-[#303134] border border-[#3c4043] px-2 py-0.5 text-[11px] font-medium text-[#e8eaed] whitespace-nowrap"
            >
              {burst.text}
            </span>
          )}

          <CuteTuskerSvg
            size={48}
            hopping={hopping}
            happy={happy}
            className="w-10 h-10 sm:w-12 sm:h-12"
          />

          {/* Tiny unread/saved dot (hidden when tucked to side) */}
          {!open && !minimized && (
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
