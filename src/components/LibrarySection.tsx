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
import { useSlidingIndicator } from '../hooks/useSlidingIndicator';
import type { EmojiGroupMap, EmojiItem, TabName, TapAction, WordCategory } from '../types';
import {
  loadCachedEmojiGroups,
  loadStoredRecentEmojis,
  loadStoredSkinTone,
  RECENT_EMOJIS_KEY,
  saveCachedEmojiGroups,
  SKIN_TONE_KEY,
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
const TWEMOJI_SVG_BASE = 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg';

function isFlagEmoji(str: string): boolean {
  return /^[\u{1F1E6}-\u{1F1FF}]{2}$/u.test(str);
}

function getFlagSvgUrl(emoji: string): string | null {
  if (!isFlagEmoji(emoji)) return null;
  const points = Array.from(emoji).map((c) => c.codePointAt(0)?.toString(16)).filter(Boolean);
  return points.length === 2 ? `${TWEMOJI_SVG_BASE}/${points.join('-')}.svg` : null;
}

const FlagEmojiGlyph: React.FC<{ emoji: string; size?: number }> = ({ emoji, size = 24 }) => {
  const [failed, setFailed] = useState(false);
  const url = getFlagSvgUrl(emoji);
  if (!url || failed) {
    return <>{emoji}</>;
  }
  return (
    <img
      src={url}
      alt={emoji}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFailed(true)}
      className="object-contain pointer-events-none select-none"
    />
  );
};

interface RawEmojiItem extends EmojiItem {
  emoji_version?: string;
}

function pixelsMatch(a: Uint8ClampedArray, b: Uint8ClampedArray): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(a[i + 3] - b[i + 3]) > 24) {
      diff++;
      if (diff > 6) return false;
    }
  }
  return true;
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
  let tofuPixels: Uint8ClampedArray | null = null;
  if (ctx) {
    ctx.font = TEST_FONT;
    ctx.textBaseline = 'middle';
    refWidth = ctx.measureText('😀').width || 18;
    // Render an unassigned sentinel codepoint to capture the device's "tofu box" (□)
    ctx.clearRect(0, 0, 24, 24);
    ctx.fillText('\u{10FFFD}', 1, 13);
    tofuPixels = new Uint8ClampedArray(ctx.getImageData(0, 0, 24, 24).data);
  }

  const isRenderable = (item: RawEmojiItem): boolean => {
    const em = item.emoji;
    if (!em) return false;
    // Flags render via Twemoji SVG on Windows/Linux and natively on iOS/Android
    if (isFlagEmoji(em)) return true;

    const ver = parseFloat(item.emoji_version || '0');
    // Hide ultra-new Unicode 15.1 / 16.0 / 17.0 emojis that break as boxes on most devices
    if (ver >= 15.1) return false;

    if (!ctx) return true;
    ctx.font = TEST_FONT;
    const w = ctx.measureText(em).width;
    if (w <= 0) return false;

    // Catch broken/split ZWJ sequences that render side-by-side instead of combined
    if (em.includes('\u200D') && w > refWidth * 1.45) return false;

    // Check tofu / blank rendering on Unicode 15.0 & ZWJ emojis (fast: only ~150 items)
    if (ver >= 15.0 || em.includes('\u200D')) {
      ctx.clearRect(0, 0, 24, 24);
      ctx.textBaseline = 'middle';
      ctx.fillText(em, 1, 13);
      const data = ctx.getImageData(0, 0, 24, 24).data;
      let nonEmpty = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] > 10) nonEmpty++;
      }
      if (nonEmpty <= 8) return false;
      if (tofuPixels && pixelsMatch(data, tofuPixels)) return false;
    }

    return true;
  };

  let hiddenCount = 0;
  for (const [groupName, list] of entries) {
    if (!groupName || groupName === 'Component' || !Array.isArray(list)) continue;
    const valid: EmojiItem[] = [];
    for (const item of list as RawEmojiItem[]) {
      if (!item || !item.emoji) continue;
      if (isRenderable(item)) {
        valid.push({
          emoji: item.emoji,
          name: item.name,
          slug: item.slug,
          skin_tone_support: item.skin_tone_support,
        });
      } else {
        hiddenCount++;
      }
    }
    if (valid.length) grouped[groupName] = valid;
  }
  return { grouped, hiddenCount };
}

const WORD_CATS: { id: WordCategory; label: string }[] = [
  { id: 'letters', label: 'Letters & Conjuncts' },
  { id: 'halKombu', label: 'Hal & Kombu' },
  { id: 'words', label: 'Tricky Words' },
  { id: 'phrases', label: 'Greetings & Wishes' },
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
  const { setItemRef: setTabRef, indicatorStyle: tabIndicatorStyle } =
    useSlidingIndicator<TabName>(uiTab, [emojiLoaded, allEmojisFlat.length]);

  // Preserve outer window scroll strictly across switches on desktop only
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
    if (!activeTone || !item.skin_tone_support || item.emoji.includes('\u200D') || isFlagEmoji(item.emoji)) {
      return item.emoji;
    }
    // Strip trailing variation selector before attaching Fitzpatrick tone modifier
    const base = item.emoji.replace(/\uFE0F+$/u, '');
    return base + activeTone;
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
      <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
        <div className="flex items-baseline gap-2">
          <h2 className="font-brand text-[18px] font-semibold text-[var(--text)]">Library</h2>
          <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
          <span className="text-[12.5px] text-[var(--text-muted)]">
            {uiTab === 'words'
              ? 'Hard words & conjuncts'
              : uiTab === 'emoji'
                ? 'Offline emoji keyboard'
                : 'Singlish key guide'}
          </span>
        </div>

        {/* Clean On-tap segmented switch */}
        <div className="inline-flex items-center gap-2 text-[12px] text-[var(--text-muted)]">
          <span>On tap:</span>
          <div className="inline-flex bg-[var(--surface-soft)] border border-[var(--border)] p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => handleSelectTapAction('copy')}
              className={`px-3 py-1 rounded-md text-[12px] font-medium cursor-pointer transition-colors duration-100 whitespace-nowrap ${
                uiTapAction === 'copy'
                  ? 'bg-[var(--surface)] text-[var(--accent)] border border-[var(--border)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)] border border-transparent'
              }`}
            >
              Copy
            </button>
            <button
              type="button"
              onClick={() => handleSelectTapAction('add')}
              className={`px-3 py-1 rounded-md text-[12px] font-medium cursor-pointer transition-colors duration-100 whitespace-nowrap ${
                uiTapAction === 'add'
                  ? 'bg-[var(--surface)] text-[var(--accent)] border border-[var(--border)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)] border border-transparent'
              }`}
            >
              Insert
            </button>
          </div>
        </div>
      </div>

      {/* Main Flat Library Card */}
      <div className="akuru-card rounded-xl overflow-hidden flex flex-col min-w-0">
        {/* Clean Google-style underline tabs with GPU-sliding bar */}
        <div
          role="tablist"
          aria-label="Reference library tabs"
          className="relative flex items-center gap-1 px-2 sm:px-4 border-b border-[var(--border)] overflow-x-auto thin-scroll h-[48px]"
        >
          {[
            { id: 'words' as TabName, label: 'Hard Sinhala Words' },
            {
              id: 'emoji' as TabName,
              label:
                emojiLoaded && allEmojisFlat.length > 0
                  ? `Emoji Keyboard (${allEmojisFlat.length})`
                  : 'Emoji Keyboard',
            },
            { id: 'guide' as TabName, label: 'Typing Guide' },
          ].map((t) => {
            const isActive = uiTab === t.id;
            return (
              <button
                key={t.id}
                ref={setTabRef(t.id)}
                type="button"
                role="tab"
                aria-selected={isActive}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSelectTab(t.id)}
                className={`relative h-full px-3.5 text-[13.5px] cursor-pointer whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  isActive
                    ? 'text-[var(--accent)] font-semibold'
                    : 'text-[var(--text-muted)] font-medium hover:text-[var(--text)]'
                }`}
              >
                <span>{t.label}</span>
              </button>
            );
          })}
          <span
            aria-hidden="true"
            style={tabIndicatorStyle}
            className="h-[2.5px] rounded-t-full bg-[var(--accent)] absolute bottom-0 left-0 pointer-events-none"
          />
        </div>

        {/* Content body */}
        <div className="p-3.5 sm:p-5 min-h-[380px] flex flex-col gap-3.5 min-w-0">
          {/* Words Panel */}
          <div className={activeTab === 'words' ? 'akuru-tab-panel flex flex-col gap-3.5 min-w-0' : 'hidden'}>
            <div className="flex items-center justify-between gap-2.5 flex-wrap">
              <div className="flex gap-1.5 flex-wrap">
                {WORD_CATS.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelectWordCat(cat.id)}
                    className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium cursor-pointer whitespace-nowrap border transition-colors duration-100 ${
                      uiWordCat === cat.id
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent)]'
                        : 'bg-[var(--surface-soft)] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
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
                placeholder="Search words or hints"
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] px-3 py-1.5 text-[16px] sm:text-[13px] min-w-[190px] max-w-full outline-none focus:border-[var(--accent)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            {wordCat === 'halKombu' ? (
              filteredHalKombu.length === 0 ? (
                <div className="text-[var(--text-muted)] text-[13.5px] py-6 px-1">
                  No matching letters found for “{wordQ}”.
                </div>
              ) : (
                <div className="thin-scroll grid grid-cols-[repeat(auto-fill,minmax(195px,1fr))] gap-2.5 md:max-h-[410px] md:overflow-y-auto pb-1">
                  {filteredHalKombu.map((g) => (
                    <div
                      key={g.title}
                      className="bg-[var(--surface-soft)] border border-[var(--border)] rounded-lg p-3 flex flex-col gap-2"
                    >
                      <div className="text-[11.5px] font-medium text-[var(--text-muted)]">
                        <span className="font-si">{g.title}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {g.items.map(([ch, lbl]) => (
                          <button
                            key={`${g.title}-${ch}-${lbl}`}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => keepWindowScroll(() => onItemTap(ch, false))}
                            className="flex-1 min-w-[46px] rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] pt-[6px] pb-[5px] px-1 font-si text-[21px] leading-tight cursor-pointer flex flex-col items-center transition-colors duration-100 hover:bg-[var(--accent-soft)] hover:border-[var(--accent)]/50 active:opacity-80"
                          >
                            <span>{ch}</span>
                            <small className="font-mono-tabular text-[9.5px] text-[var(--text-muted)] mt-0.5">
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
              <div className="thin-scroll flex flex-wrap gap-2 md:max-h-[390px] md:overflow-y-auto pb-1 content-start">
                {filteredWords.map(([text, hint]) => (
                  <button
                    key={`${text}-${hint}`}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => keepWindowScroll(() => onItemTap(text, false))}
                    className={`rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] font-si font-medium leading-tight cursor-pointer inline-flex flex-col items-center transition-colors duration-100 hover:bg-[var(--accent-soft)] hover:border-[var(--accent)]/50 active:opacity-80 ${
                      wordCat === 'letters'
                        ? 'min-w-[60px] pt-2.5 pb-[7px] px-2.5 text-[22px]'
                        : 'py-2 px-3.5 text-[15.5px]'
                    }`}
                  >
                    <span>{text}</span>
                    {hint && (
                      <small className="font-mono-tabular text-[10px] text-[var(--text-muted)] mt-0.5 font-normal">
                        {hint}
                      </small>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Emoji Panel (mounts on first visit) */}
          {(visitedTabs.emoji || activeTab === 'emoji') && (
            <div className={activeTab === 'emoji' ? 'akuru-tab-panel flex flex-col gap-3 min-w-0' : 'hidden'}>
              <div className="flex items-center justify-between gap-2.5 flex-wrap">
                <input
                  type="search"
                  value={emojiSearch}
                  onChange={(e) => {
                    setEmojiSearch(e.target.value);
                    setShowAllSearchEmojis(false);
                  }}
                  placeholder="Search emojis (e.g. heart, cat, flag)"
                  className="flex-1 min-w-[180px] max-w-[340px] rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] px-3 py-1.5 text-[16px] sm:text-[13px] outline-none focus:border-[var(--accent)] placeholder:text-[var(--text-muted)]"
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
                      className={`w-[22px] h-[22px] rounded-full border-2 cursor-pointer ${
                        activeTone === t.mod ? 'border-[var(--accent)]' : 'border-transparent'
                      }`}
                      style={{ background: t.dot }}
                    />
                  ))}
                </div>
              </div>

              <div className="thin-scroll flex gap-1.5 w-full overflow-x-auto pb-1">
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
                    className={`rounded-lg px-2.5 py-1.5 text-[12px] font-medium cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border transition-colors duration-100 ${
                      activeEmojiCat === name && !emojiQ
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent)]'
                        : 'bg-[var(--surface-soft)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text)]'
                    }`}
                  >
                    <span className="font-emoji text-[14px] leading-none inline-flex items-center">
                      {isFlagEmoji(CAT_ICONS[name] || '') ? (
                        <FlagEmojiGlyph emoji={CAT_ICONS[name]} size={15} />
                      ) : (
                        CAT_ICONS[name] || '🔹'
                      )}
                    </span>
                    <span>{name.split(' & ')[0]}</span>
                  </button>
                ))}
              </div>

              <div
                ref={emojiScrollRef}
                className="thin-scroll w-full h-[350px] overflow-y-auto overflow-x-hidden p-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-soft)]"
              >
                <div className="flex items-center justify-between gap-2 px-1 pb-2 text-[12px] font-medium text-[var(--text-muted)]">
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
                    <span className="font-mono-tabular text-[11px]">
                      {displayedEmojis.length} shown
                      {hiddenCount > 0 && !emojiQ ? ` · ${hiddenCount} unsupported hidden` : ''}
                    </span>
                  )}
                </div>

                {!emojiLoaded ? (
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(42px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(46px,1fr))] gap-1.5">
                    {Array.from({ length: 42 }).map((_, i) => (
                      <div key={i} className="emoji-skel h-[42px] sm:h-[46px] rounded-md" />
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
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(42px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(46px,1fr))] gap-1.5">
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
                            className="emoji-btn-fast h-[42px] sm:h-[46px] w-full rounded-md bg-[var(--surface)] font-emoji text-[22px] sm:text-[24px] leading-none flex items-center justify-center cursor-pointer hover:bg-[var(--accent-soft)] active:opacity-75"
                          >
                            {isFlagEmoji(ch) ? <FlagEmojiGlyph emoji={ch} size={24} /> : ch}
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
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-[12px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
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
                  ? 'akuru-tab-panel grid grid-cols-[repeat(auto-fill,minmax(156px,1fr))] gap-2 content-start'
                  : 'hidden'
              }
            >
              {GUIDE_ITEMS.map(([k, v]) => (
                <button
                  key={k}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => keepWindowScroll(() => onItemTap(v.split(' / ')[0], false))}
                  title={`Tap to ${tapAction === 'copy' ? 'copy' : 'insert'} ${v.split(' / ')[0]}`}
                  className="bg-[var(--surface-soft)] border border-[var(--border)] rounded-lg px-3.5 py-2.5 flex items-center justify-between cursor-pointer transition-colors duration-100 hover:bg-[var(--accent-soft)] hover:border-[var(--accent)]/50 active:opacity-80"
                >
                  <span className="font-mono-tabular text-[12.5px] font-semibold text-[var(--accent)]">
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
