import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  FileJson,
  HelpCircle,
  Info,
  Keyboard,
  Languages,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Smile,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type { Conversation, TabName, WordCategory } from '../types';
import { bucketLabel, DATE_BUCKETS } from '../utils/storage';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarProps {
  conversations: Conversation[];
  activeConvId: string | null;
  open: boolean;
  onClose: () => void;
  onNewConversation: () => void;
  onSelectConversation: (id: string) => void;
  onQuickCopyDraft: (conv: Conversation) => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onOpenExport: (tab: 'txt' | 'backup') => void;
  onClearAll: () => void;
  onQuickJumpLibrary: (tab: TabName, wordCat?: WordCategory) => void;
  onOpenAiChat?: () => void;
}

function formatShortTime(ts: number): string {
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'Yesterday';
  return `${diffDay}d ago`;
}

interface RenameInlineFormProps {
  initialTitle: string;
  onCommit: (value: string) => void;
  onCancel: () => void;
}

const RenameInlineForm: React.FC<RenameInlineFormProps> = ({
  initialTitle,
  onCommit,
  onCancel,
}) => {
  const [val, setVal] = useState(initialTitle);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const readyToBlurRef = useRef(false);

  useEffect(() => {
    let rafId = 0;
    let timerId = 0;
    rafId = requestAnimationFrame(() => {
      timerId = window.setTimeout(() => {
        const el = inputRef.current;
        if (!el) return;
        try {
          el.focus({ preventScroll: true });
        } catch {
          el.focus();
        }
        el.select();
        readyToBlurRef.current = true;
      }, 60);
    });
    return () => {
      cancelAnimationFrame(rafId);
      if (timerId) window.clearTimeout(timerId);
    };
  }, []);

  return (
    <div className="akuru-inline-in flex items-center gap-1.5">
      <input
        ref={inputRef}
        type="text"
        maxLength={48}
        value={val}
        aria-label="Rename draft"
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => setVal(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onCommit(val);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            onCancel();
          }
        }}
        onBlur={() => {
          if (readyToBlurRef.current) onCommit(val);
        }}
        className="flex-1 min-w-0 rounded-md border border-[var(--accent)] bg-[var(--surface)] text-[var(--text)] px-2.5 py-1.5 font-si text-[16px] sm:text-[13px] outline-none"
      />
      <button
        type="button"
        title="Save"
        aria-label="Save name"
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onCommit(val);
        }}
        className="w-8 h-8 sm:w-7 sm:h-7 rounded-full inline-flex items-center justify-center bg-[var(--accent)] text-[var(--orange-text)] cursor-pointer shrink-0 active:opacity-80"
      >
        <Check className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        title="Cancel"
        aria-label="Cancel rename"
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onCancel();
        }}
        className="w-8 h-8 sm:w-7 sm:h-7 rounded-full inline-flex items-center justify-center bg-[var(--surface-soft)] text-[var(--text-muted)] cursor-pointer shrink-0 active:opacity-80"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

const QUICK_LINKS: {
  label: string;
  tab: TabName;
  cat?: WordCategory;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { label: 'Letters & Conjuncts', tab: 'words', cat: 'letters', icon: Languages },
  { label: 'Hal & Kombu', tab: 'words', cat: 'halKombu', icon: BookOpen },
  { label: 'Tricky Words', tab: 'words', cat: 'words', icon: Sparkles },
  { label: 'Greetings & Wishes', tab: 'words', cat: 'phrases', icon: MessageSquare },
  { label: 'Emoji Keyboard', tab: 'emoji', icon: Smile },
  { label: 'Typing Guide', tab: 'guide', icon: Keyboard },
];

export const Sidebar: React.FC<SidebarProps> = React.memo(({
  conversations,
  activeConvId,
  open,
  onClose,
  onNewConversation,
  onSelectConversation,
  onQuickCopyDraft,
  onRenameConversation,
  onDeleteConversation,
  onOpenExport,
  onClearAll,
  onQuickJumpLibrary,
  onOpenAiChat,
}) => {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const clearTimerRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && editingId === null) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, editingId, onClose]);

  useEffect(() => {
    return () => {
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const query = search.trim().toLowerCase();
  const filtered = conversations.filter(
    (c) =>
      !query ||
      c.title.toLowerCase().includes(query) ||
      c.input.toLowerCase().includes(query) ||
      c.output.toLowerCase().includes(query)
  );

  const grouped: Partial<Record<(typeof DATE_BUCKETS)[number], Conversation[]>> = {};
  for (const c of filtered) {
    const label = bucketLabel(c.updatedAt || Date.now());
    if (!grouped[label]) grouped[label] = [];
    grouped[label]!.push(c);
  }

  const startRename = (conv: Conversation, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingId(conv.id);
  };

  const commitRename = (id: string, nextTitle: string) => {
    setEditingId((curr) => (curr === id ? null : curr));
    onRenameConversation(id, nextTitle);
  };

  const cancelRename = () => {
    setEditingId(null);
  };

  const handleQuickCopy = (conv: Conversation, e: React.MouseEvent) => {
    e.stopPropagation();
    onQuickCopyDraft(conv);
    setCopiedId(conv.id);
    if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => setCopiedId(null), 1100);
  };

  const handleClearAllClick = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = window.setTimeout(() => setConfirmClear(false), 3000);
      return;
    }
    if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
    setConfirmClear(false);
    setEditingId(null);
    onClearAll();
  };

  return (
    <>
      {/* Clean solid translucent backdrop (opacity-only GPU transition) */}
      <div
        onClick={onClose}
        aria-hidden={!open}
        className={`fixed inset-0 z-40 bg-black/40 will-change-[opacity] transition-opacity duration-200 ease-out ${
          open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      <div
        aria-hidden={!open}
        className={`akuru-sidebar-wrap ${open ? 'drawer-open' : ''}`}
      >
        <aside
          aria-label="Drafts and navigation menu"
          className="akuru-sidebar pt-safe pb-safe flex flex-col overflow-hidden"
        >
          {/* Drawer Header (Google style: title + clean X button) */}
          <div className="h-[56px] sm:h-[60px] px-4 border-b border-[var(--border)] flex items-center justify-between shrink-0">
            <span className="font-brand text-[19px] font-semibold tracking-tight text-[var(--text)]">
              Akuru
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close menu"
              title="Close menu"
              className="w-9 h-9 rounded-full inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--sidebar-hover)] cursor-pointer transition-colors duration-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Primary Action + Search */}
          <div className="px-3 pt-3 pb-2 flex flex-col gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                onNewConversation();
              }}
              className="w-full h-10 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] px-4 text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer hover:opacity-90 active:opacity-75 transition-opacity duration-100"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>New draft</span>
            </button>

            <div className="relative">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search drafts"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] py-2 pl-9 pr-3 text-[16px] sm:text-[13px] outline-none focus:border-[var(--accent)] placeholder:text-[var(--text-muted)]"
              />
            </div>
          </div>

          {/* Scrollable middle: Saved Drafts + Quick Access list */}
          <div className="thin-scroll flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-2 pb-3 flex flex-col">
            {/* Saved Drafts */}
            <div className="flex flex-col gap-0.5 pb-2">
              {filtered.length === 0 ? (
                <div className="text-[var(--text-muted)] text-[13px] px-3 py-3">
                  No matching drafts.
                </div>
              ) : (
                DATE_BUCKETS.map((label) => {
                  const items = grouped[label];
                  if (!items || items.length === 0) return null;
                  return (
                    <div key={label} className="flex flex-col gap-0.5">
                      <div className="text-[11.5px] font-medium text-[var(--text-muted)] px-3 pt-2.5 pb-1">
                        {label}
                      </div>
                      {items.map((c) => {
                        const isActive = c.id === activeConvId;
                        const isEditing = c.id === editingId;
                        const isCopied = copiedId === c.id;
                        const modeLabel = c.mode === 'english' ? 'EN → SI' : 'Singlish';
                        const hasText = Boolean(c.output || c.input);

                        return (
                          <div
                            key={c.id}
                            onClick={() => {
                              if (!isEditing) onSelectConversation(c.id);
                            }}
                            className={`group rounded-full px-3 py-2 cursor-pointer transition-colors duration-100 ${
                              isActive
                                ? 'bg-[var(--sidebar-active)]'
                                : 'hover:bg-[var(--sidebar-hover)] active:bg-[var(--sidebar-hover)]'
                            }`}
                          >
                            {isEditing ? (
                              <RenameInlineForm
                                initialTitle={c.title}
                                onCommit={(val) => commitRename(c.id, val)}
                                onCancel={cancelRename}
                              />
                            ) : (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  title={hasText ? 'Copy Sinhala output' : 'Empty draft'}
                                  aria-label={`Copy ${c.title}`}
                                  onClick={(e) => handleQuickCopy(c, e)}
                                  className={`w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors duration-100 ${
                                    isCopied
                                      ? 'text-[var(--emerald)]'
                                      : 'text-[var(--text-muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--text)]'
                                  }`}
                                >
                                  {isCopied ? (
                                    <Check className="w-3.5 h-3.5" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>

                                <div className="flex-1 min-w-0">
                                  <div
                                    title="Double-click to rename"
                                    onDoubleClick={(e) => startRename(c, e)}
                                    className={`font-si text-[13.5px] font-medium leading-snug truncate ${
                                      isActive ? 'text-[var(--accent)]' : 'text-[var(--text)]'
                                    }`}
                                  >
                                    {c.title}
                                  </div>
                                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                                    <span>{formatShortTime(c.updatedAt)}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{modeLabel}</span>
                                  </div>
                                </div>

                                <div className="flex items-center shrink-0 opacity-90 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity duration-100">
                                  <button
                                    type="button"
                                    title="Rename"
                                    aria-label={`Rename ${c.title}`}
                                    onClick={(e) => startRename(c, e)}
                                    className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-soft)] cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Delete"
                                    aria-label={`Delete ${c.title}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onDeleteConversation(c.id);
                                    }}
                                    className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--coral)] hover:bg-[var(--surface-soft)] cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </div>

            {/* Clean Google-style navigation list for Quick Access */}
            <div className="mt-2 pt-2 border-t border-[var(--border)] flex flex-col gap-0.5">
              <div className="text-[11.5px] font-medium text-[var(--text-muted)] px-3 pt-1 pb-1">
                Quick access
              </div>
              {QUICK_LINKS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => onQuickJumpLibrary(item.tab, item.cat)}
                    className="w-full h-10 px-3 rounded-full text-[13.5px] font-medium text-[var(--text)] flex items-center gap-3 cursor-pointer hover:bg-[var(--sidebar-hover)] active:bg-[var(--sidebar-hover)] transition-colors duration-100 text-left"
                  >
                    <Icon className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
              {onOpenAiChat && (
                <button
                  type="button"
                  onClick={onOpenAiChat}
                  className="w-full h-10 px-3 rounded-full text-[13.5px] font-medium text-[var(--accent)] flex items-center gap-3 cursor-pointer hover:bg-[var(--sidebar-hover)] active:bg-[var(--sidebar-hover)] transition-colors duration-100 text-left"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span className="truncate">AI Chat</span>
                </button>
              )}
            </div>

            {/* Clear site navigation for guides, troubleshooting & trust pages */}
            <nav
              aria-label="Guides and site pages"
              className="mt-2 pt-2 border-t border-[var(--border)] flex flex-col gap-0.5"
            >
              <div className="text-[11.5px] font-medium text-[var(--text-muted)] px-3 pt-1 pb-1">
                Guides &amp; info
              </div>
              <a
                href="/guide.html"
                className="w-full h-9 px-3 rounded-full text-[13px] font-medium text-[var(--text)] flex items-center gap-3 hover:bg-[var(--sidebar-hover)] transition-colors duration-100 no-underline"
              >
                <BookOpen className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                <span className="truncate">Typing Guide</span>
              </a>
              <a
                href="/sinhala-keyboard-tips.html"
                className="w-full h-9 px-3 rounded-full text-[13px] font-medium text-[var(--text)] flex items-center gap-3 hover:bg-[var(--sidebar-hover)] transition-colors duration-100 no-underline"
              >
                <Keyboard className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                <span className="truncate">Keyboard Tips</span>
              </a>
              <a
                href="/sinhala-unicode-troubleshooting.html"
                className="w-full h-9 px-3 rounded-full text-[13px] font-medium text-[var(--text)] flex items-center gap-3 hover:bg-[var(--sidebar-hover)] transition-colors duration-100 no-underline"
              >
                <Wrench className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                <span className="truncate">Fix Broken Text</span>
              </a>
              <a
                href="/faq.html"
                className="w-full h-9 px-3 rounded-full text-[13px] font-medium text-[var(--text)] flex items-center gap-3 hover:bg-[var(--sidebar-hover)] transition-colors duration-100 no-underline"
              >
                <HelpCircle className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                <span className="truncate">FAQ</span>
              </a>
              <a
                href="/about.html"
                className="w-full h-9 px-3 rounded-full text-[13px] font-medium text-[var(--text)] flex items-center gap-3 hover:bg-[var(--sidebar-hover)] transition-colors duration-100 no-underline"
              >
                <Info className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                <span className="truncate">About &amp; Contact</span>
              </a>
              <a
                href="/privacy.html"
                className="w-full h-9 px-3 rounded-full text-[13px] font-medium text-[var(--text)] flex items-center gap-3 hover:bg-[var(--sidebar-hover)] transition-colors duration-100 no-underline"
              >
                <ShieldCheck className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                <span className="truncate">Privacy Policy</span>
              </a>
            </nav>
          </div>

          {/* Bottom Utilities */}
          <div className="bg-[var(--sidebar-bottom)] border-t border-[var(--border)] p-3 flex flex-col gap-2 shrink-0">
            <PWAInstallButton variant="sidebar" />

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onOpenExport('txt')}
                className="h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] text-[12.5px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-100 hover:bg-[var(--sidebar-hover)] whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Export .txt</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenExport('backup')}
                className="h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] text-[12.5px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-100 hover:bg-[var(--sidebar-hover)] whitespace-nowrap"
              >
                <FileJson className="w-3.5 h-3.5 shrink-0" />
                <span>Backup</span>
              </button>
            </div>

            <div className="flex items-center justify-between text-[11.5px] text-[var(--text-muted)] px-1.5 pt-0.5">
              <span className="font-mono-tabular">{conversations.length} saved</span>
              <button
                type="button"
                onClick={handleClearAllClick}
                className={`text-[11.5px] font-medium px-2 py-0.5 rounded-md cursor-pointer transition-colors duration-100 ${
                  confirmClear
                    ? 'bg-[var(--coral)] text-[var(--coral-text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--coral)] hover:bg-[var(--sidebar-hover)]'
                }`}
              >
                {confirmClear ? 'Confirm clear?' : 'Clear all'}
              </button>
            </div>
          </div>
        </aside>
      </div>
    </>
  );
});
Sidebar.displayName = 'Sidebar';
