import React, { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import {
  CAT_ICONS,
  EMOJI_DATA_URL,
  FALLBACK_EMOJIS,
  GUIDE_ITEMS,
  HAL_KOMBU_GROUPS,
  HARD_DATA,
  SKIN_TONES,
} from '../data/sinhalaLibrary';
import type { EmojiGroupMap, EmojiItem, TabName, TapAction, WordCategory } from '../types';
import {
  loadCachedEmojiGroups,
  loadStoredRecentEmojis,
  loadStoredSkinTone,
  RECENT_EMOJIS_KEY,
  saveCachedEmojiGroups,
  SKIN_TONE_KEY,
  spawnRipple,
} from '../utils/storage';

interface LibrarySectionProps {
  activeTab: TabName;
  wordCat: WordCategory;
  tapAction: TapAction;
  onTabChange: (tab: TabName) => void;
  onWordCatChange: (cat: WordCategory) => void;
  onTapActionChange: (action: TapAction) => void;
  onItemTap: (text: string, isEmoji: boolean) => void;
  onStartProgress: () => void;
  onFinishProgress: () => void;
  onNotify: (msg: string) => void;
}

const TEST_FONT = '18px "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif';

function isFlagEmoji(str: string): boolean {
  return /[\u{1F1E6}-\u{1F1FF}]{2}/u.test(str);
}

function normalizeAndFilterEmojis(raw: unknown): {
  grouped: EmojiGroupMap;
  hiddenCount: number;
} {
  const grouped: EmojiGroupMap = {};
  const entries: [string, unknown][] = Array.isArray(raw)
    ? raw.map((g: { name?: string; emojis?: unknown }) => [g.name || '', g.emojis])
    : Object.entries((raw as Record<string, unknown>) || {});

  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 24;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let refWidth = 18;
  if (ctx) {
    ctx.font = TEST_FONT;
    refWidth = ctx.measureText('😀').width || 18;
  }

  const skipPixelScan =
    typeof window !== 'undefined' &&
    (window.matchMedia('(max-width: 767px)').matches ||
      window.matchMedia('(pointer: coarse)').matches);

  const isRenderable = (em: string): boolean => {
    if (!ctx || isFlagEmoji(em)) return true;
    ctx.font = TEST_FONT;
    const w = ctx.measureText(em).width;
    if (em.includes('\u200D') && w > refWidth * 1.45) return false;
    if (w <= 0) return false;
    if (skipPixelScan) return true;
    ctx.clearRect(0, 0, 24, 24);
    ctx.textBaseline = 'middle';
    ctx.fillText(em, 1, 13);
    const data = ctx.getImageData(0, 0, 24, 24).data;
    let nonEmpty = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 10) nonEmpty++;
    }
    return nonEmpty > 8;
  };

  let hiddenCount = 0;
  for (const [groupName, list] of entries) {
    if (!groupName || groupName === 'Component' || !Array.isArray(list)) continue;
    const valid: EmojiItem[] = [];
    for (const item of list as EmojiItem[]) {
      if (!item || !item.emoji) continue;
      if (isRenderable(item.emoji)) valid.push(item);
      else hiddenCount++;
    }
    if (valid.length) grouped[groupName] = valid;
  }
  return { grouped, hiddenCount };
}

const WORD_CATS: { id: WordCategory; label: string; activeClass: string }[] = [
  { id: 'letters', label: 'Letters & Conjuncts', activeClass: 'bg-[#7b6cf6] text-white' },
  { id: 'halKombu', label: 'Hal & Kombu (් / ේ)', activeClass: 'bg-[#f17c4c] text-[#181210]' },
  { id: 'words', label: 'Tricky Words', activeClass: 'bg-[#9677f2] text-white' },
  { id: 'phrases', label: 'Greetings & Wishes', activeClass: 'bg-[#ec7d56] text-[#181210]' },
];

export const LibrarySection: React.FC<LibrarySectionProps> = React.memo(({
  activeTab,
  wordCat,
  tapAction,
  onTabChange,
  onWordCatChange,
  onTapActionChange,
  onItemTap,
  onStartProgress,
  onFinishProgress,
  onNotify,
}) => {
  const [wordSearch, setWordSearch] = useState('');
  const [uiTab, setUiTab] = useState<TabName>(activeTab);
  const [uiWordCat, setUiWordCat] = useState<WordCategory>(wordCat);
  const [uiTapAction, setUiTapAction] = useState<TapAction>(tapAction);

  useEffect(() => setUiTab(activeTab), [activeTab]);
  useEffect(() => setUiWordCat(wordCat), [wordCat]);
  useEffect(() => setUiTapAction(tapAction), [tapAction]);

  // Emoji state
  const [emojiGroups, setEmojiGroups] = useState<EmojiGroupMap>({});
  const [emojiLoaded, setEmojiLoaded] = useState(false);
  const [emojiLoading, setEmojiLoading] = useState(false);
  const [hiddenCount, setHiddenCount] = useState(0);
  const [activeEmojiCat, setActiveEmojiCat] = useState('Smileys & Emotion');
  const [emojiSearch, setEmojiSearch] = useState('');
  const [showAllSearchEmojis, setShowAllSearchEmojis] = useState(false);
  const [activeTone, setActiveTone] = useState<string>(() => loadStoredSkinTone());
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => loadStoredRecentEmojis());
  const emojiScrollRef = useRef<HTMLDivElement | null>(null);
  const loadedOnceRef = useRef(false);
  const [visitedTabs, setVisitedTabs] = useState<Partial<Record<TabName, boolean>>>(() => ({
    [activeTab]: true,
  }));

  useEffect(() => {
    setVisitedTabs((prev) => (prev[activeTab] ? prev : { ...prev, [activeTab]: true }));
  }, [activeTab]);

  const allEmojisFlat = useMemo(() => Object.values(emojiGroups).flat(), [emojiGroups]);

  // Preserve outer window scroll strictly across any tab / sub-category switch (desktop only)
  const keepWindowScroll = (fn: () => void) => {
    if (window.matchMedia('(max-width: 767px)').matches) {
      fn();
      return;
    }
    const prevY = window.scrollY;
    fn();
    requestAnimationFrame(() => {
      if (Math.abs(window.scrollY - prevY) > 1) {
        window.scrollTo({ top: prevY, behavior: 'instant' as ScrollBehavior });
      }
    });
  };

  const handleSelectTab = (tab: TabName) => {
    setUiTab(tab);
    keepWindowScroll(() => {
      startTransition(() => {
        onTabChange(tab);
      });
    });
  };

  const handleSelectWordCat = (cat: WordCategory) => {
    setUiWordCat(cat);
    keepWindowScroll(() => {
      startTransition(() => {
        onWordCatChange(cat);
      });
    });
  };

  const handleSelectTapAction = (action: TapAction) => {
    setUiTapAction(action);
    keepWindowScroll(() => {
      startTransition(() => {
        onTapActionChange(action);
      });
    });
  };

  useEffect(() => {
    if (activeTab !== 'emoji' || loadedOnceRef.current) return;
    loadedOnceRef.current = true;
    let cancelled = false;

    const load = async () => {
      const cached = loadCachedEmojiGroups();
      if (cached && !cancelled) {
        setEmojiGroups(cached.grouped);
        setHiddenCount(cached.hiddenCount);
        setActiveEmojiCat((prev) =>
          cached.grouped[prev] ? prev : Object.keys(cached.grouped)[0] || 'Recents'
        );
        setEmojiLoaded(true);
        if (!navigator.onLine) return;
      }

      if (!cached) setEmojiLoading(true);
      onStartProgress();
      try {
        const [res] = await Promise.all([
          fetch(EMOJI_DATA_URL),
          document.fonts?.ready ?? Promise.resolve(),
        ]);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const raw = await res.json();
        if (cancelled) return;
        const { grouped, hiddenCount: hidden } = normalizeAndFilterEmojis(raw);
        saveCachedEmojiGroups(grouped, hidden);
        setEmojiGroups(grouped);
        setHiddenCount(hidden);
        setActiveEmojiCat((prev) => (grouped[prev] ? prev : Object.keys(grouped)[0] || 'Recents'));
        setEmojiLoaded(true);
      } catch {
        if (cancelled || cached) return;
        setEmojiGroups(FALLBACK_EMOJIS);
        setHiddenCount(0);
        setActiveEmojiCat((prev) =>
          FALLBACK_EMOJIS[prev] ? prev : Object.keys(FALLBACK_EMOJIS)[0] || 'Recents'
        );
        setEmojiLoaded(true);
        onNotify('Offline: showing basic emojis. Go online once to cache all 1,800+');
      } finally {
        if (!cancelled) setEmojiLoading(false);
        onFinishProgress();
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [activeTab, onStartProgress, onFinishProgress, onNotify]);

  const handleToneChange = (mod: string) => {
    keepWindowScroll(() => {
      setActiveTone(mod);
      try {
        localStorage.setItem(SKIN_TONE_KEY, mod);
      } catch {
        // Ignore storage error
      }
    });
  };

  const applySkinTone = (item: EmojiItem): string => {
    if (!activeTone || !item.skin_tone_support || item.emoji.includes('\u200D')) {
      return item.emoji;
    }
    return item.emoji.replace(/\uFE0F$/u, '') + activeTone;
  };

  const handleEmojiClick = (ch: string) => {
    keepWindowScroll(() => {
      setRecentEmojis((prev) => {
        const next = [ch, ...prev.filter((x) => x !== ch)].slice(0, 36);
        try {
          localStorage.setItem(RECENT_EMOJIS_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage error
        }
        return next;
      });
      onItemTap(ch, true);
    });
  };

  const wordQ = wordSearch.trim().toLowerCase();
  const filteredHalKombu = useMemo(
    () =>
      HAL_KOMBU_GROUPS.filter(
        (g) =>
          !wordQ ||
          g.title.toLowerCase().includes(wordQ) ||
          g.hint.toLowerCase().includes(wordQ) ||
          g.items.some(([ch]) => ch.includes(wordQ))
      ),
    [wordQ]
  );

  const filteredWords = useMemo(() => {
    if (wordCat === 'halKombu') return [];
    return HARD_DATA[wordCat].filter(
      ([txt, hint = '']) =>
        !wordQ || txt.toLowerCase().includes(wordQ) || hint.toLowerCase().includes(wordQ)
    );
  }, [wordCat, wordQ]);

  const emojiQ = emojiSearch.trim().toLowerCase();
  const displayedEmojis: EmojiItem[] = useMemo(() => {
    if (!emojiLoaded) return [];
    if (emojiQ) {
      return allEmojisFlat.filter(
        (it) =>
          it.name.toLowerCase().includes(emojiQ) ||
          (it.slug || '').toLowerCase().includes(emojiQ) ||
          it.emoji === emojiQ
      );
    }
    if (activeEmojiCat === 'Recents') {
      return recentEmojis.map((em) => ({ emoji: em, name: 'Recent', skin_tone_support: false }));
    }
    return emojiGroups[activeEmojiCat] || [];
  }, [emojiLoaded, emojiQ, activeEmojiCat, allEmojisFlat, emojiGroups, recentEmojis]);

  const EMOJI_SEARCH_CAP = 120;
  const visibleEmojis =
    emojiQ && !showAllSearchEmojis && displayedEmojis.length > EMOJI_SEARCH_CAP
      ? displayedEmojis.slice(0, EMOJI_SEARCH_CAP)
      : displayedEmojis;

  const emojiSectionTitle = emojiQ
    ? `Search results for “${emojiQ}”`
    : activeEmojiCat === 'Recents'
      ? 'Recently Used'
      : activeEmojiCat;

  const emojiCategories = ['Recents', ...Object.keys(emojiGroups)];

  return (
    <section id="library" className="mb-10">
      {/* Section Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap mb-3.5">
        <div className="flex items-baseline gap-2.5">
          <h2 className="font-brand text-[19px] font-bold text-[var(--text)]">Library</h2>
          <span className="text-[var(--border-strong)]" aria-hidden="true">
            |
          </span>
          <span className="text-[12.5px] text-[var(--text-muted)]">
            {uiTab === 'words'
              ? 'Hard words & conjuncts'
              : uiTab === 'emoji'
                ? 'Offline-ready emoji keyboard'
                : 'Singlish key guide'}
          </span>
        </div>

        {/* On tap switch */}
        <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-muted)]">
          <span>On tap:</span>
          <div className="inline-flex bg-[var(--surface)] border border-[var(--border)] p-0.5 rounded-full">
            <button
              type="button"
              onClick={() => handleSelectTapAction('copy')}
              className={`px-3 py-1 rounded-full text-[12px] font-semibold cursor-pointer transition-[background-color,color,transform] duration-150 active:scale-95 whitespace-nowrap ${
                uiTapAction === 'copy'
                  ? 'bg-[var(--orange)] text-[var(--orange-text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              Copy
            </button>
            <button
              type="button"
              onClick={() => handleSelectTapAction('add')}
              className={`px-3 py-1 rounded-full text-[12px] font-semibold cursor-pointer transition-[background-color,color,transform] duration-150 active:scale-95 whitespace-nowrap ${
                uiTapAction === 'add'
                  ? 'bg-[var(--orange)] text-[var(--orange-text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              Insert
            </button>
          </div>
        </div>
      </div>

      {/* Main Library Card with stable height to stop page scroll jumping */}
      <div className="akuru-card rounded-[22px] p-4 sm:p-5 flex flex-col gap-4 min-w-0">
        {/* Top Tabs */}
        <div
          role="tablist"
          aria-label="Reference library tabs"
          className="flex gap-1.5 flex-wrap border-b border-[var(--border)] pb-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={uiTab === 'words'}
            onMouseDown={(e) => e.preventDefault()}
            onPointerDown={spawnRipple}
            onClick={() => handleSelectTab('words')}
            className={`akuru-ripple-host px-4 py-2 rounded-full text-[13.5px] font-semibold cursor-pointer whitespace-nowrap transition-[background-color,color,transform] duration-150 active:scale-95 ${
              uiTab === 'words'
                ? 'bg-[var(--orange)] text-[var(--orange-text)]'
                : 'bg-[var(--surface-soft)] text-[var(--text-muted)] border border-[var(--border)] hover:text-[var(--text)]'
            }`}
          >
            Hard Sinhala Words
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={uiTab === 'emoji'}
            onMouseDown={(e) => e.preventDefault()}
            onPointerDown={spawnRipple}
            onClick={() => handleSelectTab('emoji')}
            className={`akuru-ripple-host px-4 py-2 rounded-full text-[13.5px] font-semibold cursor-pointer whitespace-nowrap transition-[background-color,color,transform] duration-150 active:scale-95 ${
              uiTab === 'emoji'
                ? 'bg-[#4bc3e8] text-[#0d1c24]'
                : 'bg-[var(--surface-soft)] text-[var(--text-muted)] border border-[var(--border)] hover:text-[var(--text)]'
            }`}
          >
            Emoji Keyboard
            {emojiLoaded && allEmojisFlat.length > 0 && (
              <span className="ml-1.5 font-mono-tabular text-[11.5px] opacity-80">
                ({allEmojisFlat.length})
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={uiTab === 'guide'}
            onMouseDown={(e) => e.preventDefault()}
            onPointerDown={spawnRipple}
            onClick={() => handleSelectTab('guide')}
            className={`akuru-ripple-host px-4 py-2 rounded-full text-[13.5px] font-semibold cursor-pointer whitespace-nowrap transition-[background-color,color,transform] duration-150 active:scale-95 ${
              uiTab === 'guide'
                ? 'bg-[#7b6cf6] text-white'
                : 'bg-[var(--surface-soft)] text-[var(--text-muted)] border border-[var(--border)] hover:text-[var(--text)]'
            }`}
          >
            Typing Guide
          </button>
        </div>

        {/* Stable content wrapper prevents height collapse & scroll clamping */}
        <div className="min-h-[430px] flex flex-col gap-3.5 min-w-0">
          {/* Words Panel */}
          <div
            className={
              activeTab === 'words'
                ? 'akuru-tab-panel flex flex-col gap-3.5 min-w-0'
                : 'hidden'
            }
          >
            <div className="flex items-center justify-between gap-2.5 flex-wrap">
              <div className="flex gap-1.5 flex-wrap">
                {WORD_CATS.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelectWordCat(cat.id)}
                    className={`px-3 py-1.5 rounded-full text-[12.5px] font-semibold cursor-pointer whitespace-nowrap transition-[background-color,color,transform] duration-150 active:scale-95 ${
                      uiWordCat === cat.id
                        ? cat.activeClass
                        : 'bg-[var(--surface-soft)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <input
                type="search"
                value={wordSearch}
                onChange={(e) => setWordSearch(e.target.value)}
                placeholder="Search words or hints…"
                className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] px-3.5 py-2 text-[16px] sm:text-[13px] min-w-[190px] max-w-full outline-none transition-all focus:border-[var(--orange)] placeholder:text-[var(--text-muted)] placeholder:opacity-75"
              />
            </div>

            {wordCat === 'halKombu' ? (
              filteredHalKombu.length === 0 ? (
                <div className="text-[var(--text-muted)] text-[13.5px] py-6 px-1">
                  No matching letters found for “{wordQ}”.
                </div>
              ) : (
                <div className="thin-scroll grid grid-cols-[repeat(auto-fill,minmax(195px,1fr))] gap-2.5 md:max-h-[410px] md:overflow-y-auto px-0.5 pb-1.5">
                  {filteredHalKombu.map((g) => (
                    <div
                      key={g.title}
                      className="bg-[var(--surface-soft)] border border-[var(--border)] rounded-[16px] p-3 flex flex-col gap-2 md:transition-colors md:hover:border-[var(--orange)]/50"
                    >
                      <div className="font-mono-tabular text-[11px] font-semibold text-[var(--text-muted)]">
                        <span className="font-si">{g.title}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {g.items.map(([ch, lbl]) => (
                          <button
                            key={`${g.title}-${ch}-${lbl}`}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onPointerDown={spawnRipple}
                            onClick={() => keepWindowScroll(() => onItemTap(ch, false))}
                            className="akuru-ripple-host flex-1 min-w-[46px] rounded-[11px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] pt-[7px] pb-[5px] px-1 font-si text-[21px] leading-tight cursor-pointer flex flex-col items-center transition-[background-color,color,transform] duration-150 md:hover:bg-[var(--accent-soft)] md:hover:border-[var(--orange)] active:scale-90"
                          >
                            <span>{ch}</span>
                            <small className="font-mono-tabular text-[9px] text-[var(--text-muted)] mt-0.5">
                              {lbl}
                            </small>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : filteredWords.length === 0 ? (
              <div className="text-[var(--text-muted)] text-[13.5px] py-6 px-1">
                No matching items found for “{wordQ}”.
              </div>
            ) : (
              <div className="thin-scroll flex flex-wrap gap-2.5 md:max-h-[390px] md:overflow-y-auto px-0.5 pb-1.5 content-start">
                {filteredWords.map(([text, hint]) => (
                  <button
                    key={`${text}-${hint}`}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onPointerDown={spawnRipple}
                    onClick={() => keepWindowScroll(() => onItemTap(text, false))}
                    className={`akuru-ripple-host rounded-[14px] border border-[var(--border)] bg-[var(--chip-bg)] text-[var(--text)] font-si font-medium leading-tight cursor-pointer inline-flex flex-col items-center transition-[background-color,color,transform] duration-150 md:hover:bg-[var(--chip-hover)] md:hover:border-[var(--orange)] md:hover:-translate-y-0.5 active:scale-92 ${
                      wordCat === 'letters'
                        ? 'min-w-[62px] pt-2.5 pb-[7px] px-2.5 text-[22px]'
                        : 'py-2.5 px-4 text-[16px]'
                    }`}
                  >
                    <span>{text}</span>
                    {hint && (
                      <small className="font-mono-tabular text-[10px] text-[var(--text-muted)] mt-0.5 font-medium">
                        {hint}
                      </small>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Emoji Panel (mounts on first visit, stays mounted to preserve state & scroll) */}
          {(visitedTabs.emoji || activeTab === 'emoji') && (
          <div
            className={
              activeTab === 'emoji'
                ? 'akuru-tab-panel flex flex-col gap-3 min-w-0'
                : 'hidden'
            }
          >
            <div className="flex items-center justify-between gap-2.5 flex-wrap">
              <input
                type="search"
                value={emojiSearch}
                onChange={(e) => {
                  setEmojiSearch(e.target.value);
                  setShowAllSearchEmojis(false);
                }}
                placeholder="Search all emojis (e.g. heart, cat, flag)…"
                className="flex-1 min-w-[180px] max-w-[360px] rounded-full border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] px-3.5 py-2 text-[16px] sm:text-[13px] outline-none transition-all focus:border-[#4bc3e8] placeholder:text-[var(--text-muted)] placeholder:opacity-75"
              />

              <div className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-muted)] shrink-0">
                <span>Tone:</span>
                {SKIN_TONES.map((t) => (
                  <button
                    key={t.label}
                    type="button"
                    title={t.label}
                    aria-label={`Skin tone: ${t.label}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleToneChange(t.mod)}
                    className={`w-[22px] h-[22px] rounded-full border-2 cursor-pointer transition-transform duration-150 hover:scale-110 ${
                      activeTone === t.mod
                        ? 'border-[#4bc3e8] scale-115'
                        : 'border-transparent'
                    }`}
                    style={{ background: t.dot }}
                  />
                ))}
              </div>
            </div>

            <div className="thin-scroll flex gap-1.5 w-full overflow-x-auto pb-1.5">
              {emojiCategories.map((name) => (
                <button
                  key={name}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() =>
                    keepWindowScroll(() => {
                      setEmojiSearch('');
                      setActiveEmojiCat(name);
                      if (emojiScrollRef.current) emojiScrollRef.current.scrollTop = 0;
                    })
                  }
                  className={`rounded-full px-3 py-1.5 text-[12.5px] font-semibold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-[background-color,color,transform] duration-150 active:scale-95 ${
                    activeEmojiCat === name && !emojiQ
                      ? 'bg-[#4bc3e8] text-[#0d1c24]'
                      : 'bg-[var(--surface-soft)] text-[var(--text-muted)] border border-[var(--border)] hover:text-[var(--text)]'
                  }`}
                >
                  <span className="font-emoji text-[15px] leading-none">
                    {CAT_ICONS[name] || '🔹'}
                  </span>
                  <span>{name.split(' & ')[0]}</span>
                </button>
              ))}
            </div>

            <div
              ref={emojiScrollRef}
              className="akuru-soft-shadow thin-scroll w-full h-[350px] overflow-y-auto overflow-x-hidden p-2.5 rounded-[16px] border border-[var(--border)] bg-[var(--surface-soft)]"
            >
              <div className="flex items-center justify-between gap-2 px-1 pb-2.5 text-[12px] font-semibold text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  {emojiLoading || !emojiLoaded ? (
                    <>
                      <span>Loading emojis</span>
                      <span className="akuru-dots inline-flex gap-[3px]" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                      </span>
                    </>
                  ) : (
                    emojiSectionTitle
                  )}
                </span>
                {emojiLoaded && (
                  <span className="font-mono-tabular text-[11px] font-medium">
                    {displayedEmojis.length} shown
                    {hiddenCount > 0 && !emojiQ ? ` · ${hiddenCount} unsupported hidden` : ''}
                  </span>
                )}
              </div>

              {!emojiLoaded ? (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(42px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(46px,1fr))] gap-1.5 sm:gap-[7px]">
                  {Array.from({ length: 42 }).map((_, i) => (
                    <div key={i} className="emoji-skel h-[42px] sm:h-[46px] rounded-[11px]" />
                  ))}
                </div>
              ) : displayedEmojis.length === 0 ? (
                <div className="text-[var(--text-muted)] text-[13.5px] py-4 px-1">
                  {activeEmojiCat === 'Recents' && !emojiQ
                    ? 'Tap any emoji to save it here for quick access.'
                    : 'No emojis matched your search.'}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(42px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(46px,1fr))] gap-1.5 sm:gap-[7px]">
                    {visibleEmojis.map((it, idx) => {
                      const ch = applySkinTone(it);
                      return (
                        <button
                          key={`${activeEmojiCat}-${ch}-${idx}`}
                          type="button"
                          title={it.name || ''}
                          aria-label={it.name || ch}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleEmojiClick(ch)}
                          className="emoji-btn-fast h-[42px] sm:h-[46px] w-full rounded-[11px] border border-transparent bg-[var(--surface)] font-emoji text-[22px] sm:text-[24px] leading-none flex items-center justify-center cursor-pointer sm:transition-all sm:duration-150 hover:bg-[var(--chip-hover)] hover:border-[#4bc3e8] sm:hover:scale-110 sm:hover:z-10 active:scale-90"
                        >
                          {ch}
                        </button>
                      );
                    })}
                  </div>
                  {visibleEmojis.length < displayedEmojis.length && (
                    <div className="flex justify-center pt-3 pb-1">
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setShowAllSearchEmojis(true)}
                        className="rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-1.5 text-[12px] font-semibold text-[var(--text)] hover:border-[#4bc3e8] cursor-pointer"
                      >
                        Show all {displayedEmojis.length} emojis
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
          )}

          {/* Guide Panel (mounts on first visit) */}
          {(visitedTabs.guide || activeTab === 'guide') && (
          <div
            className={
              activeTab === 'guide'
                ? 'akuru-tab-panel grid grid-cols-[repeat(auto-fill,minmax(156px,1fr))] gap-2.5 content-start'
                : 'hidden'
            }
          >
            {GUIDE_ITEMS.map(([k, v]) => (
              <button
                key={k}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onPointerDown={spawnRipple}
                onClick={() => keepWindowScroll(() => onItemTap(v.split(' / ')[0], false))}
                title={`Tap to ${tapAction === 'copy' ? 'copy' : 'insert'} ${v.split(' / ')[0]}`}
                className="akuru-ripple-host akuru-btn-press bg-[var(--surface-soft)] border border-[var(--border)] rounded-[14px] px-3.5 py-3 flex items-center justify-between cursor-pointer hover:border-[#7b6cf6]"
              >
                <span className="font-mono-tabular text-[12.5px] font-semibold text-[#a89bfa]">
                  {k}
                </span>
                <span className="font-si text-[20px] text-[var(--text)]">{v}</span>
              </button>
            ))}
          </div>
          )}
        </div>
      </div>
    </section>
  );
});
LibrarySection.displayName = 'LibrarySection';
