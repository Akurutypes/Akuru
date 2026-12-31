import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Copy,
  Download,
  FileJson,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Conversation, TabName, WordCategory } from '../types';
import { bucketLabel, DATE_BUCKETS, spawnRipple } from '../utils/storage';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarProps {
  conversations: Conversation[];
  activeConvId: string | null;
  desktopCollapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onToggleSidebar: () => void;
  onNewConversation: () => void;
  onSelectConversation: (id: string) => void;
  onQuickCopyDraft: (conv: Conversation) => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onOpenExport: (tab: 'txt' | 'backup') => void;
  onClearAll: () => void;
  onQuickJumpLibrary: (tab: TabName, wordCat?: WordCategory) => void;
}

const DRAFT_CARD_CLASSES = [
  'akuru-draft-card-0',
  'akuru-draft-card-1',
  'akuru-draft-card-2',
];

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

export const Sidebar: React.FC<SidebarProps> = React.memo(({
  conversations,
  activeConvId,
  desktopCollapsed,
  mobileOpen,
  onCloseMobile,
  onToggleSidebar,
  onNewConversation,
  onSelectConversation,
  onQuickCopyDraft,
  onRenameConversation,
  onDeleteConversation,
  onOpenExport,
  onClearAll,
  onQuickJumpLibrary,
}) => {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const clearTimerRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editingId && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [editingId]);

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
    setDraftTitle(conv.title);
  };

  const commitRename = (id: string) => {
    if (editingId !== id) return;
    setEditingId(null);
    onRenameConversation(id, draftTitle);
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
      {/* Mobile backdrop */}
      <div
        onClick={onCloseMobile}
        aria-hidden={!mobileOpen}
        className={`fixed inset-0 z-40 bg-black/65 md:backdrop-blur-[3px] transition-opacity duration-200 lg:hidden ${
          mobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      <div
        className={`akuru-sidebar-wrap ${desktopCollapsed ? 'desktop-collapsed' : ''} ${
          mobileOpen ? 'mobile-open' : ''
        }`}
      >
        {/* Floating white circular collapse button on seam (matches MOVEA reference) */}
        <button
          type="button"
          onClick={onToggleSidebar}
          title={desktopCollapsed ? 'Show drafts sidebar' : 'Hide drafts sidebar'}
          aria-label={desktopCollapsed ? 'Show drafts sidebar' : 'Hide drafts sidebar'}
          className={`hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-full bg-white text-[#17181c] shadow-[0_6px_18px_rgba(0,0,0,0.38)] cursor-pointer z-50 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-112 active:scale-90 fixed top-[104px] ${
            desktopCollapsed ? 'left-3' : 'left-[calc(var(--sidebar-w)-16px)]'
          }`}
        >
          <ChevronLeft
            className={`w-4 h-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              desktopCollapsed ? 'rotate-180' : 'rotate-0'
            }`}
          />
        </button>

        <aside
          aria-label="Drafts and quick access sidebar"
          className="akuru-sidebar pt-safe pb-safe flex flex-col overflow-hidden"
        >
          {/* Upper section: Saved drafts (echoes "New trailers") */}
          <div className="flex-1 min-h-0 flex flex-col gap-3 p-4 pb-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-brand text-[16px] font-bold text-[var(--text)]">
                Saved drafts
              </h2>
              <button
                type="button"
                onPointerDown={spawnRipple}
                onClick={() => {
                  setEditingId(null);
                  onNewConversation();
                }}
                className="group akuru-ripple-host akuru-btn-press inline-flex items-center gap-1 rounded-full bg-[var(--orange)] text-[var(--orange-text)] px-3 py-1.5 text-[12px] font-semibold cursor-pointer hover:bg-[var(--orange-hover)] whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 transition-transform duration-200 group-hover:rotate-90" />
                <span>New</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search drafts…"
                className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] py-2 pl-9 pr-3 text-[16px] sm:text-[12.5px] outline-none transition-all focus:border-[var(--orange)] placeholder:text-[var(--text-muted)] placeholder:opacity-75"
              />
            </div>

            <div className="thin-scroll flex-1 overflow-y-auto overflow-x-hidden flex flex-col gap-2 pr-0.5">
              {filtered.length === 0 ? (
                <div className="text-[var(--text-muted)] text-[12.5px] px-1 py-4">
                  No matching drafts.
                </div>
              ) : (
                DATE_BUCKETS.map((label) => {
                  const items = grouped[label];
                  if (!items || items.length === 0) return null;
                  return (
                    <div key={label} className="flex flex-col gap-2">
                      <div className="text-[11px] font-medium text-[var(--text-muted)] px-1 pt-1">
                        {label}
                      </div>
                      {items.map((c, idx) => {
                        const isActive = c.id === activeConvId;
                        const isEditing = c.id === editingId;
                        const isCopied = copiedId === c.id;
                        const cardBg = DRAFT_CARD_CLASSES[idx % DRAFT_CARD_CLASSES.length];
                        const modeLabel = c.mode === 'english' ? 'EN → SI' : 'Singlish';
                        const hasText = Boolean(c.output || c.input);

                        return (
                          <div
                            key={c.id}
                            onClick={() => {
                              if (!isEditing) onSelectConversation(c.id);
                            }}
                            style={{ animationDelay: `${Math.min(idx * 35, 180)}ms` }}
                            className={`akuru-draft-enter group rounded-[16px] border p-2.5 cursor-pointer transition-[border-color,transform] duration-150 md:hover:-translate-y-0.5 active:scale-[0.98] ${cardBg} ${
                              isActive
                                ? 'border-[var(--orange)]/70 shadow-[0_0_0_1px_rgba(241,124,76,0.28)]'
                                : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            {isEditing ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  ref={renameInputRef}
                                  type="text"
                                  maxLength={48}
                                  value={draftTitle}
                                  aria-label="Rename draft"
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={(e) => setDraftTitle(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      commitRename(c.id);
                                    } else if (e.key === 'Escape') {
                                      e.preventDefault();
                                      cancelRename();
                                    }
                                  }}
                                  onBlur={() => commitRename(c.id)}
                                  className="flex-1 min-w-0 rounded-lg border border-[var(--orange)] bg-[var(--surface-soft)] text-[var(--text)] px-2.5 py-1.5 font-si text-[13px] outline-none"
                                />
                                <button
                                  type="button"
                                  title="Save"
                                  aria-label="Save name"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    commitRename(c.id);
                                  }}
                                  className="w-7 h-7 rounded-full inline-flex items-center justify-center bg-[var(--emerald)] text-[#0d1c14] cursor-pointer shrink-0"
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
                                    cancelRename();
                                  }}
                                  className="w-7 h-7 rounded-full inline-flex items-center justify-center bg-[var(--btn-neutral)] text-[var(--text-muted)] cursor-pointer shrink-0"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2.5">
                                {/* Frosted circular quick-copy action (echoes MOVEA play circle) */}
                                <button
                                  type="button"
                                  title={hasText ? 'Copy Sinhala output' : 'Empty draft'}
                                  aria-label={`Copy ${c.title}`}
                                  onClick={(e) => handleQuickCopy(c, e)}
                                  className={`w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer transition-all active:scale-90 ${
                                    isCopied
                                      ? 'bg-[var(--emerald)] text-[#0d1c14]'
                                      : 'bg-white/12 text-[var(--text)] hover:bg-[var(--orange)] hover:text-[var(--orange-text)]'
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
                                    className="font-si text-[13.5px] font-semibold text-[var(--text)] leading-snug truncate"
                                  >
                                    {c.title}
                                  </div>
                                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] mt-0.5">
                                    <span>{formatShortTime(c.updatedAt)}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{modeLabel}</span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-0.5 shrink-0 opacity-85 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
                                  <button
                                    type="button"
                                    title="Rename"
                                    aria-label={`Rename ${c.title}`}
                                    onClick={(e) => startRename(c, e)}
                                    className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-white/10 cursor-pointer"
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
                                    className="akuru-wiggle-hover w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[#f06d6d] hover:bg-white/10 cursor-pointer transition-transform active:scale-85"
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
          </div>

          {/* Lower darker section: Colourful Quick Access pills (echoes MOVEA "Favourite genres") */}
          <div className="bg-[var(--sidebar-bottom)] border-t border-[var(--border)] p-4 flex flex-col gap-3">
            <h3 className="font-brand text-[14px] font-bold text-[var(--text)]">
              Quick access
            </h3>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onPointerDown={spawnRipple}
                onClick={() => onQuickJumpLibrary('words', 'letters')}
                className="akuru-ripple-host akuru-btn-press px-3 py-1.5 rounded-full text-[12px] font-semibold bg-[#7b6cf6] text-white cursor-pointer whitespace-nowrap"
              >
                Letters
              </button>
              <button
                type="button"
                onPointerDown={spawnRipple}
                onClick={() => onQuickJumpLibrary('words', 'halKombu')}
                className="akuru-ripple-host akuru-btn-press px-3 py-1.5 rounded-full text-[12px] font-semibold bg-[#f17c4c] text-[#181210] cursor-pointer whitespace-nowrap"
              >
                Hal &amp; Kombu
              </button>
              <button
                type="button"
                onPointerDown={spawnRipple}
                onClick={() => onQuickJumpLibrary('words', 'words')}
                className="akuru-ripple-host akuru-btn-press px-3 py-1.5 rounded-full text-[12px] font-semibold bg-[#9677f2] text-white cursor-pointer whitespace-nowrap"
              >
                Tricky Words
              </button>
              <button
                type="button"
                onPointerDown={spawnRipple}
                onClick={() => onQuickJumpLibrary('words', 'phrases')}
                className="akuru-ripple-host akuru-btn-press px-3 py-1.5 rounded-full text-[12px] font-semibold bg-[#ec7d56] text-[#181210] cursor-pointer whitespace-nowrap"
              >
                Greetings
              </button>
              <button
                type="button"
                onPointerDown={spawnRipple}
                onClick={() => onQuickJumpLibrary('emoji')}
                className="akuru-ripple-host akuru-btn-press px-3 py-1.5 rounded-full text-[12px] font-semibold bg-[#4bc3e8] text-[#0d1c24] cursor-pointer whitespace-nowrap"
              >
                Emojis
              </button>
              <button
                type="button"
                onPointerDown={spawnRipple}
                onClick={() => onQuickJumpLibrary('guide')}
                className="akuru-ripple-host akuru-btn-press px-3 py-1.5 rounded-full text-[12px] font-semibold bg-[var(--surface)] text-[var(--text-muted)] border border-[var(--border)] cursor-pointer hover:text-[var(--text)] whitespace-nowrap"
              >
                Key Guide
              </button>
            </div>

            <PWAInstallButton variant="sidebar" />

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onPointerDown={spawnRipple}
                onClick={() => onOpenExport('txt')}
                className="akuru-ripple-host h-8 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors hover:border-[var(--orange)] hover:text-[var(--orange)] whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Export .txt</span>
              </button>
              <button
                type="button"
                onPointerDown={spawnRipple}
                onClick={() => onOpenExport('backup')}
                className="akuru-ripple-host h-8 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors hover:border-[var(--violet)] hover:text-[#a89bfa] whitespace-nowrap"
              >
                <FileJson className="w-3.5 h-3.5 shrink-0" />
                <span>Backup</span>
              </button>
            </div>

            <div className="flex items-center justify-between text-[11.5px] text-[var(--text-muted)] px-1">
              <span className="font-mono-tabular">{conversations.length} saved</span>
              <button
                type="button"
                onClick={handleClearAllClick}
                className={`text-[11.5px] font-semibold px-2 py-0.5 rounded-full cursor-pointer transition-all active:scale-90 ${
                  confirmClear
                    ? 'bg-[#e85555] text-white akuru-pop'
                    : 'text-[var(--text-muted)] hover:text-[#f06d6d] hover:bg-[var(--surface)]'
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
