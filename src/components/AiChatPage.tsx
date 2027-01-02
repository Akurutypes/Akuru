import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  AudioLines,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  CornerDownRight,
  Download,
  FileText,
  Globe,
  HardDrive,
  Image as ImageIcon,
  ImagePlus,
  LogOut,
  MapPin,
  Menu,
  Mic,
  MicOff,
  Moon,
  Music,
  PanelLeft,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Share,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  SquarePen,
  Sun,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  AI_IMAGE_QUALITIES,
  AI_IMAGE_SIZES,
  AI_MAX_ATTACHMENTS,
  AI_MAX_MESSAGE_CHARS,
  type AiImageAspectRatio,
  type AiImageQuality,
} from '../config/aiConfig';
import type { Theme } from '../types';
import {
  type AiAttachment,
  type AiChatThread,
  type AiMessage,
  createAiThread,
  deriveAiTitle,
  formatFileSize,
  isAiWorkerConfigured,
  loadAiThreads,
  processSelectedFile,
  saveAiThreads,
  sendAiFeedback,
  streamAiReply,
  transcribeAudioClip,
} from '../utils/aiChatClient';
import {
  AiImageLimitError,
  type AiImagePrefs,
  type AiImageQuota,
  fetchServerImageQuota,
  formatResetCountdown,
  generateAiImage,
  loadImagePrefs,
  loadLocalImageQuota,
  saveImagePrefs,
} from '../utils/aiImageClient';
import {
  type AkuruPermissionSnapshot,
  readPermissionSnapshot,
  requestMicrophonePermission,
  requestPersistentBrowserStorage,
} from '../utils/aiPermissions';
import { SafeMarkdown, formatSourceDomain } from '../utils/safeMarkdown';
import { copyToClipboard } from '../utils/storage';
import {
  type AiMemoryState,
  buildMemoryPayload,
  detectExplicitMemory,
  loadAiMemory,
  saveAiMemory,
} from '../utils/aiMemory';
import {
  type AiSavedLocation,
  buildLocationPayload,
  clearSavedLocation,
  isGeolocationSupported,
  loadSavedLocation,
  promptBenefitsFromLocation,
  requestBrowserLocation,
} from '../utils/aiLocation';
import {
  type AuthUser,
  clearCachedAccessToken,
  describeGoogleAuthError,
  getAccessToken,
  googleLogout,
  googleSignIn,
  initAuth,
} from '../utils/googleAuth';
import {
  DRIVE_PREFS_FILENAME,
  DriveAuthExpiredError,
  type DriveFileMeta,
  deletePreferencesFromDrive,
  findPreferencesFile,
  loadPreferencesFromDrive,
  savePreferencesToDrive,
} from '../utils/googleDrivePrefs';
import { GoogleSignInButton } from './GoogleSignInButton';
import { AspectRatioIcon } from './AspectRatioIcon';
import {
  ImageStudioModal,
  type StudioImagePayload,
  type StudioThumbnailItem,
} from './ImageStudioModal';
import { VoiceChatModal, unlockBrowserSpeech } from './VoiceChatModal';

interface AiChatPageProps {
  theme: Theme;
  onToggleTheme: () => void;
  onBackToConverter: () => void;
  onNotify: (msg: string) => void;
}

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onaudiostart: (() => void) | null;
  onresult: ((e: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SpeechRecognitionResultEventLike = {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
};

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function buildTextWithFileContext(prompt: string, files: AiAttachment[]): string {
  const textFiles = files.filter((f) => f.kind === 'file' && f.textContent);
  if (textFiles.length === 0) return prompt;
  const sections = textFiles.map(
    (f) => `Attached file: ${f.name}\n\`\`\`\n${f.textContent}\n\`\`\``
  );
  const head = prompt.trim() || 'Please read and summarize the attached file(s).';
  return `${head}\n\n${sections.join('\n\n')}`;
}

function stripMarkdownForSpeech(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_>#~-]+/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function userAskedForFullLinks(prompt?: string): boolean {
  if (!prompt) return false;
  return /\b(full\s+(link|url|links|urls)|exact\s+(link|url|links|urls)|readable\s+(link|url)|raw\s+(link|url)|show\s+(the\s+)?(link|url|links|urls)|give\s+me\s+(the\s+)?(link|url|links|urls)|send\s+(the\s+)?(link|url|links|urls)|direct\s+link)\b/i.test(
    prompt
  );
}

const THINKING_PHRASES = ['Thinking…', 'Checking details…', 'Writing answer…'];

const AkuruThinkingIndicator: React.FC<{ startedAt: number; labelOverride?: string }> = ({
  startedAt,
  labelOverride,
}) => {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const start = startedAt || Date.now();
    const tick = () => setElapsedMs(Math.max(0, Date.now() - start));
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [startedAt]);

  const phraseIndex = elapsedMs < 2000 ? 0 : elapsedMs < 5500 ? 1 : 2;
  const seconds = (elapsedMs / 1000).toFixed(1);

  return (
    <div
      className="inline-flex items-center gap-2.5 py-1.5 select-none"
      role="status"
      aria-live="polite"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="shrink-0 text-[var(--accent)]"
      >
        <circle
          cx="12"
          cy="12"
          r="9.5"
          stroke="currentColor"
          strokeOpacity="0.2"
          strokeWidth="1.6"
        />
        <g className="akuru-think-ring-outer">
          <path
            d="M12 2.5A9.5 9.5 0 0 1 20.6 8"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </g>
        <g className="akuru-think-ring-inner">
          <path
            d="M12 18A6 6 0 0 1 6.5 9.8"
            stroke="currentColor"
            strokeOpacity="0.65"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>
        <circle cx="12" cy="12" r="2.4" fill="currentColor" className="akuru-think-core" />
      </svg>
      <span className="akuru-think-shimmer text-[14px] font-medium tracking-[0.01em]">
        {labelOverride || THINKING_PHRASES[phraseIndex]}
      </span>
      <span className="font-mono-tabular text-[11.5px] text-[var(--text-muted)]">{seconds}s</span>
    </div>
  );
};

interface ChatMessageItemProps {
  msg: AiMessage;
  prevUserPrompt?: string;
  showSuggestions?: boolean;
  isLast: boolean;
  isGenerating: boolean;
  isCopied: boolean;
  isSpeaking: boolean;
  onCopy: (msg: AiMessage) => void;
  onFeedback: (msg: AiMessage, rating: 'up' | 'down', topic?: string) => void;
  onShare: (msg: AiMessage) => void;
  onToggleSpeak: (msg: AiMessage) => void;
  onRegenerate: () => void;
  onSuggestionClick: (suggestion: string) => void;
  onOpenImageStudio: (payload: StudioImagePayload) => void;
}

const VALID_STUDIO_RATIOS = new Set<AiImageAspectRatio>(['1:1', '16:9', '9:16', '4:3', '3:4']);

const ChatMessageItem = React.memo<ChatMessageItemProps>(
  ({
    msg,
    prevUserPrompt,
    showSuggestions = false,
    isLast,
    isGenerating,
    isCopied,
    isSpeaking,
    onCopy,
    onFeedback,
    onShare,
    onToggleSpeak,
    onRegenerate,
    onSuggestionClick,
    onOpenImageStudio,
  }) => {
    if (msg.role === 'user') {
      const isShortSingleLine = !msg.content.includes('\n') && msg.content.length <= 42;
      return (
        <div className="akuru-msg-contain flex flex-col items-end gap-2">
          {msg.attachments && msg.attachments.length > 0 && (
            <div className="flex flex-wrap justify-end gap-2 max-w-[85%]">
              {msg.attachments.map((att) =>
                att.kind === 'image' && att.previewUrl ? (
                  <img
                    key={att.id}
                    src={att.previewUrl}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className="max-w-[220px] max-h-[180px] rounded-2xl border border-[var(--border)] object-cover"
                  />
                ) : (
                  <div
                    key={att.id}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[12px] text-[var(--text)] inline-flex items-center gap-1.5"
                  >
                    {att.kind === 'audio' ? (
                      <Music className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    )}
                    <span className="truncate max-w-[160px]">{att.name}</span>
                  </div>
                )
              )}
            </div>
          )}
          <div
            className={`max-w-[84%] sm:max-w-[72%] bg-[var(--accent-soft)] text-[var(--text)] px-4.5 py-2.5 text-[15px] leading-relaxed font-mixed whitespace-pre-wrap break-words ${
              isShortSingleLine ? 'rounded-full' : 'rounded-3xl'
            }`}
          >
            {msg.content}
          </div>
        </div>
      );
    }

    const showThinking = isGenerating && isLast && !msg.content && !msg.generatedImage;
    const isImagePending = Boolean(isGenerating && isLast && !msg.generatedImage && msg.content === '__IMAGE_PENDING__');
    const isMsgStreaming = Boolean(isGenerating && isLast);
    const showFullUrls = userAskedForFullLinks(prevUserPrompt);

    const handleDownloadGenerated = (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!msg.generatedImage) return;
      const a = document.createElement('a');
      a.href = msg.generatedImage.dataUrl;
      a.download = `akuru-ai-image-${msg.createdAt}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    };

    const handleShareGenerated = async (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!msg.generatedImage) return;
      try {
        if (navigator.share) {
          const blob = await fetch(msg.generatedImage.dataUrl).then((r) => r.blob());
          const file = new File([blob], 'akuru-ai-image.png', { type: blob.type || 'image/png' });
          if (navigator.canShare?.({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: 'Akuru AI Image',
              text: msg.generatedImage.prompt,
            });
            return;
          }
        }
      } catch {
        // User cancelled or share unavailable; fall back to copying prompt
      }
      void onCopy({ ...msg, content: msg.generatedImage.prompt });
    };

    const openStudio = () => {
      const gi = msg.generatedImage;
      if (!gi) return;
      const ratio: AiImageAspectRatio = VALID_STUDIO_RATIOS.has(
        gi.aspectRatio as AiImageAspectRatio
      )
        ? (gi.aspectRatio as AiImageAspectRatio)
        : '1:1';
      onOpenImageStudio({
        messageId: msg.id,
        dataUrl: gi.dataUrl,
        prompt: gi.prompt,
        aspectRatio: ratio,
        quality: gi.quality,
      });
    };

    return (
      <div className="akuru-msg-contain flex flex-col gap-2 items-start">
        <div className="w-full min-w-0">
          {showThinking || isImagePending ? (
            <AkuruThinkingIndicator
              startedAt={msg.createdAt}
              labelOverride={isImagePending ? 'Creating image…' : undefined}
            />
          ) : msg.generatedImage ? (
            <div className="flex flex-col gap-2 max-w-[460px]">
              <div
                role="button"
                tabIndex={0}
                onClick={openStudio}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openStudio();
                  }
                }}
                title="Click to open full-size editor"
                aria-label="Open generated image in full-size studio"
                className="group relative rounded-2xl overflow-hidden bg-[var(--surface-soft)] cursor-default border border-[var(--border)]/60"
              >
                <img
                  src={msg.generatedImage.dataUrl}
                  alt={msg.generatedImage.prompt}
                  className="w-full h-auto block object-contain"
                />

                {/* Bottom-left frosted Edit pill (matching reference) */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openStudio();
                  }}
                  aria-label="Edit image"
                  className="absolute left-3 bottom-3 h-8 px-3.5 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md text-white text-[12.5px] font-medium inline-flex items-center justify-center cursor-pointer transition-colors"
                >
                  Edit
                </button>

                {/* Bottom-right frosted Share & Download buttons */}
                <div className="absolute right-3 bottom-3 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleDownloadGenerated}
                    title="Download image"
                    aria-label="Download image"
                    className="w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md text-white inline-flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => void handleShareGenerated(e)}
                    title="Share image"
                    aria-label="Share image"
                    className="w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md text-white inline-flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Share className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              {msg.content && (
                <p className="text-[13.5px] text-[var(--text-muted)]">{msg.content}</p>
              )}
            </div>
          ) : msg.limitReached ? (
            <div className="rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-soft)]/60 px-4 py-3 text-[13.5px] text-[var(--text)] flex items-start gap-2.5 max-w-[540px]">
              <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="font-semibold text-[13.5px] mb-0.5">Daily image limit reached</div>
                <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">{msg.content}</p>
              </div>
            </div>
          ) : msg.error ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 py-3 text-[13.5px]">
              <SafeMarkdown content={msg.content} showFullUrls={showFullUrls} isStreaming={isMsgStreaming} />
            </div>
          ) : (
            <SafeMarkdown content={msg.content} showFullUrls={showFullUrls} isStreaming={isMsgStreaming} />
          )}
        </div>

        {!showThinking && msg.sources && msg.sources.length > 0 && (
          <div className="pt-0.5 flex flex-wrap items-center gap-1.5 max-w-full">
            {msg.sources.map((src, i) => {
              const domain = formatSourceDomain(src.url);
              return (
                <a
                  key={src.url}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={showFullUrls ? src.url : `${src.title} — ${domain}`}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-soft)] hover:border-[var(--border-strong)] hover:text-[var(--text)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)] transition-colors max-w-[190px]"
                >
                  <Globe className="w-3 h-3 shrink-0 opacity-70" />
                  <span className="truncate">{showFullUrls ? src.url : domain}</span>
                  <span className="font-mono-tabular text-[10px] opacity-55 shrink-0">
                    {i + 1}
                  </span>
                </a>
              );
            })}
          </div>
        )}

        {/* Minimal icon-only action row matching modern conversational chat UI */}
        {!showThinking && !isImagePending && !msg.generatedImage && !msg.limitReached && msg.content && (
          <div className="flex items-center gap-0.5 -ml-1.5 pt-0.5 text-[var(--text-muted)]">
            <button
              type="button"
              onClick={() => onCopy(msg)}
              title={isCopied ? 'Copied' : 'Copy'}
              aria-label="Copy reply"
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center hover:text-[var(--text)] hover:bg-[var(--surface-soft)] cursor-pointer transition-colors"
            >
              {isCopied ? (
                <Check className="w-[15px] h-[15px] text-[var(--emerald)]" />
              ) : (
                <Copy className="w-[15px] h-[15px]" />
              )}
            </button>

            {!msg.error && (
              <>
                <button
                  type="button"
                  onClick={() => onFeedback(msg, 'up', prevUserPrompt)}
                  title="Good response"
                  aria-label="Good response"
                  className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
                    msg.feedback === 'up'
                      ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'hover:text-[var(--text)] hover:bg-[var(--surface-soft)]'
                  }`}
                >
                  <ThumbsUp className="w-[15px] h-[15px]" />
                </button>
                <button
                  type="button"
                  onClick={() => onFeedback(msg, 'down', prevUserPrompt)}
                  title="Bad response"
                  aria-label="Bad response"
                  className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
                    msg.feedback === 'down'
                      ? 'text-[var(--coral)] bg-[var(--surface-soft)]'
                      : 'hover:text-[var(--text)] hover:bg-[var(--surface-soft)]'
                  }`}
                >
                  <ThumbsDown className="w-[15px] h-[15px]" />
                </button>
                <button
                  type="button"
                  onClick={() => onShare(msg)}
                  title="Share reply"
                  aria-label="Share reply"
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center hover:text-[var(--text)] hover:bg-[var(--surface-soft)] cursor-pointer transition-colors"
                >
                  <Share className="w-[15px] h-[15px]" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => onToggleSpeak(msg)}
              title={isSpeaking ? 'Stop reading' : 'Read aloud'}
              aria-label={isSpeaking ? 'Stop reading' : 'Read aloud'}
              className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
                isSpeaking
                  ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'hover:text-[var(--text)] hover:bg-[var(--surface-soft)]'
              }`}
            >
              {isSpeaking ? (
                <Square className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Volume2 className="w-[15px] h-[15px]" />
              )}
            </button>

            {isLast && !isGenerating && (
              <button
                type="button"
                onClick={onRegenerate}
                title="Try again"
                aria-label="Retry reply"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center hover:text-[var(--text)] hover:bg-[var(--surface-soft)] cursor-pointer transition-colors"
              >
                <RotateCcw className="w-[15px] h-[15px]" />
              </button>
            )}
          </div>
        )}

        {isLast &&
          showSuggestions &&
          !isGenerating &&
          !msg.error &&
          msg.suggestions &&
          msg.suggestions.length > 0 && (
            <div className="pt-2 w-full max-w-[620px] flex flex-col gap-1.5">
              {msg.suggestions.slice(0, 2).map((item, sIdx) => {
                const label = typeof item === 'string' ? item : item.label;
                const promptToSend = typeof item === 'string' ? item : item.prompt;
                return (
                  <button
                    key={`${sIdx}-${label}`}
                    type="button"
                    onClick={() => onSuggestionClick(promptToSend)}
                    className="w-full text-left rounded-xl border border-[var(--border)] bg-transparent hover:bg-[var(--surface-soft)] hover:border-[var(--border-strong)] px-3.5 py-2 text-[13.5px] font-mixed text-[var(--text)] inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <CornerDownRight className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    <span className="leading-snug">{label}</span>
                  </button>
                );
              })}
            </div>
          )}
      </div>
    );
  }
);

ChatMessageItem.displayName = 'ChatMessageItem';

export const AiChatPage: React.FC<AiChatPageProps> = ({
  theme,
  onToggleTheme,
  onBackToConverter,
  onNotify,
}) => {
  const initialThreadsRef = useRef<AiChatThread[] | null>(null);
  if (initialThreadsRef.current === null) {
    const stored = loadAiThreads();
    initialThreadsRef.current = stored.length > 0 ? stored : [createAiThread()];
  }

  const [threads, setThreads] = useState<AiChatThread[]>(initialThreadsRef.current);
  const [activeId, setActiveId] = useState<string>(initialThreadsRef.current[0].id);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [memory, setMemory] = useState<AiMemoryState>(() => loadAiMemory());
  const [savedLocation, setSavedLocation] = useState<AiSavedLocation | null>(() =>
    loadSavedLocation()
  );
  const [isLocating, setIsLocating] = useState(false);
  const [showLocationHint, setShowLocationHint] = useState(false);
  const [locationHintDismissed, setLocationHintDismissed] = useState(false);

  // Mobile drawer + desktop collapsible sidebar
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<AiAttachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const [isListening, setIsListening] = useState(false);
  const [isRecordingFallback, setIsRecordingFallback] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [speechLang, setSpeechLang] = useState<'en-US' | 'si-LK'>('en-US');
  const [interimSpeech, setInterimSpeech] = useState('');
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [voiceChatOpen, setVoiceChatOpen] = useState(false);

  // Image generation mode, minimizable controls, studio editor & per-user daily quota
  const [imageMode, setImageMode] = useState(false);
  const [imagePrefs, setImagePrefs] = useState<AiImagePrefs>(() => loadImagePrefs());
  const [imageQuota, setImageQuota] = useState<AiImageQuota>(() => loadLocalImageQuota());
  const [studioImage, setStudioImage] = useState<StudioImagePayload | null>(null);

  // Permissions dialog state
  const [permissionsOpen, setPermissionsOpen] = useState(false);
  const [permSnapshot, setPermSnapshot] = useState<AkuruPermissionSnapshot | null>(null);
  const [permBusy, setPermBusy] = useState(false);

  // Google Sign-In & Drive personal preferences state (access token stays strictly in memory)
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [isAuthSigningIn, setIsAuthSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [sidebarAccountMenuOpen, setSidebarAccountMenuOpen] = useState(false);
  const [driveFileMeta, setDriveFileMeta] = useState<DriveFileMeta | null>(null);
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveConfirm, setDriveConfirm] = useState<'save' | 'delete' | null>(null);

  const scrollContainerRef = useRef<HTMLElement | null>(null);
  const stickToBottomRef = useRef(true);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const attachMenuRef = useRef<HTMLDivElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const sidebarAccountMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileSidebarAccountMenuRef = useRef<HTMLDivElement | null>(null);
  const imageMenuRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const clearTimerRef = useRef<number | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const tokenTimerRef = useRef<number | null>(null);
  const lastTokenFlushRef = useRef<number>(0);
  const pendingTokenRef = useRef<{ threadId: string; assistantId: string; text: string } | null>(
    null
  );
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const interimRef = useRef('');
  const speechStartAtRef = useRef<number>(0);
  const speechGotTextRef = useRef<boolean>(false);
  const lastFinalSegmentRef = useRef<string>('');
  const speechWatchdogRef = useRef<number | null>(null);
  const preferMicRecorderRef = useRef<boolean>(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordCancelRef = useRef(false);
  const threadsRef = useRef(threads);
  threadsRef.current = threads;
  const memoryRef = useRef(memory);
  memoryRef.current = memory;
  const locationRef = useRef(savedLocation);
  locationRef.current = savedLocation;

  const workerReady = isAiWorkerConfigured();
  const activeThread = threads.find((t) => t.id === activeId) || threads[0];

  useEffect(() => {
    saveAiMemory(memory);
  }, [memory]);

  useEffect(() => {
    saveImagePrefs(imagePrefs);
  }, [imagePrefs]);

  useEffect(() => {
    const unsubscribe = initAuth((signedInUser) => {
      setAuthUser(signedInUser);
      if (signedInUser) {
        setAuthNotice(null);
      } else {
        setDriveFileMeta(null);
        setSidebarAccountMenuOpen(false);
        setAccountMenuOpen(false);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!accountMenuOpen && !sidebarAccountMenuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (accountMenuOpen && !accountMenuRef.current?.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
      if (
        sidebarAccountMenuOpen &&
        !sidebarAccountMenuRef.current?.contains(e.target as Node) &&
        !mobileSidebarAccountMenuRef.current?.contains(e.target as Node)
      ) {
        setSidebarAccountMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [accountMenuOpen, sidebarAccountMenuOpen]);

  useEffect(() => {
    if (!imageMode || imagePrefs.minimized) return;
    const onDown = (e: PointerEvent) => {
      if (!imageMenuRef.current?.contains(e.target as Node)) {
        setImagePrefs((prev) => ({ ...prev, minimized: true }));
      }
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [imageMode, imagePrefs.minimized]);

  useEffect(() => {
    let active = true;
    void fetchServerImageQuota(authUser?.uid).then((q) => {
      if (active) setImageQuota(q);
    });
    return () => {
      active = false;
    };
  }, [authUser?.uid]);

  useEffect(() => {
    if (!permissionsOpen) return;
    let active = true;
    void readPermissionSnapshot().then((snap) => {
      if (active) setPermSnapshot(snap);
    });
    return () => {
      active = false;
    };
  }, [permissionsOpen, savedLocation]);

  useEffect(() => {
    if (!activeId && threads[0]) setActiveId(threads[0].id);
  }, [activeId, threads]);

  useEffect(() => {
    if (isGenerating) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveAiThreads(threads);
      saveTimerRef.current = null;
    }, 350);
  }, [threads, isGenerating]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      recognitionRef.current?.abort();
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
      if (tokenTimerRef.current !== null) window.clearTimeout(tokenTimerRef.current);
      if (speechWatchdogRef.current !== null) window.clearTimeout(speechWatchdogRef.current);
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveAiThreads(threadsRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!attachMenuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!attachMenuRef.current?.contains(e.target as Node)) {
        setAttachMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [attachMenuOpen]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [input]);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  }, []);

  const scrollToBottomIfPinned = useCallback(() => {
    if (!stickToBottomRef.current) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, []);

  const lastMsgContentLen =
    activeThread?.messages[activeThread.messages.length - 1]?.content.length || 0;
  useEffect(() => {
    scrollToBottomIfPinned();
  }, [activeThread?.messages.length, lastMsgContentLen, scrollToBottomIfPinned]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (driveConfirm) setDriveConfirm(null);
        else if (permissionsOpen) setPermissionsOpen(false);
        else if (imageMode && !imagePrefs.minimized)
          setImagePrefs((prev) => ({ ...prev, minimized: true }));
        else if (accountMenuOpen) setAccountMenuOpen(false);
        else if (attachMenuOpen) setAttachMenuOpen(false);
        else if (drawerOpen && !editingId) setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    accountMenuOpen,
    attachMenuOpen,
    drawerOpen,
    driveConfirm,
    editingId,
    imageMode,
    imagePrefs.minimized,
    permissionsOpen,
  ]);

  const flushPendingToken = useCallback(() => {
    if (tokenTimerRef.current !== null) {
      window.clearTimeout(tokenTimerRef.current);
      tokenTimerRef.current = null;
    }
    lastTokenFlushRef.current = performance.now();
    const pending = pendingTokenRef.current;
    if (!pending) return;
    pendingTokenRef.current = null;
    setThreads((prev) =>
      prev.map((t) => {
        if (t.id !== pending.threadId) return t;
        return {
          ...t,
          updatedAt: Date.now(),
          messages: t.messages.map((m) =>
            m.id === pending.assistantId ? { ...m, content: pending.text } : m
          ),
        };
      })
    );
  }, []);

  const scheduleTokenUpdate = useCallback(
    (threadId: string, assistantId: string, text: string) => {
      pendingTokenRef.current = { threadId, assistantId, text };
      if (tokenTimerRef.current !== null) return;
      const elapsed = performance.now() - lastTokenFlushRef.current;
      const delay = elapsed >= 45 ? 0 : 45 - elapsed;
      tokenTimerRef.current = window.setTimeout(flushPendingToken, delay);
    },
    [flushPendingToken]
  );

  const stopGeneration = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    flushPendingToken();
    setIsGenerating(false);
  }, [flushPendingToken]);

  const stopMediaStream = useCallback(() => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    mediaRecorderRef.current = null;
    setRecordSeconds(0);
    setIsRecordingFallback(false);
  }, []);

  const appendDictatedText = useCallback((rawPiece: string) => {
    const piece = rawPiece.trim();
    if (!piece) return;
    setInput((prev) => {
      const base = prev.trimEnd();
      if (!base) return piece.slice(0, AI_MAX_MESSAGE_CHARS);
      if (base.toLowerCase().endsWith(piece.toLowerCase())) return prev;
      const sep = prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' ';
      return `${prev}${sep}${piece}`.slice(0, AI_MAX_MESSAGE_CHARS);
    });
  }, []);

  const stopListening = useCallback(
    (commitInterim = true) => {
      if (speechWatchdogRef.current !== null) {
        window.clearTimeout(speechWatchdogRef.current);
        speechWatchdogRef.current = null;
      }
      if (commitInterim && interimRef.current.trim()) {
        appendDictatedText(interimRef.current.trim());
      }
      interimRef.current = '';
      lastFinalSegmentRef.current = '';
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      if (rec) {
        rec.onaudiostart = null;
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        try {
          if (commitInterim) rec.stop();
          else rec.abort();
        } catch {
          // ignore
        }
      }
      setIsListening(false);
      setInterimSpeech('');
    },
    [appendDictatedText]
  );

  const cancelVoiceRecording = useCallback(() => {
    recordCancelRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        stopMediaStream();
      }
    } else {
      stopListening(false);
      stopMediaStream();
    }
  }, [stopListening, stopMediaStream]);

  const startMediaRecorderFallback = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      onNotify('Microphone is not supported in this browser');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      onNotify('Audio recording is not supported in this browser');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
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
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recordCancelRef.current = false;
      recordChunksRef.current = [];
      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      setRecordSeconds(0);
      setIsRecordingFallback(true);

      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const shouldCancel = recordCancelRef.current;
        const rawMime = recorder.mimeType || mimeType || 'audio/webm';
        const cleanMime = (rawMime.split(';')[0] || 'audio/webm').trim();
        const chunks = recordChunksRef.current;
        recordChunksRef.current = [];
        stopMediaStream();
        if (shouldCancel || chunks.length === 0) return;

        const blob = new Blob(chunks, { type: cleanMime });
        if (blob.size < 400) {
          onNotify('No audio captured — try speaking closer to the mic');
          return;
        }

        const reader = new FileReader();
        reader.onload = async () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          const commaIdx = dataUrl.indexOf(',');
          const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
          if (!b64) return;

          setIsTranscribing(true);
          try {
            const langCode = speechLang === 'si-LK' ? 'si' : 'en';
            const res = await transcribeAudioClip(b64, cleanMime, langCode);
            if (res.text) {
              appendDictatedText(res.text);
              textareaRef.current?.focus();
            } else if (res.unavailable) {
              const ext = cleanMime.includes('mp4')
                ? 'm4a'
                : cleanMime.includes('ogg')
                  ? 'ogg'
                  : 'webm';
              setAttachments((prev) => [
                ...prev.filter((a) => a.kind !== 'audio'),
                {
                  id: `voice-${Date.now()}`,
                  kind: 'audio',
                  name: `Voice message.${ext}`,
                  mimeType: cleanMime,
                  size: blob.size,
                  audioBase64: b64,
                },
              ]);
              onNotify('Voice clip attached — press Send');
            } else {
              onNotify('Could not understand audio — please try again');
            }
          } finally {
            setIsTranscribing(false);
          }
        };
        reader.readAsDataURL(blob);
      };

      recorder.start(150);
    } catch (err) {
      stopMediaStream();
      const name =
        err && typeof err === 'object' && 'name' in err ? String((err as { name: string }).name) : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
        onNotify('Microphone permission blocked — allow mic access in browser settings');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        onNotify('No microphone found on this device');
      } else {
        onNotify('Could not start microphone — check device permissions');
      }
    }
  }, [appendDictatedText, onNotify, speechLang, stopMediaStream]);

  const toggleVoiceInput = useCallback(() => {
    if (isTranscribing) return;

    if (isRecordingFallback) {
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        } else {
          stopMediaStream();
        }
      } catch {
        stopMediaStream();
      }
      return;
    }

    if (isListening) {
      stopListening(true);
      return;
    }

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      onNotify('Microphone requires a secure HTTPS connection');
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || preferMicRecorderRef.current) {
      void startMediaRecorderFallback();
      return;
    }

    const isMobileDevice =
      typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

    try {
      stopMediaStream();
      const rec = new Ctor();
      rec.lang = speechLang;
      rec.continuous = !isMobileDevice;
      rec.interimResults = true;
      interimRef.current = '';
      lastFinalSegmentRef.current = '';
      speechStartAtRef.current = Date.now();
      speechGotTextRef.current = false;
      let audioBound = false;

      if (speechWatchdogRef.current !== null) {
        window.clearTimeout(speechWatchdogRef.current);
      }
      speechWatchdogRef.current = window.setTimeout(() => {
        speechWatchdogRef.current = null;
        if (recognitionRef.current !== rec || audioBound || speechGotTextRef.current) return;
        stopListening(false);
        void startMediaRecorderFallback();
      }, 2400);

      rec.onaudiostart = () => {
        audioBound = true;
        if (speechWatchdogRef.current !== null) {
          window.clearTimeout(speechWatchdogRef.current);
          speechWatchdogRef.current = null;
        }
      };

      rec.onresult = (event) => {
        if (recognitionRef.current !== rec) return;
        audioBound = true;
        if (speechWatchdogRef.current !== null) {
          window.clearTimeout(speechWatchdogRef.current);
          speechWatchdogRef.current = null;
        }
        let finalText = '';
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) finalText += ` ${piece}`;
          else interim += piece;
        }
        const cleanFinal = finalText.trim();
        if (cleanFinal) {
          speechGotTextRef.current = true;
          if (cleanFinal.toLowerCase() !== lastFinalSegmentRef.current.toLowerCase()) {
            lastFinalSegmentRef.current = cleanFinal;
            appendDictatedText(cleanFinal);
          }
        }
        const cleanInterim = interim.trim();
        if (cleanInterim) speechGotTextRef.current = true;
        interimRef.current = cleanInterim;
        setInterimSpeech(cleanInterim);
      };

      rec.onerror = (e) => {
        if (recognitionRef.current !== rec) return;
        const code = e.error || '';
        if (code === 'not-allowed') {
          stopListening(false);
          onNotify('Microphone permission blocked — allow mic access in your browser');
          return;
        }
        if (code === 'audio-capture') {
          stopListening(false);
          onNotify('No microphone found on this device');
          return;
        }
        if (code === 'network' || code === 'service-not-allowed' || code === 'language-not-supported') {
          preferMicRecorderRef.current = true;
        }
        stopListening(true);
        void startMediaRecorderFallback();
      };

      rec.onend = () => {
        if (recognitionRef.current !== rec) return;
        if (speechWatchdogRef.current !== null) {
          window.clearTimeout(speechWatchdogRef.current);
          speechWatchdogRef.current = null;
        }
        if (interimRef.current.trim()) {
          appendDictatedText(interimRef.current.trim());
        }
        const quickSilentExit = !speechGotTextRef.current && !audioBound && Date.now() - speechStartAtRef.current < 1600;
        interimRef.current = '';
        lastFinalSegmentRef.current = '';
        recognitionRef.current = null;
        setIsListening(false);
        setInterimSpeech('');
        if (quickSilentExit) {
          void startMediaRecorderFallback();
        } else if (speechGotTextRef.current) {
          textareaRef.current?.focus();
        }
      };

      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      preferMicRecorderRef.current = true;
      stopListening(false);
      void startMediaRecorderFallback();
    }
  }, [
    appendDictatedText,
    isListening,
    isRecordingFallback,
    isTranscribing,
    onNotify,
    speechLang,
    startMediaRecorderFallback,
    stopListening,
    stopMediaStream,
  ]);

  const openSpeechMode = useCallback(() => {
    unlockBrowserSpeech();
    if (isGenerating) stopGeneration();
    if (isRecordingFallback) {
      recordCancelRef.current = true;
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        } else {
          stopMediaStream();
        }
      } catch {
        stopMediaStream();
      }
    }
    if (isListening) stopListening(false);
    setAttachMenuOpen(false);
    setSpeakingMsgId(null);
    setVoiceChatOpen(true);
  }, [
    isGenerating,
    isListening,
    isRecordingFallback,
    stopGeneration,
    stopListening,
    stopMediaStream,
  ]);

  const handleToggleSpeechLang = useCallback(() => {
    const next = speechLang === 'en-US' ? 'si-LK' : 'en-US';
    setSpeechLang(next);
    if (isListening) stopListening();
    onNotify(next === 'si-LK' ? 'Voice language: Sinhala' : 'Voice language: English');
  }, [isListening, onNotify, speechLang, stopListening]);

  const handleToggleSpeak = useCallback(
    (msg: AiMessage) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        onNotify('Read aloud isn’t supported in this browser');
        return;
      }
      if (speakingMsgId === msg.id) {
        window.speechSynthesis.cancel();
        setSpeakingMsgId(null);
        return;
      }
      window.speechSynthesis.cancel();
      const plain = stripMarkdownForSpeech(msg.content);
      if (!plain) return;
      const utter = new SpeechSynthesisUtterance(plain);
      utter.rate = 1.0;
      utter.onend = () => setSpeakingMsgId((curr) => (curr === msg.id ? null : curr));
      utter.onerror = () => setSpeakingMsgId((curr) => (curr === msg.id ? null : curr));
      setSpeakingMsgId(msg.id);
      window.speechSynthesis.speak(utter);
    },
    [onNotify, speakingMsgId]
  );

  const addFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const remaining = AI_MAX_ATTACHMENTS - attachments.length;
      if (remaining <= 0) {
        onNotify(`Maximum ${AI_MAX_ATTACHMENTS} attachments per message`);
        return;
      }

      const slice = files.slice(0, remaining);
      for (const file of slice) {
        try {
          const processed = await processSelectedFile(file);
          setAttachments((prev) => {
            if (prev.length >= AI_MAX_ATTACHMENTS) return prev;
            if (processed.kind === 'image' && prev.some((p) => p.kind === 'image')) {
              onNotify('Attach one image at a time (replaced previous image)');
              return [...prev.filter((p) => p.kind !== 'image'), processed];
            }
            if (processed.kind === 'audio' && prev.some((p) => p.kind === 'audio')) {
              onNotify('Attach one audio clip at a time (replaced previous audio)');
              return [...prev.filter((p) => p.kind !== 'audio'), processed];
            }
            return [...prev, processed];
          });
        } catch (err) {
          onNotify(err instanceof Error ? err.message : 'Could not attach file');
        }
      }
    },
    [attachments.length, onNotify]
  );

  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const f = items[i].getAsFile();
          if (f) imageFiles.push(f);
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        void addFiles(imageFiles);
      }
    },
    [addFiles]
  );

  const updateThreadMessages = useCallback(
    (threadId: string, updater: (prev: AiMessage[]) => AiMessage[], maybeTitle?: string) => {
      setThreads((prev) =>
        prev.map((t) => {
          if (t.id !== threadId) return t;
          const nextMessages = updater(t.messages);
          return {
            ...t,
            title: maybeTitle && t.title === 'New chat' ? maybeTitle : t.title,
            messages: nextMessages,
            updatedAt: Date.now(),
          };
        })
      );
    },
    []
  );

  const handleEnableLocation = useCallback(async () => {
    if (isLocating) return;
    if (!isGeolocationSupported()) {
      onNotify('Location isn’t supported in this browser');
      return;
    }
    setIsLocating(true);
    try {
      const loc = await requestBrowserLocation();
      setSavedLocation(loc);
      setShowLocationHint(false);
      onNotify('Location enabled for weather, time & alerts');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not enable location');
    } finally {
      setIsLocating(false);
    }
  }, [isLocating, onNotify]);

  const handleClearLocation = useCallback(() => {
    clearSavedLocation();
    setSavedLocation(null);
    onNotify('Location sharing turned off');
  }, [onNotify]);

  const handleDriveSessionExpired = useCallback(() => {
    clearCachedAccessToken();
    setDriveConfirm(null);
    setAuthNotice('Reconnect Google Drive to save or load preferences.');
    onNotify('Reconnect Google Drive to continue');
  }, [onNotify]);

  const ensureDriveToken = useCallback(async (): Promise<string | null> => {
    const existing = getAccessToken();
    if (existing) return existing;
    try {
      const { user, accessToken } = await googleSignIn({ loginHint: authUser?.email });
      setAuthUser(user);
      setAuthNotice(null);
      return accessToken;
    } catch (err) {
      const msg = describeGoogleAuthError(err);
      setAuthNotice(msg);
      onNotify(msg);
      return null;
    }
  }, [authUser?.email, onNotify]);

  const handleGoogleSignIn = useCallback(async () => {
    if (isAuthSigningIn) return;
    setIsAuthSigningIn(true);
    setAuthNotice(null);
    try {
      const { user, accessToken } = await googleSignIn();
      setAuthUser(user);
      onNotify(`Signed in as ${user.displayName || user.email || 'Google user'}`);
      try {
        const existing = await findPreferencesFile(accessToken);
        setDriveFileMeta(existing);
        if (existing) {
          onNotify('Found saved preferences in your Google Drive');
        }
      } catch (err) {
        if (err instanceof DriveAuthExpiredError) {
          handleDriveSessionExpired();
        }
      }
    } catch (err) {
      const msg = describeGoogleAuthError(err);
      setAuthNotice(msg);
      onNotify(msg);
    } finally {
      setIsAuthSigningIn(false);
    }
  }, [handleDriveSessionExpired, isAuthSigningIn, onNotify]);

  const handleGoogleSignOut = useCallback(async () => {
    try {
      await googleLogout();
      setAuthUser(null);
      setDriveFileMeta(null);
      setDriveConfirm(null);
      setAccountMenuOpen(false);
      setSidebarAccountMenuOpen(false);
      onNotify('Signed out');
    } catch {
      onNotify('Could not sign out right now');
    }
  }, [onNotify]);

  const handleLoadDrivePreferences = useCallback(async () => {
    const token = await ensureDriveToken();
    if (!token) return;
    setDriveBusy(true);
    try {
      const loaded = await loadPreferencesFromDrive(token);
      if (!loaded) {
        setDriveFileMeta(null);
        onNotify('No saved Akuru AI preferences found in your Drive yet');
        return;
      }
      setDriveFileMeta(loaded.file);
      setMemory(loaded.prefs.memory);
      setImagePrefs(loaded.prefs.imagePrefs);
      setSpeechLang(loaded.prefs.speechLang);
      onNotify('Loaded preferences from Google Drive');
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        handleDriveSessionExpired();
      } else {
        onNotify(err instanceof Error ? err.message : 'Could not load Drive preferences');
      }
    } finally {
      setDriveBusy(false);
    }
  }, [ensureDriveToken, handleDriveSessionExpired, onNotify]);

  const handleConfirmSaveDrivePreferences = useCallback(async () => {
    const token = await ensureDriveToken();
    if (!token) return;
    setDriveBusy(true);
    try {
      const saved = await savePreferencesToDrive(
        token,
        {
          memory: memoryRef.current,
          imagePrefs,
          speechLang,
        },
        driveFileMeta?.id
      );
      setDriveFileMeta(saved);
      setDriveConfirm(null);
      onNotify('Saved preferences to Google Drive');
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        handleDriveSessionExpired();
      } else {
        onNotify(err instanceof Error ? err.message : 'Could not save to Google Drive');
      }
    } finally {
      setDriveBusy(false);
    }
  }, [driveFileMeta?.id, ensureDriveToken, handleDriveSessionExpired, imagePrefs, onNotify, speechLang]);

  const handleConfirmDeleteDrivePreferences = useCallback(async () => {
    const token = await ensureDriveToken();
    if (!token || !driveFileMeta?.id) {
      setDriveConfirm(null);
      return;
    }
    setDriveBusy(true);
    try {
      await deletePreferencesFromDrive(token, driveFileMeta.id);
      setDriveFileMeta(null);
      setDriveConfirm(null);
      onNotify('Deleted preferences file from Google Drive');
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        handleDriveSessionExpired();
      } else {
        onNotify(err instanceof Error ? err.message : 'Could not delete Drive file');
      }
    } finally {
      setDriveBusy(false);
    }
  }, [driveFileMeta?.id, ensureDriveToken, handleDriveSessionExpired, onNotify]);

  const sendPrompt = useCallback(
    async (
      rawText: string,
      opts?: { overrideHistory?: AiMessage[]; overrideAttachments?: AiAttachment[] }
    ) => {
      const activeFiles = opts?.overrideAttachments ?? attachments;
      const imageAtt = activeFiles.find((f) => f.kind === 'image');
      const audioAtt = activeFiles.find((f) => f.kind === 'audio');
      const userTyped = rawText.trim().slice(0, AI_MAX_MESSAGE_CHARS);

      if ((!userTyped && activeFiles.length === 0) || isGenerating || !activeThread) return;

      if (isListening) stopListening();
      setAttachMenuOpen(false);

      // Handle image generation mode directly when active and no files are attached
      if (imageMode && activeFiles.length === 0 && !opts?.overrideHistory) {
        if (!userTyped) {
          onNotify('Describe the image you want to create');
          return;
        }
        const threadId = activeThread.id;
        const baseMessages = activeThread.messages;
        const now = Date.now();
        const userMsg: AiMessage = {
          id: `u-${now}`,
          role: 'user',
          content: userTyped,
          createdAt: now,
        };
        const assistantId = `a-${now + 1}`;
        const assistantPlaceholder: AiMessage = {
          id: assistantId,
          role: 'assistant',
          content: '__IMAGE_PENDING__',
          createdAt: now,
        };
        const nextTitle = baseMessages.length === 0 ? deriveAiTitle(`Image: ${userTyped}`) : undefined;

        stickToBottomRef.current = true;
        setInput('');
        if (textareaRef.current) textareaRef.current.style.height = 'auto';

        updateThreadMessages(
          threadId,
          () => [...baseMessages, userMsg, assistantPlaceholder],
          nextTitle
        );

        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;
        setIsGenerating(true);

        try {
          const result = await generateAiImage({
            prompt: userTyped,
            aspectRatio: imagePrefs.aspectRatio,
            quality: imagePrefs.quality,
            userId: authUser?.uid,
            signal: controller.signal,
          });
          setImageQuota(result.quota);
          updateThreadMessages(threadId, (msgs) =>
            msgs.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: '',
                    generatedImage: {
                      dataUrl: result.imageDataUrl,
                      prompt: result.prompt,
                      aspectRatio: result.aspectRatio,
                      quality: result.quality,
                    },
                  }
                : m
            )
          );
          onNotify(`Image created (${result.quota.remaining}/${result.quota.limit} left today)`);
        } catch (err) {
          if (controller.signal.aborted) {
            updateThreadMessages(threadId, (msgs) =>
              msgs.map((m) =>
                m.id === assistantId
                  ? { ...m, content: 'Image generation stopped.', error: true }
                  : m
              )
            );
          } else if (err instanceof AiImageLimitError) {
            setImageQuota(err.quota);
            updateThreadMessages(threadId, (msgs) =>
              msgs.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      content: `${err.message} (${err.quota.used}/${err.quota.limit} used today · resets in ${formatResetCountdown(err.quota.resetsAt)})`,
                      limitReached: true,
                      error: true,
                    }
                  : m
              )
            );
            onNotify(`Daily image limit reached (${err.quota.limit}/${err.quota.limit})`);
          } else {
            const message =
              err instanceof Error && err.message
                ? err.message
                : 'Could not generate that image right now. Please try again.';
            updateThreadMessages(threadId, (msgs) =>
              msgs.map((m) =>
                m.id === assistantId ? { ...m, content: message, error: true } : m
              )
            );
          }
        } finally {
          if (abortRef.current === controller) abortRef.current = null;
          setIsGenerating(false);
        }
        return;
      }

      const fallbackPrompt = imageAtt
        ? 'Describe what you see in this image and help me with it.'
        : audioAtt
          ? 'Transcribe and answer this audio clip clearly.'
          : 'Please summarize the attached file(s).';

      const displayPrompt = userTyped || fallbackPrompt;
      const apiPrompt = buildTextWithFileContext(displayPrompt, activeFiles);

      const threadId = activeThread.id;
      const baseMessages = opts?.overrideHistory ?? activeThread.messages;
      const now = Date.now();
      const userMsg: AiMessage = {
        id: `u-${now}`,
        role: 'user',
        content: displayPrompt,
        createdAt: now,
        attachments:
          activeFiles.length > 0
            ? activeFiles.map((a) => ({
                id: a.id,
                kind: a.kind,
                name: a.name,
                size: a.size,
                previewUrl: a.kind === 'image' ? a.dataUrl : undefined,
              }))
            : undefined,
      };
      const assistantId = `a-${now + 1}`;
      const assistantPlaceholder: AiMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        createdAt: now,
      };

      const nextTitle = baseMessages.length === 0 ? deriveAiTitle(displayPrompt) : undefined;

      const historyForApi: { role: 'user' | 'assistant'; content: string }[] = [];
      for (let i = 0; i < baseMessages.length; i++) {
        const m = baseMessages[i];
        const next = baseMessages[i + 1];
        if (m.error || !m.content.trim()) continue;
        if (
          m.role === 'user' &&
          (!next || next.role !== 'assistant' || next.error || !next.content.trim())
        ) {
          continue;
        }
        historyForApi.push({ role: m.role, content: m.content });
      }
      historyForApi.push({ role: 'user', content: apiPrompt });

      stickToBottomRef.current = true;
      setInput('');
      setAttachments([]);
      if (textareaRef.current) textareaRef.current.style.height = 'auto';

      updateThreadMessages(
        threadId,
        () => [...baseMessages, userMsg, assistantPlaceholder],
        nextTitle
      );

      if (!workerReady) {
        updateThreadMessages(threadId, (msgs) =>
          msgs.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  error: true,
                  content: 'Akuru AI isn’t connected to the server yet.',
                }
              : m
          )
        );
        return;
      }

      // Automatically capture explicit user memory/preference statements
      let effectiveMemory = memoryRef.current;
      if (userTyped && !opts?.overrideHistory) {
        const detected = detectExplicitMemory(effectiveMemory, userTyped);
        if (detected.nextState !== effectiveMemory) {
          effectiveMemory = detected.nextState;
          setMemory(effectiveMemory);
          if (detected.savedLabel) onNotify(detected.savedLabel);
        }
      }
      const memoryPayload = buildMemoryPayload(effectiveMemory);
      if (
        userTyped &&
        !locationRef.current &&
        !locationHintDismissed &&
        promptBenefitsFromLocation(userTyped) &&
        isGeolocationSupported()
      ) {
        setShowLocationHint(true);
      }
      const locationPayload = buildLocationPayload(locationRef.current);

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsGenerating(true);

      try {
        await streamAiReply({
          messages: historyForApi,
          imageBase64: imageAtt?.dataUrl,
          audioBase64: audioAtt?.audioBase64,
          audioMimeType: audioAtt?.mimeType,
          memory: memoryPayload,
          location: locationPayload,
          signal: controller.signal,
          onToken: (fullText) => {
            scheduleTokenUpdate(threadId, assistantId, fullText);
          },
          onSources: (sources) => {
            updateThreadMessages(threadId, (msgs) =>
              msgs.map((m) => (m.id === assistantId ? { ...m, sources } : m))
            );
          },
          onSuggestions: (suggestions) => {
            updateThreadMessages(threadId, (msgs) =>
              msgs.map((m) => (m.id === assistantId ? { ...m, suggestions } : m))
            );
          },
        });
      } catch (err) {
        flushPendingToken();
        if (controller.signal.aborted) {
          updateThreadMessages(threadId, (msgs) =>
            msgs.map((m) =>
              m.id === assistantId && !m.content.trim()
                ? { ...m, content: 'Generation stopped.', error: true }
                : m
            )
          );
        } else {
          const message =
            err instanceof Error && err.message
              ? err.message
              : 'Akuru AI is temporarily busy right now. Please try again.';
          updateThreadMessages(threadId, (msgs) =>
            msgs.map((m) =>
              m.id === assistantId ? { ...m, content: message, error: true } : m
            )
          );
        }
      } finally {
        flushPendingToken();
        if (abortRef.current === controller) abortRef.current = null;
        setIsGenerating(false);
      }
    },
    [
      activeThread,
      attachments,
      authUser?.uid,
      flushPendingToken,
      imageMode,
      imagePrefs.aspectRatio,
      imagePrefs.quality,
      isGenerating,
      isListening,
      locationHintDismissed,
      onNotify,
      scheduleTokenUpdate,
      stopListening,
      updateThreadMessages,
      workerReady,
    ]
  );

  const handleSuggestionClick = useCallback(
    (suggestion: string) => {
      void sendPrompt(suggestion);
    },
    [sendPrompt]
  );

  const handleRegenerate = useCallback(() => {
    const curr = threadsRef.current.find((t) => t.id === activeId);
    if (!curr || isGenerating || curr.messages.length === 0) return;
    let lastUserIdx = -1;
    for (let i = curr.messages.length - 1; i >= 0; i--) {
      if (curr.messages[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx === -1) return;
    const lastUserPrompt = curr.messages[lastUserIdx].content;
    const priorMessages = curr.messages.slice(0, lastUserIdx);
    void sendPrompt(lastUserPrompt, { overrideHistory: priorMessages, overrideAttachments: [] });
  }, [activeId, isGenerating, sendPrompt]);

  const handleSaveStudioImage = useCallback(
    (
      messageId: string,
      updated: {
        dataUrl: string;
        prompt: string;
        aspectRatio: AiImageAspectRatio;
        quality: AiImageQuality;
      }
    ) => {
      updateThreadMessages(activeId, (msgs) =>
        msgs.map((m) =>
          m.id === messageId
            ? {
                ...m,
                generatedImage: {
                  dataUrl: updated.dataUrl,
                  prompt: updated.prompt,
                  aspectRatio: updated.aspectRatio,
                  quality: updated.quality,
                },
              }
            : m
        )
      );
    },
    [activeId, updateThreadMessages]
  );

  const handleNewChat = () => {
    stopGeneration();
    stopListening();
    const fresh = createAiThread();
    setThreads((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    setDrawerOpen(false);
    setInput('');
    setAttachments([]);
    window.setTimeout(() => textareaRef.current?.focus(), 60);
  };

  const handleSelectThread = (id: string) => {
    if (id === activeThread?.id) {
      setDrawerOpen(false);
      return;
    }
    stopGeneration();
    stickToBottomRef.current = true;
    setActiveId(id);
    setDrawerOpen(false);
  };

  const handleDeleteThread = (id: string) => {
    setThreads((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (next.length === 0) {
        const fresh = createAiThread();
        setActiveId(fresh.id);
        return [fresh];
      }
      if (activeId === id) setActiveId(next[0].id);
      return next;
    });
  };

  const handleStartRename = (t: AiChatThread) => {
    setEditingId(t.id);
    setEditingTitle(t.title);
  };

  const handleCommitRename = (id: string) => {
    const clean = editingTitle.trim().slice(0, 48);
    if (clean) {
      setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, title: clean } : t)));
    }
    setEditingId(null);
  };

  const handleClearAll = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = window.setTimeout(() => setConfirmClear(false), 3000);
      return;
    }
    stopGeneration();
    const fresh = createAiThread();
    setThreads([fresh]);
    setActiveId(fresh.id);
    setConfirmClear(false);
    onNotify('Cleared all chats');
  };

  const handleCopyMessage = useCallback(
    async (msg: AiMessage) => {
      await copyToClipboard(msg.content);
      setCopiedMsgId(msg.id);
      onNotify('Copied reply');
      window.setTimeout(() => setCopiedMsgId((curr) => (curr === msg.id ? null : curr)), 1300);
    },
    [onNotify]
  );

  const handleFeedback = useCallback(
    (msg: AiMessage, rating: 'up' | 'down', topic?: string) => {
      if (!activeThread) return;
      const nextVal = msg.feedback === rating ? undefined : rating;
      updateThreadMessages(activeThread.id, (msgs) =>
        msgs.map((m) => (m.id === msg.id ? { ...m, feedback: nextVal } : m))
      );
      if (nextVal) {
        onNotify(nextVal === 'up' ? 'Thanks for the feedback' : 'Noted — we’ll keep improving');
        if (topic) void sendAiFeedback(topic, nextVal === 'up' ? 1 : -1);
      }
    },
    [activeThread, onNotify, updateThreadMessages]
  );

  const handleShareMessage = useCallback(
    async (msg: AiMessage) => {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: 'Akuru AI', text: msg.content });
          return;
        } catch {
          // User cancelled or share unavailable; fall back to copy
        }
      }
      await copyToClipboard(msg.content);
      onNotify('Copied reply to share');
    },
    [onNotify]
  );

  const query = search.trim().toLowerCase();
  const filteredThreads = useMemo(
    () =>
      threads.filter(
        (t) =>
          !query ||
          t.title.toLowerCase().includes(query) ||
          t.messages.some((m) => m.content.toLowerCase().includes(query))
      ),
    [query, threads]
  );

  const hasMessages = (activeThread?.messages.length || 0) > 0;
  const hasComposerContent = input.trim().length > 0 || attachments.length > 0;

  const renderSidebarBody = (isDesktop: boolean) => (
    <div className="flex flex-col h-full bg-[var(--sidebar-bg)] text-[var(--text)]">
      {/* Sidebar Header */}
      <div className="h-[56px] px-4 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={handleNewChat}
          className="font-brand text-[17.5px] font-semibold tracking-tight text-[var(--text)] cursor-pointer hover:opacity-80 transition-opacity"
        >
          Akuru AI
        </button>
        <button
          type="button"
          onClick={() => (isDesktop ? setSidebarOpen(false) : setDrawerOpen(false))}
          aria-label={isDesktop ? 'Collapse sidebar' : 'Close sidebar'}
          title={isDesktop ? 'Close sidebar' : 'Close'}
          className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--sidebar-hover)] cursor-pointer transition-colors"
        >
          {isDesktop ? <PanelLeft className="w-[18px] h-[18px]" /> : <X className="w-[18px] h-[18px]" />}
        </button>
      </div>

      {/* Primary Sidebar Actions */}
      <div className="px-2.5 pt-1 pb-2 flex flex-col gap-1 shrink-0">
        <button
          type="button"
          onClick={handleNewChat}
          className="w-full h-9 rounded-lg px-2.5 text-[13.5px] font-medium text-[var(--text)] hover:bg-[var(--sidebar-hover)] inline-flex items-center gap-2.5 cursor-pointer transition-colors"
        >
          <SquarePen className="w-[16px] h-[16px] text-[var(--text-muted)] shrink-0" />
          <span>New chat</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setImageMode(true);
            setImagePrefs((prev) => ({ ...prev, minimized: true }));
            setDrawerOpen(false);
            window.setTimeout(() => textareaRef.current?.focus(), 60);
          }}
          className={`w-full h-9 rounded-lg px-2.5 text-[13.5px] font-medium inline-flex items-center justify-between gap-2 cursor-pointer transition-colors ${
            imageMode
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'text-[var(--text)] hover:bg-[var(--sidebar-hover)]'
          }`}
        >
          <span className="inline-flex items-center gap-2.5 min-w-0">
            <ImageIcon
              className={`w-[16px] h-[16px] shrink-0 ${
                imageMode ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
              }`}
            />
            <span>Images</span>
          </span>
          <span className="font-mono-tabular text-[11px] opacity-75">
            {imageQuota.remaining}/{imageQuota.limit}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setDrawerOpen(false);
            setPermissionsOpen(true);
          }}
          className="w-full h-9 rounded-lg px-2.5 text-[13.5px] font-medium text-[var(--text)] hover:bg-[var(--sidebar-hover)] inline-flex items-center gap-2.5 cursor-pointer transition-colors"
        >
          <SlidersHorizontal className="w-[16px] h-[16px] text-[var(--text-muted)] shrink-0" />
          <span>Permissions</span>
        </button>

        <div className="relative">
          <Search className="w-[15px] h-[15px] text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search chats"
            className="w-full h-9 rounded-lg bg-transparent hover:bg-[var(--sidebar-hover)] focus:bg-[var(--surface-soft)] text-[var(--text)] pl-8 pr-2.5 text-[13.5px] outline-none placeholder:text-[var(--text-muted)] transition-colors"
          />
        </div>
      </div>

      {/* Recent Chats */}
      <div className="thin-scroll flex-1 min-h-0 overflow-y-auto px-2 pb-3 flex flex-col gap-0.5">
        <div className="text-[11.5px] font-medium text-[var(--text-muted)] px-2.5 pt-2 pb-1">
          Recent
        </div>
        {filteredThreads.length === 0 ? (
          <div className="px-2.5 py-2 text-[13px] text-[var(--text-muted)]">No matching chats.</div>
        ) : (
          filteredThreads.map((t) => {
            const isActive = t.id === activeThread?.id;
            const isEditing = t.id === editingId;
            return (
              <div
                key={t.id}
                onClick={() => !isEditing && handleSelectThread(t.id)}
                className={`group rounded-lg px-2.5 py-1.5 cursor-pointer transition-colors ${
                  isActive ? 'bg-[var(--surface-soft)]' : 'hover:bg-[var(--sidebar-hover)]'
                }`}
              >
                {isEditing ? (
                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="text"
                      autoFocus
                      maxLength={48}
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleCommitRename(t.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      onBlur={() => handleCommitRename(t.id)}
                      className="flex-1 min-w-0 rounded-md border border-[var(--accent)] bg-[var(--surface)] text-[var(--text)] px-2 py-0.5 text-[13px] outline-none"
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleCommitRename(t.id);
                      }}
                      className="w-6 h-6 rounded-md inline-flex items-center justify-center bg-[var(--accent)] text-[var(--orange-text)] cursor-pointer shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`font-mixed text-[13.5px] truncate ${
                        isActive ? 'text-[var(--text)] font-medium' : 'text-[var(--text-muted)] group-hover:text-[var(--text)]'
                      }`}
                    >
                      {t.title}
                    </span>
                    <div className="flex items-center shrink-0 opacity-90 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        aria-label={`Rename ${t.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartRename(t);
                        }}
                        className="w-6 h-6 rounded-md inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${t.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteThread(t.id);
                        }}
                        className="w-6 h-6 rounded-md inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--coral)] hover:bg-[var(--surface)] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Clean Sidebar Footer matching reference screenshots */}
      <div className="shrink-0 flex flex-col">
        <div className="px-3 pb-2.5 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[11.5px] text-[var(--text-muted)] px-1 gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onBackToConverter();
                }}
                className="inline-flex items-center gap-1 hover:text-[var(--text)] cursor-pointer transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Converter</span>
              </button>
              <span aria-hidden="true">·</span>
              <a
                href="/ai-privacy.html"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[var(--text)] transition-colors whitespace-nowrap"
              >
                AI Privacy
              </a>
            </div>
            <button
              type="button"
              onClick={handleClearAll}
              className={`text-[11px] font-medium px-2 py-0.5 rounded-md cursor-pointer transition-colors shrink-0 ${
                confirmClear
                  ? 'bg-[var(--coral)] text-[var(--coral-text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--coral)] hover:bg-[var(--sidebar-hover)]'
              }`}
            >
              {confirmClear ? 'Confirm?' : 'Clear all'}
            </button>
          </div>
        </div>

        <div className="border-t border-[var(--border)]/60 p-3.5">
          {!authUser ? (
            <div className="flex flex-col gap-2.5">
              <div className="text-[14px] font-semibold text-[var(--text)] leading-snug tracking-tight">
                Get responses tailored to you
              </div>
              <p className="text-[12px] text-[var(--text-muted)] leading-relaxed m-0">
                Log in to sync your preferences in your Google Drive and keep your setup ready every visit.
              </p>
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={isAuthSigningIn}
                className="mt-1 w-full h-10 rounded-full bg-[var(--btn-neutral)] hover:bg-[var(--btn-neutral-hover)] text-[var(--text)] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
              >
                <span>{isAuthSigningIn ? 'Signing in…' : 'Log in'}</span>
              </button>
              {authNotice && (
                <div className="text-[11px] text-[var(--coral)] leading-snug">{authNotice}</div>
              )}
            </div>
          ) : (
            <div ref={isDesktop ? sidebarAccountMenuRef : mobileSidebarAccountMenuRef} className="relative">
              {sidebarAccountMenuOpen && (
                <div
                  role="menu"
                  className="akuru-modal-enter absolute left-0 right-0 bottom-[calc(100%+8px)] z-50 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-1.5 flex flex-col gap-0.5"
                >
                  <div className="px-3 py-2 border-b border-[var(--border)]/70 mb-0.5">
                    <div className="text-[13px] font-semibold text-[var(--text)] truncate">
                      {authUser.displayName || 'Signed in'}
                    </div>
                    <div className="text-[11.5px] text-[var(--text-muted)] truncate">
                      {authUser.email}
                    </div>
                    {driveFileMeta && (
                      <div className="text-[10.5px] text-[var(--emerald)] mt-1 inline-flex items-center gap-1">
                        <Cloud className="w-3 h-3" />
                        <span>Drive file linked</span>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={driveBusy}
                    onClick={() => {
                      setSidebarAccountMenuOpen(false);
                      setDriveConfirm('save');
                    }}
                    className="w-full rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[var(--text)] hover:bg-[var(--sidebar-hover)] inline-flex items-center gap-2.5 cursor-pointer disabled:opacity-50"
                  >
                    <CloudUpload className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <span>Save preferences to Drive</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={driveBusy}
                    onClick={() => {
                      setSidebarAccountMenuOpen(false);
                      void handleLoadDrivePreferences();
                    }}
                    className="w-full rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[var(--text)] hover:bg-[var(--sidebar-hover)] inline-flex items-center gap-2.5 cursor-pointer disabled:opacity-50"
                  >
                    <CloudDownload className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <span>Load from Drive</span>
                  </button>
                  {driveFileMeta && (
                    <button
                      type="button"
                      role="menuitem"
                      disabled={driveBusy}
                      onClick={() => {
                        setSidebarAccountMenuOpen(false);
                        setDriveConfirm('delete');
                      }}
                      className="w-full rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[var(--coral)] hover:bg-[var(--sidebar-hover)] inline-flex items-center gap-2.5 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                      <span>Delete Drive file</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setSidebarAccountMenuOpen(false);
                      void handleGoogleSignOut();
                    }}
                    className="w-full rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--sidebar-hover)] inline-flex items-center gap-2.5 cursor-pointer border-t border-[var(--border)]/60 mt-0.5 pt-2"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span>Log out</span>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setSidebarAccountMenuOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={sidebarAccountMenuOpen}
                className="w-full rounded-xl px-2 py-1.5 hover:bg-[var(--sidebar-hover)] flex items-center gap-2.5 text-left cursor-pointer transition-colors"
              >
                {authUser.photoURL ? (
                  <img
                    src={authUser.photoURL}
                    alt={authUser.displayName || 'User'}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <span className="w-8 h-8 rounded-full bg-[#0f4c81] text-[#e8f0fe] text-[13px] font-semibold inline-flex items-center justify-center shrink-0">
                    {(authUser.displayName || authUser.email || 'U').slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="text-[13.5px] font-semibold text-[var(--text)] truncate">
                    {authUser.displayName?.split(' ')[0] || authUser.email || 'Account'}
                  </div>
                  <div className="text-[11.5px] text-[var(--text-muted)] truncate mt-0.5">
                    {driveFileMeta ? 'Drive synced' : 'Google account'}
                  </div>
                </div>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  // Reusable sleek pill composer rendered either centered (empty state) or docked bottom (active chat)
  const composerNode = (
    <div className="w-full max-w-[740px] mx-auto flex flex-col gap-1.5">
      {showLocationHint && !savedLocation && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 min-w-0 text-[12.5px] text-[var(--text)]">
            <MapPin className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>Share location for accurate local weather, time &amp; storm alerts.</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isLocating}
              onClick={() => void handleEnableLocation()}
              className="h-7 px-3 rounded-full bg-[var(--accent)] text-[var(--orange-text)] text-[12px] font-medium cursor-pointer hover:bg-[var(--orange-hover)] transition-colors disabled:opacity-60"
            >
              {isLocating ? 'Locating…' : 'Allow'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowLocationHint(false);
                setLocationHintDismissed(true);
              }}
              className="h-7 px-2.5 rounded-full text-[12px] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-soft)] cursor-pointer transition-colors"
            >
              Not now
            </button>
          </div>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendPrompt(input);
        }}
        className="rounded-[28px] border border-[var(--border)] bg-[var(--surface)] focus-within:border-[var(--border-strong)] transition-colors px-2.5 py-1.5 flex flex-col gap-1.5"
      >
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 px-1.5 pt-1 pb-0.5">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="relative rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] overflow-hidden flex items-center gap-2 pr-7 pl-1.5 py-1 max-w-[230px]"
              >
                {att.kind === 'image' && att.dataUrl ? (
                  <img
                    src={att.dataUrl}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-lg object-cover shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-lg bg-[var(--surface)] flex items-center justify-center shrink-0">
                    {att.kind === 'audio' ? (
                      <Music className="w-4 h-4 text-[var(--accent)]" />
                    ) : (
                      <FileText className="w-4 h-4 text-[var(--accent)]" />
                    )}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-[12px] font-medium text-[var(--text)] truncate">
                    {att.name}
                  </div>
                  <div className="text-[10.5px] text-[var(--text-muted)]">
                    {att.kind === 'image'
                      ? 'Image'
                      : att.kind === 'audio'
                        ? `Audio · ${formatFileSize(att.size)}`
                        : formatFileSize(att.size)}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${att.name}`}
                  onClick={() => setAttachments((prev) => prev.filter((p) => p.id !== att.id))}
                  className="w-5 h-5 rounded-full bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] inline-flex items-center justify-center absolute right-1 top-1 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {(isListening || isRecordingFallback || isTranscribing) && (
          <div className="flex items-center justify-between gap-2 px-2.5 pt-0.5 text-[12px]">
            <span className="inline-flex items-center gap-1.5 min-w-0 truncate text-[var(--coral)]">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isTranscribing ? 'bg-[var(--accent)] animate-pulse' : 'bg-[var(--coral)] animate-pulse'
                }`}
              />
              <span className={`truncate ${isTranscribing ? 'text-[var(--accent)]' : ''}`}>
                {isTranscribing
                  ? 'Transcribing voice…'
                  : isRecordingFallback
                    ? `Recording ${Math.floor(recordSeconds / 60)}:${String(recordSeconds % 60).padStart(2, '0')} · Tap mic when done`
                    : interimSpeech ||
                      (speechLang === 'si-LK' ? 'Listening in Sinhala…' : 'Listening in English…')}
              </span>
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {!isTranscribing && (
                <button
                  type="button"
                  onClick={handleToggleSpeechLang}
                  className="px-2 py-0.5 rounded-full border border-[var(--border)] bg-[var(--surface-soft)] text-[11px] font-semibold text-[var(--text)] cursor-pointer"
                >
                  {speechLang === 'si-LK' ? 'සිං' : 'EN'}
                </button>
              )}
              {(isListening || isRecordingFallback) && (
                <button
                  type="button"
                  onClick={cancelVoiceRecording}
                  className="px-2 py-0.5 rounded-full text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-soft)] cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center gap-1">
          {/* + Attach menu */}
          <div ref={attachMenuRef} className="relative shrink-0 self-end">
            <button
              type="button"
              onClick={() => setAttachMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={attachMenuOpen}
              title="Attach image, audio, file or location"
              aria-label="Add attachment"
              className={`w-9 h-9 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                attachMenuOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text)] hover:bg-[var(--sidebar-hover)]'
              }`}
            >
              <Plus
                className={`w-[20px] h-[20px] transition-transform duration-150 ${
                  attachMenuOpen ? 'rotate-45' : ''
                }`}
              />
            </button>

            {attachMenuOpen && (
              <div
                role="menu"
                aria-label="Attachment options"
                className="akuru-modal-enter absolute left-0 bottom-[calc(100%+12px)] z-50 w-[212px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-1.5"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAttachMenuOpen(false);
                    setImageMode((v) => !v);
                    setImagePrefs((prev) => ({ ...prev, minimized: true }));
                    window.setTimeout(() => textareaRef.current?.focus(), 40);
                  }}
                  className="w-full rounded-xl px-3 py-2 text-left text-[13.5px] font-medium text-[var(--text)] hover:bg-[var(--sidebar-hover)] inline-flex items-center justify-between gap-2 cursor-pointer transition-colors"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <span>{imageMode ? 'Exit image mode' : 'Create image'}</span>
                  </span>
                  <span className="font-mono-tabular text-[10.5px] text-[var(--text-muted)]">
                    {imageQuota.remaining}/{imageQuota.limit}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAttachMenuOpen(false);
                    imageInputRef.current?.click();
                  }}
                  className="w-full rounded-xl px-3 py-2 text-left text-[13.5px] font-medium text-[var(--text)] hover:bg-[var(--sidebar-hover)] inline-flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <ImagePlus className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>Upload image</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAttachMenuOpen(false);
                    audioInputRef.current?.click();
                  }}
                  className="w-full rounded-xl px-3 py-2 text-left text-[13.5px] font-medium text-[var(--text)] hover:bg-[var(--sidebar-hover)] inline-flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <Music className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>Attach audio</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAttachMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="w-full rounded-xl px-3 py-2 text-left text-[13.5px] font-medium text-[var(--text)] hover:bg-[var(--sidebar-hover)] inline-flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <FileText className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>Attach file or code</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAttachMenuOpen(false);
                    if (savedLocation) handleClearLocation();
                    else void handleEnableLocation();
                  }}
                  className="w-full rounded-xl px-3 py-2 text-left text-[13.5px] font-medium text-[var(--text)] hover:bg-[var(--sidebar-hover)] inline-flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <MapPin className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>
                    {savedLocation ? 'Turn off location' : isLocating ? 'Locating…' : 'Share location'}
                  </span>
                </button>
              </div>
            )}
          </div>

          <textarea
            ref={textareaRef}
            rows={1}
            maxLength={AI_MAX_MESSAGE_CHARS}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPaste={handlePaste}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendPrompt(input);
              }
            }}
            placeholder={
              isListening
                ? 'Speak now…'
                : imageMode
                  ? imageQuota.remaining <= 0
                    ? `Daily limit reached — resets in ${formatResetCountdown(imageQuota.resetsAt)}`
                    : 'Describe the image you want to create…'
                  : 'Ask Akuru AI'
            }
            aria-label="Message Akuru AI"
            className="thin-scroll flex-1 min-w-0 max-h-[168px] resize-none bg-transparent border-none outline-none font-mixed text-[15px] leading-relaxed text-[var(--text)] placeholder:text-[var(--lcd-placeholder)] py-1.5 px-1.5"
          />

          <div className="flex items-center gap-1 self-end shrink-0">
            {imageMode && (
              <div ref={imageMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setImagePrefs((prev) => ({ ...prev, minimized: !prev.minimized }))}
                  aria-expanded={!imagePrefs.minimized}
                  aria-label="Image size and quality settings"
                  title="Image settings"
                  className={`h-8 px-2.5 rounded-full border text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                    imageQuota.remaining <= 0
                      ? 'border-[var(--coral)]/50 bg-[var(--surface-soft)] text-[var(--coral)]'
                      : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <AspectRatioIcon ratio={imagePrefs.aspectRatio} size="sm" className="text-[var(--accent)]" />
                  <span className="hidden sm:inline">{imagePrefs.aspectRatio}</span>
                  <span className="hidden sm:inline opacity-60">·</span>
                  <span className="hidden sm:inline">
                    {imagePrefs.quality === 'high' ? 'High' : 'Std'}
                  </span>
                  {imagePrefs.minimized ? (
                    <ChevronUp className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  )}
                </button>

                {!imagePrefs.minimized && (
                  <div
                    role="menu"
                    aria-label="Image options"
                    className="akuru-modal-enter absolute right-0 bottom-[calc(100%+12px)] z-50 w-[294px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-3 flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold text-[var(--text)]">
                        Image settings
                      </span>
                      <span
                        className={`font-mono-tabular text-[11px] ${
                          imageQuota.remaining <= 0
                            ? 'text-[var(--coral)]'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {imageQuota.remaining <= 0
                          ? `Limit hit · ${formatResetCountdown(imageQuota.resetsAt)}`
                          : `${imageQuota.remaining}/${imageQuota.limit} left`}
                      </span>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-medium text-[var(--text-muted)]">Size</span>
                      <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Image size">
                        {AI_IMAGE_SIZES.map((sz) => {
                          const active = imagePrefs.aspectRatio === sz.value;
                          return (
                            <button
                              key={sz.value}
                              type="button"
                              title={`${sz.label} · ${sz.hint}`}
                              onClick={() =>
                                setImagePrefs((prev) => ({
                                  ...prev,
                                  aspectRatio: sz.value as AiImageAspectRatio,
                                }))
                              }
                              className={`py-2 px-1 rounded-xl border flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                                active
                                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                  : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text-muted)] hover:text-[var(--text)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              <AspectRatioIcon ratio={sz.value} size="md" />
                              <span className="text-[10.5px] font-medium leading-none">
                                {sz.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-medium text-[var(--text-muted)]">
                        Quality
                      </span>
                      <div className="grid grid-cols-2 gap-1" role="group" aria-label="Image quality">
                        {AI_IMAGE_QUALITIES.map((q) => (
                          <button
                            key={q.value}
                            type="button"
                            onClick={() =>
                              setImagePrefs((prev) => ({
                                ...prev,
                                quality: q.value as AiImageQuality,
                              }))
                            }
                            className={`h-7 rounded-lg text-[11.5px] font-medium cursor-pointer transition-colors ${
                              imagePrefs.quality === q.value
                                ? 'bg-[var(--accent)] text-[var(--orange-text)]'
                                : 'bg-[var(--surface-soft)] text-[var(--text-muted)] hover:text-[var(--text)]'
                            }`}
                          >
                            {q.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setImageMode(false);
                        setImagePrefs((prev) => ({ ...prev, minimized: true }));
                      }}
                      className="w-full h-7 rounded-lg border border-[var(--border)] text-[11.5px] font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-soft)] cursor-pointer transition-colors"
                    >
                      Exit image mode
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={toggleVoiceInput}
              disabled={isTranscribing}
              title={
                isTranscribing
                  ? 'Transcribing…'
                  : isListening || isRecordingFallback
                    ? 'Stop dictation'
                    : 'Voice to text (dictate)'
              }
              aria-label={isListening || isRecordingFallback ? 'Stop dictation' : 'Voice to text'}
              className={`w-9 h-9 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-50 ${
                isListening || isRecordingFallback
                  ? 'bg-[var(--coral)] text-[var(--coral-text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--sidebar-hover)]'
              }`}
            >
              {isListening || isRecordingFallback ? (
                <MicOff className="w-[18px] h-[18px]" />
              ) : (
                <Mic className="w-[18px] h-[18px]" />
              )}
            </button>

            {isGenerating ? (
              <button
                type="button"
                onClick={stopGeneration}
                aria-label="Stop generating"
                title="Stop"
                className="w-9 h-9 rounded-full bg-[var(--text)] text-[var(--bg)] inline-flex items-center justify-center shrink-0 cursor-pointer hover:opacity-85 transition-opacity"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            ) : hasComposerContent ? (
              <button
                type="submit"
                aria-label="Send message"
                title="Send"
                className="w-9 h-9 rounded-full bg-[var(--accent)] text-[var(--orange-text)] inline-flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--orange-hover)] transition-colors"
              >
                <ArrowUp className="w-4 h-4 stroke-[2.5]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={openSpeechMode}
                aria-label="Open voice-to-voice speech mode"
                title="Speech mode (voice-to-voice)"
                className="w-9 h-9 rounded-full bg-[var(--accent)] text-[var(--orange-text)] inline-flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--orange-hover)] transition-colors"
              >
                <AudioLines className="w-[18px] h-[18px]" />
              </button>
            )}
          </div>
        </div>
      </form>

      {savedLocation && (
        <div className="flex items-center justify-center pt-0.5 text-[11px] text-[var(--text-muted)]">
          <button
            type="button"
            onClick={handleClearLocation}
            title="Click to turn off location sharing"
            className="inline-flex items-center gap-1 text-[var(--accent)] hover:opacity-80 cursor-pointer"
          >
            <MapPin className="w-3 h-3" />
            <span>Location on</span>
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div
      className="min-h-dvh h-dvh flex w-full bg-[var(--bg)] text-[var(--text)] overflow-hidden relative"
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          if (!isDragging) setIsDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer?.files?.length) {
          void addFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Hidden File Inputs */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void addFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm,.flac,.aac"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void addFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".txt,.md,.csv,.json,.js,.ts,.tsx,.jsx,.py,.html,.css,.xml,.sql,.log,text/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void addFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {isDragging && (
        <div className="fixed inset-0 z-60 bg-[var(--bg)]/85 border-2 border-dashed border-[var(--accent)] flex items-center justify-center pointer-events-none">
          <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] px-6 py-4 text-[15px] font-medium text-[var(--text)]">
            Drop image, audio, or text file to attach
          </div>
        </div>
      )}

      {/* Mobile Drawer Backdrop */}
      <div
        onClick={() => setDrawerOpen(false)}
        aria-hidden={!drawerOpen}
        className={`fixed inset-0 z-40 bg-black/45 transition-opacity duration-200 ease-out lg:hidden ${
          drawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Mobile Slide-out Drawer */}
      <div
        aria-hidden={!drawerOpen}
        className={`akuru-sidebar-wrap lg:hidden ${drawerOpen ? 'drawer-open' : ''}`}
      >
        <aside aria-label="AI chat history" className="akuru-sidebar pt-safe pb-safe overflow-hidden">
          {renderSidebarBody(false)}
        </aside>
      </div>

      {/* Desktop Persistent Collapsible Left Sidebar */}
      {sidebarOpen && (
        <aside
          aria-label="AI chat history"
          className="hidden lg:flex w-[260px] shrink-0 h-full border-r border-[var(--border)]/70 flex-col overflow-hidden"
        >
          {renderSidebarBody(true)}
        </aside>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 h-full flex flex-col bg-[var(--bg)]">
        {/* Ultra-Minimal Top Bar */}
        <header className="pt-safe h-[56px] px-3 sm:px-5 flex items-center justify-between gap-2 shrink-0 z-20">
          <div className="flex items-center gap-1 min-w-0">
            {/* Mobile menu button */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open chat history"
              className="lg:hidden w-9 h-9 rounded-lg text-[var(--text-muted)] inline-flex items-center justify-center cursor-pointer hover:bg-[var(--sidebar-hover)] hover:text-[var(--text)] transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Desktop expand button when sidebar is collapsed */}
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open sidebar"
                title="Open sidebar"
                className="hidden lg:inline-flex w-9 h-9 rounded-lg text-[var(--text-muted)] items-center justify-center cursor-pointer hover:bg-[var(--sidebar-hover)] hover:text-[var(--text)] transition-colors"
              >
                <PanelLeft className="w-[18px] h-[18px]" />
              </button>
            )}

            <button
              type="button"
              onClick={handleNewChat}
              className={`font-brand text-[17.5px] font-semibold tracking-tight text-[var(--text)] cursor-pointer hover:opacity-80 transition-opacity whitespace-nowrap px-1 ${
                sidebarOpen ? 'lg:hidden' : ''
              }`}
            >
              Akuru AI
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className={sidebarOpen ? 'lg:hidden' : ''}>
              {authUser ? (
                <div ref={accountMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((v) => !v)}
                    aria-haspopup="menu"
                    aria-expanded={accountMenuOpen}
                    title={authUser.email || 'Google account'}
                    className="h-8 pl-1 pr-2.5 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-soft)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {authUser.photoURL ? (
                      <img
                        src={authUser.photoURL}
                        alt={authUser.displayName || 'User'}
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-[#0f4c81] text-[#e8f0fe] text-[11.5px] font-semibold inline-flex items-center justify-center shrink-0">
                        {(authUser.displayName || authUser.email || 'U').slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span className="hidden sm:inline text-[12px] font-medium text-[var(--text)] max-w-[100px] truncate">
                      {authUser.displayName?.split(' ')[0] || 'Account'}
                    </span>
                  </button>

                  {accountMenuOpen && (
                    <div
                      role="menu"
                      className="akuru-modal-enter absolute right-0 top-[calc(100%+8px)] z-50 w-[240px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-1.5 flex flex-col gap-0.5"
                    >
                      <div className="px-3 py-2 border-b border-[var(--border)]/70 mb-0.5">
                        <div className="text-[13px] font-semibold text-[var(--text)] truncate">
                          {authUser.displayName || 'Signed in'}
                        </div>
                        <div className="text-[11.5px] text-[var(--text-muted)] truncate">
                          {authUser.email}
                        </div>
                        {driveFileMeta && (
                          <div className="text-[10.5px] text-[var(--emerald)] mt-1 inline-flex items-center gap-1">
                            <Cloud className="w-3 h-3" />
                            <span>Drive file linked</span>
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={driveBusy}
                        onClick={() => {
                          setAccountMenuOpen(false);
                          setDriveConfirm('save');
                        }}
                        className="w-full rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[var(--text)] hover:bg-[var(--sidebar-hover)] inline-flex items-center gap-2.5 cursor-pointer disabled:opacity-50"
                      >
                        <CloudUpload className="w-4 h-4 text-[var(--accent)] shrink-0" />
                        <span>Save preferences to Drive</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={driveBusy}
                        onClick={() => {
                          setAccountMenuOpen(false);
                          void handleLoadDrivePreferences();
                        }}
                        className="w-full rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[var(--text)] hover:bg-[var(--sidebar-hover)] inline-flex items-center gap-2.5 cursor-pointer disabled:opacity-50"
                      >
                        <CloudDownload className="w-4 h-4 text-[var(--accent)] shrink-0" />
                        <span>Load from Drive</span>
                      </button>
                      {driveFileMeta && (
                        <button
                          type="button"
                          role="menuitem"
                          disabled={driveBusy}
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setDriveConfirm('delete');
                          }}
                          className="w-full rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[var(--coral)] hover:bg-[var(--sidebar-hover)] inline-flex items-center gap-2.5 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4 shrink-0" />
                          <span>Delete Drive file</span>
                        </button>
                      )}
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          void handleGoogleSignOut();
                        }}
                        className="w-full rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--sidebar-hover)] inline-flex items-center gap-2.5 cursor-pointer border-t border-[var(--border)]/60 mt-0.5 pt-2"
                      >
                        <LogOut className="w-4 h-4 shrink-0" />
                        <span>Log out</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <GoogleSignInButton
                  onClick={() => void handleGoogleSignIn()}
                  disabled={isAuthSigningIn}
                  label={isAuthSigningIn ? 'Signing in…' : 'Log in'}
                  compact
                />
              )}
            </div>

            <button
              type="button"
              onClick={onBackToConverter}
              className="h-8 px-2.5 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--surface-soft)] transition-colors whitespace-nowrap"
              title="Back to Converter"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Converter</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label="Toggle theme"
              className="w-8 h-8 rounded-full text-[var(--text-muted)] inline-flex items-center justify-center cursor-pointer hover:bg-[var(--sidebar-hover)] hover:text-[var(--text)] transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="w-[17px] h-[17px]" />
              ) : (
                <Moon className="w-[17px] h-[17px]" />
              )}
            </button>
          </div>
        </header>

        {/* Empty Centered Hero (Screenshot 1) vs Active Conversation (Screenshot 2) */}
        {!hasMessages ? (
          <main className="flex-1 min-h-0 flex flex-col items-center justify-center px-4 sm:px-6 pb-16">
            <div className="w-full max-w-[740px] flex flex-col items-center gap-6">
              <h1 className="font-brand font-medium tracking-tight text-[clamp(26px,3.6vw,34px)] text-[var(--text)] text-center leading-tight">
                Where should we begin?
              </h1>

              {composerNode}

              <button
                type="button"
                onClick={() => void sendPrompt('What can you do?')}
                className="h-9 px-4 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-soft)] text-[13px] font-medium text-[var(--text)] cursor-pointer transition-colors"
              >
                What can you do?
              </button>
            </div>
          </main>
        ) : (
          <>
            <main
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="thin-scroll flex-1 min-h-0 overflow-y-auto"
            >
              <div className="w-full max-w-[740px] mx-auto px-4 sm:px-6 pt-4 pb-8 flex flex-col gap-7">
                {activeThread.messages.map((msg, idx) => {
                  const userTurns = activeThread.messages
                    .slice(0, idx + 1)
                    .filter((m) => m.role === 'user').length;
                  const allowFollowUps =
                    userTurns >= 3 || (msg.role === 'assistant' && msg.content.length >= 260);
                  return (
                    <ChatMessageItem
                      key={msg.id}
                      msg={msg}
                      prevUserPrompt={
                        msg.role === 'assistant' && idx > 0
                          ? activeThread.messages[idx - 1]?.content
                          : undefined
                      }
                      showSuggestions={allowFollowUps}
                      isLast={idx === activeThread.messages.length - 1}
                      isGenerating={isGenerating}
                      isCopied={copiedMsgId === msg.id}
                      isSpeaking={speakingMsgId === msg.id}
                      onCopy={handleCopyMessage}
                      onFeedback={handleFeedback}
                      onShare={handleShareMessage}
                      onToggleSpeak={handleToggleSpeak}
                      onRegenerate={handleRegenerate}
                      onSuggestionClick={handleSuggestionClick}
                      onOpenImageStudio={setStudioImage}
                    />
                  );
                })}
              </div>
            </main>

            <footer className="px-3 sm:px-6 pt-2 pb-[calc(1.35rem+env(safe-area-inset-bottom,0px))] sm:pb-[calc(1.85rem+env(safe-area-inset-bottom,0px))] shrink-0 bg-[var(--bg)]">
              {composerNode}
            </footer>
          </>
        )}
      </div>

      {/* Permissions & Privacy Modal */}
      {permissionsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="akuruPermsTitle"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPermissionsOpen(false);
          }}
          className="fixed inset-0 z-70 bg-black/55 flex items-center justify-center p-4"
        >
          <div className="akuru-modal-enter w-full max-w-[460px] max-h-[88dvh] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-[18px] h-[18px]" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="akuruPermsTitle"
                    className="font-brand text-[17px] font-semibold text-[var(--text)] leading-tight"
                  >
                    Permissions &amp; storage
                  </h2>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Manage what Akuru AI can access on your device.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPermissionsOpen(false)}
                aria-label="Close permissions"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-soft)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2.5 overflow-y-auto thin-scroll pr-0.5">
              {/* Microphone */}
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 py-3 flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Mic className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-medium text-[var(--text)]">Microphone</div>
                    <div className="text-[12px] text-[var(--text-muted)]">
                      Voice typing in English and Sinhala.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={permBusy || permSnapshot?.microphone === 'granted'}
                  onClick={() => {
                    setPermBusy(true);
                    void requestMicrophonePermission().then((state) => {
                      setPermSnapshot((prev) =>
                        prev ? { ...prev, microphone: state } : null
                      );
                      setPermBusy(false);
                      onNotify(
                        state === 'granted'
                          ? 'Microphone enabled'
                          : state === 'denied'
                            ? 'Microphone blocked — allow it in browser settings'
                            : 'Microphone permission unavailable'
                      );
                    });
                  }}
                  className={`h-8 px-3 rounded-full text-[12px] font-medium shrink-0 transition-colors ${
                    permSnapshot?.microphone === 'granted'
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)] cursor-default'
                      : 'bg-[var(--accent)] text-[var(--orange-text)] hover:bg-[var(--orange-hover)] cursor-pointer disabled:opacity-60'
                  }`}
                >
                  {permSnapshot?.microphone === 'granted'
                    ? 'Allowed'
                    : permSnapshot?.microphone === 'denied'
                      ? 'Blocked'
                      : 'Allow'}
                </button>
              </div>

              {/* Location */}
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 py-3 flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <MapPin className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-medium text-[var(--text)]">Location</div>
                    <div className="text-[12px] text-[var(--text-muted)]">
                      Accurate local weather, time &amp; SOS alerts.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isLocating}
                  onClick={() => {
                    if (savedLocation) handleClearLocation();
                    else void handleEnableLocation();
                  }}
                  className={`h-8 px-3 rounded-full text-[12px] font-medium shrink-0 cursor-pointer transition-colors ${
                    savedLocation
                      ? 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--sidebar-hover)]'
                      : 'bg-[var(--accent)] text-[var(--orange-text)] hover:bg-[var(--orange-hover)]'
                  }`}
                >
                  {savedLocation ? 'Turn off' : isLocating ? 'Locating…' : 'Allow'}
                </button>
              </div>

              {/* Local Browser Storage */}
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 py-3 flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <HardDrive className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-medium text-[var(--text)]">
                      Device storage
                    </div>
                    <div className="text-[12px] text-[var(--text-muted)]">
                      Saves chats &amp; daily image limits locally
                      {permSnapshot?.storageUsageMb !== null && permSnapshot?.storageUsageMb !== undefined
                        ? ` (${permSnapshot.storageUsageMb} MB used)`
                        : '.'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={Boolean(permSnapshot?.storagePersisted)}
                  onClick={() => {
                    void requestPersistentBrowserStorage().then((ok) => {
                      setPermSnapshot((prev) =>
                        prev ? { ...prev, storagePersisted: ok } : null
                      );
                      onNotify(
                        ok
                          ? 'Persistent browser storage enabled'
                          : 'Browser kept standard local storage'
                      );
                    });
                  }}
                  className={`h-8 px-3 rounded-full text-[12px] font-medium shrink-0 transition-colors ${
                    permSnapshot?.storagePersisted
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)] cursor-default'
                      : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] hover:bg-[var(--sidebar-hover)] cursor-pointer'
                  }`}
                >
                  {permSnapshot?.storagePersisted ? 'Protected' : 'Protect'}
                </button>
              </div>

              {/* Google Sign-In & Drive Sync */}
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 py-3 flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Cloud className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-medium text-[var(--text)]">
                        Google Drive preferences
                      </div>
                      <div className="text-[12px] text-[var(--text-muted)] leading-relaxed">
                        {authUser
                          ? `Connected as ${authUser.email}. Only accesses ${DRIVE_PREFS_FILENAME}.`
                          : 'Sign in with Google to save your personal preferences in your own Google Drive.'}
                      </div>
                    </div>
                  </div>
                </div>
                {authUser ? (
                  <div className="flex flex-wrap items-center gap-1.5 pl-6">
                    <button
                      type="button"
                      disabled={driveBusy}
                      onClick={() => setDriveConfirm('save')}
                      className="h-7 px-3 rounded-full bg-[var(--accent)] text-[var(--orange-text)] text-[12px] font-medium cursor-pointer hover:bg-[var(--orange-hover)] disabled:opacity-50"
                    >
                      {driveFileMeta ? 'Update Drive copy' : 'Save to Drive'}
                    </button>
                    <button
                      type="button"
                      disabled={driveBusy}
                      onClick={() => void handleLoadDrivePreferences()}
                      className="h-7 px-3 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] text-[12px] font-medium cursor-pointer hover:bg-[var(--sidebar-hover)] disabled:opacity-50"
                    >
                      Load
                    </button>
                    {driveFileMeta && (
                      <button
                        type="button"
                        disabled={driveBusy}
                        onClick={() => setDriveConfirm('delete')}
                        className="h-7 px-3 rounded-full text-[var(--coral)] text-[12px] font-medium cursor-pointer hover:bg-[var(--sidebar-hover)] disabled:opacity-50"
                      >
                        Delete file
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleGoogleSignOut()}
                      className="h-7 px-2.5 rounded-full text-[var(--text-muted)] text-[12px] font-medium cursor-pointer hover:text-[var(--text)]"
                    >
                      Sign out
                    </button>
                  </div>
                ) : (
                  <div className="pl-6 flex flex-col gap-1.5 items-start">
                    <GoogleSignInButton
                      onClick={() => void handleGoogleSignIn()}
                      disabled={isAuthSigningIn}
                      label={isAuthSigningIn ? 'Signing in…' : 'Sign in with Google'}
                      compact
                    />
                    {authNotice && (
                      <div className="text-[11.5px] text-[var(--coral)] leading-snug">
                        {authNotice}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border)]/70">
              <a
                href="/ai-privacy.html"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[12.5px] font-medium text-[var(--accent)] hover:underline"
              >
                Read Akuru AI Privacy Policy
              </a>
              <button
                type="button"
                onClick={() => setPermissionsOpen(false)}
                className="h-8 px-4 rounded-full bg-[var(--accent)] text-[var(--orange-text)] text-[12.5px] font-medium cursor-pointer hover:bg-[var(--orange-hover)] transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Explicit Confirmation Modal for Google Drive Mutations */}
      {driveConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="akuruDriveConfirmTitle"
          onClick={(e) => {
            if (e.target === e.currentTarget && !driveBusy) setDriveConfirm(null);
          }}
          className="fixed inset-0 z-80 bg-black/60 flex items-center justify-center p-4"
        >
          <div className="akuru-modal-enter w-full max-w-[410px] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-3.5">
            <h2
              id="akuruDriveConfirmTitle"
              className="font-brand text-[17px] font-semibold text-[var(--text)]"
            >
              {driveConfirm === 'delete'
                ? 'Delete preferences file from Google Drive?'
                : driveFileMeta
                  ? 'Update preferences in Google Drive?'
                  : 'Save preferences to Google Drive?'}
            </h2>
            <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">
              {driveConfirm === 'delete' ? (
                <>
                  This will permanently remove <strong>{DRIVE_PREFS_FILENAME}</strong> from your
                  Google Drive. Your local chats and settings on this device will stay untouched.
                </>
              ) : driveFileMeta ? (
                <>
                  This will overwrite <strong>{DRIVE_PREFS_FILENAME}</strong> in your Google Drive
                  with your current language preference, answer style, memory notes, image size,
                  quality, and voice language.
                </>
              ) : (
                <>
                  This will create <strong>{DRIVE_PREFS_FILENAME}</strong> in your Google Drive
                  containing your personal Akuru AI preferences (language, style, notes, image
                  settings, and voice language).
                </>
              )}
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={driveBusy}
                onClick={() => setDriveConfirm(null)}
                className="h-9 px-4 rounded-full border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] text-[13px] font-medium cursor-pointer hover:bg-[var(--sidebar-hover)] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={driveBusy}
                onClick={() =>
                  void (driveConfirm === 'delete'
                    ? handleConfirmDeleteDrivePreferences()
                    : handleConfirmSaveDrivePreferences())
                }
                className={`h-9 px-4 rounded-full text-[13px] font-medium cursor-pointer disabled:opacity-50 ${
                  driveConfirm === 'delete'
                    ? 'bg-[var(--coral)] text-[var(--coral-text)]'
                    : 'bg-[var(--accent)] text-[var(--orange-text)] hover:bg-[var(--orange-hover)]'
                }`}
              >
                {driveBusy
                  ? 'Working…'
                  : driveConfirm === 'delete'
                    ? 'Delete file'
                    : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Full-Size Image Viewer & Editing Studio */}
      {studioImage && (
        <ImageStudioModal
          image={studioImage}
          gallery={(activeThread?.messages || [])
            .filter((m) => Boolean(m.generatedImage))
            .map((m): StudioThumbnailItem => {
              const gi = m.generatedImage!;
              const ratio: AiImageAspectRatio = VALID_STUDIO_RATIOS.has(
                gi.aspectRatio as AiImageAspectRatio
              )
                ? (gi.aspectRatio as AiImageAspectRatio)
                : '1:1';
              return {
                id: `msg-${m.id}`,
                messageId: m.id,
                dataUrl: gi.dataUrl,
                prompt: gi.prompt,
                aspectRatio: ratio,
                quality: gi.quality,
              };
            })}
          quota={imageQuota}
          userId={authUser?.uid}
          onQuotaUpdate={setImageQuota}
          onSaveToChat={handleSaveStudioImage}
          onNotify={onNotify}
          onClose={() => setStudioImage(null)}
        />
      )}

      {/* Live Pure Voice-to-Voice Speech Mode */}
      <VoiceChatModal
        open={voiceChatOpen}
        speechLang={speechLang}
        onChangeSpeechLang={setSpeechLang}
        memoryPayload={buildMemoryPayload(memory)}
        locationPayload={buildLocationPayload(savedLocation)}
        onClose={() => setVoiceChatOpen(false)}
        onNotify={onNotify}
      />
    </div>
  );
};
