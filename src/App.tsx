import { lazy, startTransition, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import { AboutGuideSection } from './components/AboutGuideSection';
import { ConverterWorkspace } from './components/ConverterWorkspace';
import { CookieConsentBanner } from './components/CookieConsentBanner';
import { LibrarySection } from './components/LibrarySection';
import { Navbar, type NavSection } from './components/Navbar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { Sidebar } from './components/Sidebar';

const ExportModal = lazy(() =>
  import('./components/ExportModal').then((m) => ({ default: m.ExportModal }))
);
const LegalModal = lazy(() =>
  import('./components/LegalModal').then((m) => ({ default: m.LegalModal }))
);
const OwlFeedbackBot = lazy(() =>
  import('./components/OwlFeedbackBot').then((m) => ({ default: m.OwlFeedbackBot }))
);
const AiChatPage = lazy(() =>
  import('./components/AiChatPage').then((m) => ({ default: m.AiChatPage }))
);
import type { LegalTab } from './data/legalContent';
import type {
  Conversation,
  ConverterMode,
  SelectionRange,
  TabName,
  TapAction,
  Theme,
  WordCategory,
} from './types';
import { singlishToSinhala, translateEnglishText } from './utils/singlish';
import {
  buildExportText,
  buildSingleDraftTxt,
  copyToClipboard,
  createEmptyConversation,
  deriveTitle,
  downloadTextFile,
  loadLegalConsent,
  loadStoredConversations,
  loadStoredFontSize,
  loadStoredTheme,
  persistConversations,
  persistFontSize,
  saveLegalConsent,
  THEME_KEY,
} from './utils/storage';

const INITIAL_CONVS: Conversation[] = (() => {
  const stored = loadStoredConversations();
  return stored.length > 0 ? stored : [createEmptyConversation('singlish')];
})();

export default function App() {
  const [theme, setTheme] = useState<Theme>(() => loadStoredTheme());
  const [fontSize, setFontSize] = useState<number>(() => loadStoredFontSize());
  const [conversations, setConversations] = useState<Conversation[]>(INITIAL_CONVS);
  const [activeConvId, setActiveConvId] = useState<string>(INITIAL_CONVS[0].id);

  const activeConv = conversations.find((c) => c.id === activeConvId) || conversations[0];

  const [mode, setMode] = useState<ConverterMode>(activeConv.mode || 'singlish');
  const [inputValue, setInputValue] = useState<string>(activeConv.input || '');
  const [outputValue, setOutputValue] = useState<string>(activeConv.output || '');
  const [statusLabel, setStatusLabel] = useState<string>(
    activeConv.output ? (activeConv.mode === 'singlish' ? 'Live Singlish' : 'Saved') : 'Ready'
  );
  const [statusLive, setStatusLive] = useState<boolean>(true);
  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [pulseSeq, setPulseSeq] = useState<number>(0);

  const [activePage, setActivePage] = useState<'converter' | 'chat'>(() =>
    typeof window !== 'undefined' && window.location.hash === '#chat' ? 'chat' : 'converter'
  );
  const [activeNav, setActiveNav] = useState<NavSection>('converter');
  const [activeTab, setActiveTab] = useState<TabName>('words');
  const [wordCat, setWordCat] = useState<WordCategory>('letters');
  const [tapAction, setTapAction] = useState<TapAction>('copy');

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [exportTab, setExportTab] = useState<'txt' | 'backup'>('txt');

  // Legal modal & bottom cookie consent popup
  const [showConsentBanner, setShowConsentBanner] = useState<boolean>(() => !loadLegalConsent());
  const [legalOpen, setLegalOpen] = useState<boolean>(false);
  const [legalTab, setLegalTab] = useState<LegalTab>('privacy');
  const [owlReady, setOwlReady] = useState<boolean>(false);

  useEffect(() => {
    type IdleWin = Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const w = window as IdleWin;
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(() => setOwlReady(true), { timeout: 1400 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(() => setOwlReady(true), 900);
    return () => window.clearTimeout(timer);
  }, []);

  // Toast
  const [toastMsg, setToastMsg] = useState<string>('');
  const [toastVisible, setToastVisible] = useState<boolean>(false);
  const toastTimerRef = useRef<number | null>(null);

  // Top progress bar (ref-backed so state updaters stay pure)
  const progressCountRef = useRef<number>(0);
  const [progressWidth, setProgressWidth] = useState<number>(0);
  const [progressActive, setProgressActive] = useState<boolean>(false);

  // Refs for smart cursor memory & async safety
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const outputRef = useRef<HTMLTextAreaElement | null>(null);
  const lastFocusedBoxRef = useRef<'input' | 'output'>('input');
  const savedSelectionRef = useRef<Record<'input' | 'output', SelectionRange>>({
    input: { start: inputValue.length, end: inputValue.length },
    output: { start: outputValue.length, end: outputValue.length },
  });
  const translateTimerRef = useRef<number | null>(null);
  const translateAbortRef = useRef<AbortController | null>(null);
  const persistTimerRef = useRef<number | null>(null);
  const draftSaveTimerRef = useRef<number | null>(null);
  const drawerTimerRef = useRef<number | null>(null);
  const pendingDraftRef = useRef<{
    mode: ConverterMode;
    input: string;
    output: string;
    convId: string;
  } | null>(null);
  const conversationsRef = useRef<Conversation[]>(conversations);
  const modeRef = useRef<ConverterMode>(mode);
  const latestInputRef = useRef<string>(inputValue);
  const latestOutputRef = useRef<string>(outputValue);
  const activeConvIdRef = useRef<string>(activeConvId);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    latestInputRef.current = inputValue;
  }, [inputValue]);
  useEffect(() => {
    latestOutputRef.current = outputValue;
  }, [outputValue]);
  useEffect(() => {
    activeConvIdRef.current = activeConvId;
  }, [activeConvId]);

  // Sync theme to documentElement
  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute('data-theme', theme);
    html.classList.toggle('dark', theme === 'dark');
    const metaTheme = document.getElementById('metaThemeColor');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#131314' : '#f8f9fa');
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage error
    }
  }, [theme]);

  // Sync Converter <-> AI Chat page with browser Back/Forward (#chat)
  useEffect(() => {
    const onHashChange = () => {
      setActivePage(window.location.hash === '#chat' ? 'chat' : 'converter');
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const openAiChatPage = useCallback(() => {
    setSidebarOpen(false);
    setActivePage('chat');
    if (window.location.hash !== '#chat') {
      window.location.hash = 'chat';
    }
  }, []);

  const backToConverterPage = useCallback(() => {
    setActivePage('converter');
    setActiveNav('converter');
    if (window.location.hash === '#chat') {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  useEffect(() => {
    persistFontSize(fontSize);
  }, [fontSize]);

  useEffect(() => {
    conversationsRef.current = conversations;
    if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    persistTimerRef.current = window.setTimeout(() => {
      persistTimerRef.current = null;
      persistConversations(conversationsRef.current);
    }, 500);
  }, [conversations]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setToastVisible(true);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastVisible(false), 1650);
  }, []);

  const startProgress = useCallback(() => {
    progressCountRef.current += 1;
    setProgressActive(true);
    setProgressWidth(68);
  }, []);

  const finishProgress = useCallback(() => {
    progressCountRef.current = Math.max(0, progressCountRef.current - 1);
    if (progressCountRef.current === 0) {
      setProgressWidth(100);
      window.setTimeout(() => {
        setProgressActive(false);
        window.setTimeout(() => {
          if (progressCountRef.current === 0) setProgressWidth(0);
        }, 220);
      }, 200);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (translateTimerRef.current) window.clearTimeout(translateTimerRef.current);
      if (translateAbortRef.current) translateAbortRef.current.abort();
      if (drawerTimerRef.current) window.clearTimeout(drawerTimerRef.current);
    };
  }, []);

  const commitDraft = useCallback(
    (nextMode: ConverterMode, nextInput: string, nextOutput: string, targetId?: string) => {
      const id = targetId || activeConvIdRef.current;
      setConversations((prev) => {
        const current = prev.find((c) => c.id === id);
        if (!current) return prev;
        const updated: Conversation = {
          ...current,
          mode: nextMode,
          input: nextInput,
          output: nextOutput,
          title: current.customTitle ? current.title : deriveTitle(nextInput, nextOutput),
          updatedAt: Date.now(),
        };
        return [updated, ...prev.filter((c) => c.id !== id)];
      });
    },
    []
  );

  const flushPendingDraft = useCallback(() => {
    if (draftSaveTimerRef.current) {
      window.clearTimeout(draftSaveTimerRef.current);
      draftSaveTimerRef.current = null;
    }
    const pending = pendingDraftRef.current;
    if (!pending) return;
    pendingDraftRef.current = null;
    commitDraft(pending.mode, pending.input, pending.output, pending.convId);
  }, [commitDraft]);

  const saveDraft = useCallback(
    (nextMode: ConverterMode, nextInput: string, nextOutput: string, targetId?: string) => {
      if (draftSaveTimerRef.current) {
        window.clearTimeout(draftSaveTimerRef.current);
        draftSaveTimerRef.current = null;
      }
      pendingDraftRef.current = null;
      commitDraft(nextMode, nextInput, nextOutput, targetId);
    },
    [commitDraft]
  );

  const scheduleSaveDraft = useCallback(
    (nextMode: ConverterMode, nextInput: string, nextOutput: string, targetId?: string) => {
      pendingDraftRef.current = {
        mode: nextMode,
        input: nextInput,
        output: nextOutput,
        convId: targetId || activeConvIdRef.current,
      };
      if (draftSaveTimerRef.current) window.clearTimeout(draftSaveTimerRef.current);
      draftSaveTimerRef.current = window.setTimeout(() => {
        draftSaveTimerRef.current = null;
        const pending = pendingDraftRef.current;
        if (!pending) return;
        pendingDraftRef.current = null;
        commitDraft(pending.mode, pending.input, pending.output, pending.convId);
      }, 380);
    },
    [commitDraft]
  );

  useEffect(() => {
    const flushToStorage = () => {
      if (draftSaveTimerRef.current) {
        window.clearTimeout(draftSaveTimerRef.current);
        draftSaveTimerRef.current = null;
      }
      const pending = pendingDraftRef.current;
      let list = conversationsRef.current;
      if (pending) {
        pendingDraftRef.current = null;
        const current = list.find((c) => c.id === pending.convId);
        if (current) {
          const updated: Conversation = {
            ...current,
            mode: pending.mode,
            input: pending.input,
            output: pending.output,
            title: current.customTitle ? current.title : deriveTitle(pending.input, pending.output),
            updatedAt: Date.now(),
          };
          list = [updated, ...list.filter((c) => c.id !== pending.convId)];
          conversationsRef.current = list;
        }
      }
      if (persistTimerRef.current) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
      persistConversations(list);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushToStorage();
    };
    window.addEventListener('pagehide', flushToStorage);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushToStorage);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
      if (draftSaveTimerRef.current) window.clearTimeout(draftSaveTimerRef.current);
    };
  }, []);

  const pulseOutput = useCallback(() => {
    setPulseSeq((n) => n + 1);
  }, []);

  const focusIfVisible = (el: HTMLTextAreaElement | null, pos: number) => {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const isVisible = rect.bottom > 64 && rect.top < window.innerHeight - 40;
    if (!isVisible) return;
    const prevY = window.scrollY;
    try {
      el.focus({ preventScroll: true });
    } catch {
      el.focus();
    }
    el.setSelectionRange(pos, pos);
    if (Math.abs(window.scrollY - prevY) > 1) {
      window.scrollTo({ top: prevY, behavior: 'instant' as ScrollBehavior });
    }
  };

  const recordSelection = useCallback((box: 'input' | 'output', el: HTMLTextAreaElement) => {
    lastFocusedBoxRef.current = box;
    savedSelectionRef.current[box] = {
      start: el.selectionStart ?? el.value.length,
      end: el.selectionEnd ?? el.value.length,
    };
  }, []);

  const runEnglishTranslation = useCallback(
    async (text: string, convId: string) => {
      const trimmed = text.trim();
      if (translateAbortRef.current) {
        translateAbortRef.current.abort();
        translateAbortRef.current = null;
      }
      if (!trimmed) {
        setOutputValue('');
        latestOutputRef.current = '';
        setIsTranslating(false);
        setStatusLabel('Ready');
        setStatusLive(true);
        saveDraft('english', text, '', convId);
        return;
      }

      const controller = new AbortController();
      translateAbortRef.current = controller;

      setIsTranslating(true);
      setStatusLabel('Translating');
      setStatusLive(true);
      startProgress();
      try {
        const result = await translateEnglishText(trimmed, controller.signal);
        if (
          controller.signal.aborted ||
          translateAbortRef.current !== controller ||
          modeRef.current !== 'english' ||
          latestInputRef.current.trim() !== trimmed ||
          activeConvIdRef.current !== convId
        ) {
          return;
        }
        if (result.status === 'aborted') {
          return;
        }
        if (result.status === 'translated' && result.text) {
          setOutputValue(result.text);
          latestOutputRef.current = result.text;
          setStatusLabel('Translated');
          setStatusLive(true);
          pulseOutput();
          saveDraft('english', text, result.text, convId);
        } else if (result.status === 'online' && result.text) {
          setOutputValue(result.text);
          latestOutputRef.current = result.text;
          setStatusLabel('Online');
          setStatusLive(true);
          pulseOutput();
          saveDraft('english', text, result.text, convId);
        } else if (result.status === 'offline') {
          setStatusLabel('Offline');
          setStatusLive(false);
          saveDraft('english', text, latestOutputRef.current, convId);
          showToast('Connect to internet for full English translation');
        } else {
          setStatusLabel('Try again');
          setStatusLive(false);
        }
      } finally {
        if (translateAbortRef.current === controller) {
          translateAbortRef.current = null;
          setIsTranslating(false);
          finishProgress();
        }
      }
    },
    [finishProgress, pulseOutput, saveDraft, showToast, startProgress]
  );

  const processInput = useCallback(
    (nextVal: string, nextMode: ConverterMode = modeRef.current) => {
      const convId = activeConvIdRef.current;
      if (translateTimerRef.current) window.clearTimeout(translateTimerRef.current);

      if (nextMode === 'singlish') {
        if (translateAbortRef.current) {
          translateAbortRef.current.abort();
          translateAbortRef.current = null;
        }
        const converted = singlishToSinhala(nextVal);
        setIsTranslating(false);
        if (converted !== latestOutputRef.current) {
          setOutputValue(converted);
          latestOutputRef.current = converted;
          pulseOutput();
        }
        setStatusLabel(nextVal ? 'Live Singlish' : 'Ready');
        setStatusLive(true);
        scheduleSaveDraft('singlish', nextVal, converted, convId);
      } else {
        if (translateAbortRef.current) {
          translateAbortRef.current.abort();
          translateAbortRef.current = null;
        }
        scheduleSaveDraft('english', nextVal, latestOutputRef.current, convId);
        if (!nextVal.trim()) {
          setIsTranslating(false);
          setOutputValue('');
          latestOutputRef.current = '';
          setStatusLabel('Ready');
          setStatusLive(true);
          saveDraft('english', nextVal, '', convId);
          return;
        }
        setIsTranslating(true);
        setStatusLabel('Translating');
        setStatusLive(true);
        translateTimerRef.current = window.setTimeout(() => {
          runEnglishTranslation(nextVal, convId);
        }, 300);
      }
    },
    [pulseOutput, runEnglishTranslation, saveDraft, scheduleSaveDraft]
  );

  const applyConversation = useCallback(
    (conv: Conversation) => {
      if (translateTimerRef.current) window.clearTimeout(translateTimerRef.current);
      if (translateAbortRef.current) {
        translateAbortRef.current.abort();
        translateAbortRef.current = null;
      }
      setIsTranslating(false);
      setActiveConvId(conv.id);
      setMode(conv.mode || 'singlish');
      setInputValue(conv.input || '');
      setOutputValue(conv.output || '');
      latestInputRef.current = conv.input || '';
      latestOutputRef.current = conv.output || '';
      savedSelectionRef.current = {
        input: { start: (conv.input || '').length, end: (conv.input || '').length },
        output: { start: (conv.output || '').length, end: (conv.output || '').length },
      };
      lastFocusedBoxRef.current = 'input';
      setStatusLabel(conv.output ? (conv.mode === 'singlish' ? 'Live Singlish' : 'Saved') : 'Ready');
      setStatusLive(true);
      pulseOutput();
    },
    [pulseOutput]
  );

  const handleNewConversation = useCallback(() => {
    flushPendingDraft();
    const current = conversationsRef.current.find((c) => c.id === activeConvIdRef.current);
    if (current && !current.input.trim() && !current.output.trim() && !current.customTitle) {
      setSidebarOpen(false);
      lastFocusedBoxRef.current = 'input';
      focusIfVisible(inputRef.current, latestInputRef.current.length);
      showToast('Ready — start typing your new draft');
      return;
    }
    const fresh = createEmptyConversation(modeRef.current);
    setConversations((prev) => [fresh, ...prev]);
    applyConversation(fresh);
    setSidebarOpen(false);
    requestAnimationFrame(() => {
      lastFocusedBoxRef.current = 'input';
      savedSelectionRef.current.input = { start: 0, end: 0 };
      focusIfVisible(inputRef.current, 0);
    });
    showToast('Started new draft');
  }, [applyConversation, flushPendingDraft, showToast]);

  const handleSelectConversation = useCallback(
    (id: string) => {
      flushPendingDraft();
      const target = conversationsRef.current.find((c) => c.id === id);
      if (!target) return;
      setSidebarOpen(false);
      if (drawerTimerRef.current) window.clearTimeout(drawerTimerRef.current);
      drawerTimerRef.current = window.setTimeout(() => {
        drawerTimerRef.current = null;
        startTransition(() => {
          applyConversation(target);
        });
      }, 210);
    },
    [applyConversation, flushPendingDraft]
  );

  const handleQuickCopyDraft = useCallback(
    async (conv: Conversation) => {
      const text = conv.output || conv.input;
      if (!text) {
        showToast('This draft is empty');
        return;
      }
      await copyToClipboard(text);
      showToast(`Copied “${conv.title.slice(0, 18)}${conv.title.length > 18 ? '…' : ''}” ✓`);
    },
    [showToast]
  );

  const handleDownloadSingleDraft = () => {
    if (!inputValue.trim() && !outputValue.trim()) {
      showToast('Nothing to download yet');
      return;
    }
    const conv: Conversation = {
      ...activeConv,
      mode,
      input: inputValue,
      output: outputValue,
    };
    const slug = (conv.title || 'akuru-draft')
      .replace(/[^\w\u0D80-\u0DFF-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    const filename = `${slug || 'akuru-draft'}.txt`;
    downloadTextFile(filename, buildSingleDraftTxt(conv), 'text/plain;charset=utf-8');
    showToast(`Downloaded ${filename} ✓`);
  };

  const handleRenameConversation = useCallback(
    (id: string, rawTitle: string) => {
      flushPendingDraft();
      const trimmed = rawTitle.trim();
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== id) return c;
          if (trimmed) {
            const title = trimmed.slice(0, 48);
            showToast(`Renamed to “${title.slice(0, 20)}${title.length > 20 ? '…' : ''}”`);
            return { ...c, title, customTitle: true };
          }
          return { ...c, title: deriveTitle(c.input, c.output), customTitle: false };
        })
      );
    },
    [flushPendingDraft, showToast]
  );

  const handleDeleteConversation = useCallback(
    (id: string) => {
      flushPendingDraft();
      const next = conversationsRef.current.filter((c) => c.id !== id);
      if (next.length === 0) {
        const fresh = createEmptyConversation(modeRef.current);
        setConversations([fresh]);
        applyConversation(fresh);
        showToast('Draft deleted');
        return;
      }
      setConversations(next);
      if (id === activeConvIdRef.current) {
        applyConversation(next[0]);
      }
      showToast('Draft deleted');
    },
    [applyConversation, flushPendingDraft, showToast]
  );

  const handleClearAllConversations = useCallback(() => {
    flushPendingDraft();
    const fresh = createEmptyConversation(modeRef.current);
    setConversations([fresh]);
    applyConversation(fresh);
    showToast('All drafts cleared');
  }, [applyConversation, flushPendingDraft, showToast]);

  const handleRestoreBackup = (
    restored: Conversation[],
    strategy: 'merge' | 'replace',
    prefs?: { fontSize?: number; theme?: Theme }
  ) => {
    if (prefs?.fontSize) setFontSize(prefs.fontSize);
    if (prefs?.theme) setTheme(prefs.theme);

    if (strategy === 'replace') {
      const sorted = [...restored].sort((a, b) => b.updatedAt - a.updatedAt);
      setConversations(sorted);
      applyConversation(sorted[0]);
      showToast(`Restored ${sorted.length} draft${sorted.length === 1 ? '' : 's'} ✓`);
      return;
    }

    const existingById = new Map<string, Conversation>();
    for (const c of conversations) existingById.set(c.id, c);
    let added = 0;
    for (const r of restored) {
      if (!existingById.has(r.id)) {
        existingById.set(r.id, r);
        added++;
      } else {
        const cur = existingById.get(r.id)!;
        if (r.updatedAt > cur.updatedAt) existingById.set(r.id, r);
      }
    }
    const merged = Array.from(existingById.values()).sort((a, b) => b.updatedAt - a.updatedAt);
    setConversations(merged);
    if (merged.length > 0 && !merged.some((c) => c.id === activeConvId)) {
      applyConversation(merged[0]);
    }
    showToast(
      added > 0
        ? `Merged ${added} new draft${added === 1 ? '' : 's'} ✓`
        : `Backup synced (${restored.length} drafts checked) ✓`
    );
  };

  const handleToggleSidebar = useCallback(() => {
    setSidebarOpen((v) => !v);
  }, []);

  const scrollToElementIfNeeded = useCallback((elementId: string) => {
    const el = document.getElementById(elementId);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    // Only scroll gently if the section is out of view (never jump if already looking at it)
    if (rect.top < 0 || rect.top > window.innerHeight * 0.72) {
      const top = Math.max(0, window.scrollY + rect.top - 78);
      window.scrollTo({ top, behavior: 'smooth' });
    }
  }, []);

  const handleNavigate = useCallback(
    (target: NavSection) => {
      if (target === 'chat') {
        openAiChatPage();
        return;
      }
      setActiveNav(target);
      if (target === 'converter') {
        scrollToElementIfNeeded('converter');
      } else {
        startTransition(() => {
          setActiveTab(target);
        });
        scrollToElementIfNeeded('library');
      }
    },
    [openAiChatPage, scrollToElementIfNeeded]
  );

  const handleQuickJumpLibrary = useCallback(
    (tab: TabName, cat?: WordCategory) => {
      setSidebarOpen(false);
      if (drawerTimerRef.current) window.clearTimeout(drawerTimerRef.current);
      drawerTimerRef.current = window.setTimeout(() => {
        drawerTimerRef.current = null;
        startTransition(() => {
          setActiveTab(tab);
          setActiveNav(tab);
          if (cat) setWordCat(cat);
        });
        requestAnimationFrame(() => scrollToElementIfNeeded('library'));
      }, 210);
    },
    [scrollToElementIfNeeded]
  );

  const handleModeChange = useCallback(
    (nextMode: ConverterMode) => {
      if (translateTimerRef.current) window.clearTimeout(translateTimerRef.current);
      if (translateAbortRef.current) {
        translateAbortRef.current.abort();
        translateAbortRef.current = null;
      }
      setMode(nextMode);
      modeRef.current = nextMode;
      if (nextMode === 'english' && latestInputRef.current.trim()) {
        setOutputValue('');
        latestOutputRef.current = '';
        setIsTranslating(true);
        setStatusLabel('Translating');
        setStatusLive(true);
      }
      requestAnimationFrame(() => {
        startTransition(() => {
          processInput(latestInputRef.current, nextMode);
          if (nextMode === 'singlish') pulseOutput();
        });
      });
    },
    [processInput, pulseOutput]
  );

  const handleApplySuggestion = (start: number, end: number, replacementKey: string) => {
    const after = inputValue.slice(end);
    const needsSpace = after.length === 0 || !/^\s/.test(after);
    const inserted = replacementKey + (needsSpace ? ' ' : '');
    const nextVal = inputValue.slice(0, start) + inserted + after;
    const newPos = start + inserted.length;

    setInputValue(nextVal);
    latestInputRef.current = nextVal;
    savedSelectionRef.current.input = { start: newPos, end: newPos };
    lastFocusedBoxRef.current = 'input';

    const converted = singlishToSinhala(nextVal);
    setOutputValue(converted);
    setStatusLabel('Live Singlish');
    setStatusLive(true);
    saveDraft('singlish', nextVal, converted);
    pulseOutput();

    requestAnimationFrame(() => focusIfVisible(inputRef.current, newPos));
  };

  const handleTrySample = () => {
    const sample =
      mode === 'singlish'
        ? 'suba udhaaesanak mithrayaa, shrii langkaawata obawa saadharayen piLigannawaa!'
        : 'Good morning friend, we warmly welcome you to Sri Lanka!';
    setInputValue(sample);
    latestInputRef.current = sample;
    savedSelectionRef.current.input = { start: sample.length, end: sample.length };
    lastFocusedBoxRef.current = 'input';
    processInput(sample, mode);
    pulseOutput();
  };

  const handleClear = () => {
    if (translateTimerRef.current) window.clearTimeout(translateTimerRef.current);
    if (translateAbortRef.current) {
      translateAbortRef.current.abort();
      translateAbortRef.current = null;
    }
    setIsTranslating(false);
    setInputValue('');
    latestInputRef.current = '';
    setOutputValue('');
    latestOutputRef.current = '';
    savedSelectionRef.current = {
      input: { start: 0, end: 0 },
      output: { start: 0, end: 0 },
    };
    lastFocusedBoxRef.current = 'input';
    setStatusLabel('Ready');
    setStatusLive(true);
    saveDraft(mode, '', '');
    focusIfVisible(inputRef.current, 0);
  };

  const handlePaste = async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt) {
        setInputValue(txt);
        latestInputRef.current = txt;
        savedSelectionRef.current.input = { start: txt.length, end: txt.length };
        lastFocusedBoxRef.current = 'input';
        processInput(txt, mode);
        pulseOutput();
        requestAnimationFrame(() => focusIfVisible(inputRef.current, txt.length));
        showToast('Pasted!');
      }
    } catch {
      focusIfVisible(inputRef.current, inputValue.length);
      showToast('Press Ctrl+V or long-press to paste');
    }
  };

  const handleCopyOutput = async (): Promise<boolean> => {
    if (!outputValue) {
      showToast('Nothing to copy yet');
      return false;
    }
    await copyToClipboard(outputValue);
    showToast('Copied Sinhala Unicode ✓');
    return true;
  };

  const handleShare = async () => {
    if (!outputValue) return;
    try {
      await navigator.share({ text: outputValue });
    } catch {
      // User dismissed share sheet
    }
  };

  // Never jump page scroll when tapping words, emojis, or typing guide items
  const handleItemTap = useCallback(
    async (str: string) => {
      const prevY = window.scrollY;
      if (tapAction === 'copy') {
        await copyToClipboard(str);
        showToast(`Copied: ${str.slice(0, 22)}${str.length > 22 ? '…' : ''}`);
        requestAnimationFrame(() => {
          if (Math.abs(window.scrollY - prevY) > 1) {
            window.scrollTo({ top: prevY, behavior: 'instant' as ScrollBehavior });
          }
        });
        return;
      }

      const box = lastFocusedBoxRef.current === 'output' ? 'output' : 'input';
      const currentVal = box === 'output' ? latestOutputRef.current : latestInputRef.current;
      const sel = savedSelectionRef.current[box];
      const maxLen = currentVal.length;
      const start = Math.min(sel.start ?? maxLen, maxLen);
      const end = Math.min(sel.end ?? maxLen, maxLen);

      const nextVal = currentVal.slice(0, start) + str + currentVal.slice(end);
      const newPos = start + str.length;
      savedSelectionRef.current[box] = { start: newPos, end: newPos };

      if (box === 'input') {
        setInputValue(nextVal);
        latestInputRef.current = nextVal;
        if (modeRef.current === 'singlish') {
          const converted = singlishToSinhala(nextVal);
          setOutputValue(converted);
          setStatusLabel('Live Singlish');
          setStatusLive(true);
          saveDraft('singlish', nextVal, converted);
          pulseOutput();
        } else {
          processInput(nextVal, 'english');
        }
      } else {
        setOutputValue(nextVal);
        latestOutputRef.current = nextVal;
        saveDraft(modeRef.current, latestInputRef.current, nextVal);
        pulseOutput();
      }

      // Only focus if the target textarea is already visible — keeps user right where they are
      const el = box === 'output' ? outputRef.current : inputRef.current;
      requestAnimationFrame(() => {
        focusIfVisible(el, newPos);
        if (Math.abs(window.scrollY - prevY) > 1) {
          window.scrollTo({ top: prevY, behavior: 'instant' as ScrollBehavior });
        }
      });

      showToast(`Inserted: ${str}`);
    },
    [processInput, pulseOutput, saveDraft, showToast, tapAction]
  );

  const handleAcceptConsent = (value: 'all' | 'essential') => {
    saveLegalConsent(value);
    setShowConsentBanner(false);
    showToast(
      value === 'all' ? 'Preferences saved ✓' : 'Essential storage only saved ✓'
    );
  };

  const openLegal = useCallback((tab: LegalTab) => {
    setLegalTab(tab);
    setLegalOpen(true);
  }, []);

  const handleOpenPrivacyModal = useCallback(() => openLegal('privacy'), [openLegal]);
  const handleToggleTheme = useCallback(
    () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
    []
  );
  const handleCloseSidebar = useCallback(() => setSidebarOpen(false), []);
  const handleOpenExport = useCallback(
    (tab: 'txt' | 'backup') => {
      flushPendingDraft();
      setExportTab(tab);
      setSidebarOpen(false);
      setExportOpen(true);
    },
    [flushPendingDraft]
  );
  const handleOpenBackup = useCallback(() => {
    flushPendingDraft();
    setExportTab('backup');
    setExportOpen(true);
  }, [flushPendingDraft]);
  const handleLibraryTabChange = useCallback((tab: TabName) => {
    startTransition(() => {
      setActiveTab(tab);
      setActiveNav(tab);
    });
  }, []);
  const handleWordCatChange = useCallback((cat: WordCategory) => {
    startTransition(() => {
      setWordCat(cat);
    });
  }, []);
  const handleLibraryItemTap = useCallback((str: string) => handleItemTap(str), [handleItemTap]);

  const exportText = exportOpen ? buildExportText(conversations) : '';

  if (activePage === 'chat') {
    return (
      <>
        <Suspense
          fallback={
            <div className="min-h-dvh flex items-center justify-center bg-[var(--bg)] text-[var(--text-muted)] text-[14px]">
              Loading Akuru AI…
            </div>
          }
        >
          <AiChatPage
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onBackToConverter={backToConverterPage}
            onNotify={showToast}
          />
        </Suspense>

        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 bottom-6 z-75 px-4 py-2.5 rounded-lg bg-[#303134] text-[#e8eaed] font-si text-[13px] font-medium pointer-events-none whitespace-nowrap transition-[opacity,transform] duration-150 ${
            toastVisible
              ? 'opacity-100 -translate-x-1/2 translate-y-0'
              : 'opacity-0 -translate-x-1/2 translate-y-3'
          }`}
        >
          {toastMsg}
        </div>
      </>
    );
  }

  return (
    <div className="min-h-screen flex w-full bg-[var(--bg)] text-[var(--text)]">
      {/* Top Progress Bar */}
      <div
        aria-hidden="true"
        className={`fixed top-0 left-0 right-0 h-[3px] z-80 pointer-events-none transition-opacity duration-200 ${
          progressActive ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          className="top-progress-bar h-full rounded-r-full"
          style={{ width: `${progressWidth}%` }}
        />
      </div>

      {/* Slide-out Navigation Drawer */}
      <Sidebar
        conversations={conversations}
        activeConvId={activeConvId}
        open={sidebarOpen}
        onClose={handleCloseSidebar}
        onNewConversation={handleNewConversation}
        onSelectConversation={handleSelectConversation}
        onQuickCopyDraft={handleQuickCopyDraft}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleDeleteConversation}
        onOpenExport={handleOpenExport}
        onClearAll={handleClearAllConversations}
        onQuickJumpLibrary={handleQuickJumpLibrary}
        onOpenAiChat={openAiChatPage}
      />

      {/* Right Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <Navbar
          theme={theme}
          activeNav={activeNav}
          onToggleTheme={handleToggleTheme}
          onToggleSidebar={handleToggleSidebar}
          onNavigate={handleNavigate}
          onOpenBackup={handleOpenBackup}
        />

        <main className="w-full max-w-[1200px] mx-auto px-3 sm:px-6 pt-4 sm:pt-6 flex-1">
          {/* Clean minimal page header (Google Translate style) */}
          <section className="mb-4 sm:mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-4">
            <div className="min-w-0">
              <h1 className="font-brand font-semibold tracking-tight text-[clamp(21px,2.8vw,28px)] text-[var(--text)] leading-tight [text-wrap:balance]">
                English &amp; Singlish to Sinhala
              </h1>
              <p className="mt-0.5 text-[13px] sm:text-[14px] text-[var(--text-muted)] max-w-[560px]">
                Instant Sinhala Unicode conversion with offline Singlish typing, word suggestions, and emoji keyboard.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleTrySample}
                className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 bg-[var(--accent)] text-[var(--orange-text)] text-[13px] font-medium cursor-pointer transition-colors duration-100 hover:bg-[var(--orange-hover)] active:opacity-85 whitespace-nowrap"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>Try sample</span>
              </button>
              <button
                type="button"
                onClick={handleNewConversation}
                className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] text-[13px] font-medium cursor-pointer transition-colors duration-100 hover:bg-[var(--surface-soft)] active:opacity-85 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New draft</span>
              </button>
            </div>
          </section>

          <ConverterWorkspace
            mode={mode}
            inputValue={inputValue}
            outputValue={outputValue}
            fontSize={fontSize}
            statusLabel={statusLabel}
            statusLive={statusLive}
            isLoading={isTranslating}
            pulseSeq={pulseSeq}
            inputRef={inputRef}
            outputRef={outputRef}
            onModeChange={handleModeChange}
            onInputChange={(val) => {
              setInputValue(val);
              latestInputRef.current = val;
              processInput(val);
            }}
            onOutputChange={(val) => {
              setOutputValue(val);
              latestOutputRef.current = val;
              scheduleSaveDraft(mode, inputValue, val);
            }}
            onFontSizeChange={setFontSize}
            onRecordSelection={recordSelection}
            onApplySuggestion={handleApplySuggestion}
            onTrySample={handleTrySample}
            onClear={handleClear}
            onPaste={handlePaste}
            onCopyOutput={handleCopyOutput}
            onDownloadSingle={handleDownloadSingleDraft}
            onShare={handleShare}
          />

          <LibrarySection
            activeTab={activeTab}
            wordCat={wordCat}
            tapAction={tapAction}
            onTabChange={handleLibraryTabChange}
            onWordCatChange={handleWordCatChange}
            onTapActionChange={setTapAction}
            onItemTap={handleLibraryItemTap}
            onStartProgress={startProgress}
            onFinishProgress={finishProgress}
            onNotify={showToast}
          />

          <AboutGuideSection onOpenPrivacyModal={handleOpenPrivacyModal} />
        </main>

        <footer className="pb-safe mt-auto border-t border-[var(--border)] py-5 text-[12.5px] text-[var(--text-muted)]">
          <div className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2.5">
            <span>
              &copy; 2026 Akuru by Madhuka Premathilaka · Sri Lanka · Artify Entertainment
            </span>
            <div className="flex items-center gap-3 flex-wrap justify-center">
              <a
                href="/guide.html"
                className="hover:text-[var(--orange)] transition-colors"
              >
                Typing Chart
              </a>
              <span aria-hidden="true">·</span>
              <a
                href="/about.html"
                className="hover:text-[var(--orange)] transition-colors"
              >
                About &amp; Contact
              </a>
              <span aria-hidden="true">·</span>
              <a
                href="/faq.html"
                className="hover:text-[var(--orange)] transition-colors"
              >
                FAQ
              </a>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => openLegal('privacy')}
                className="hover:text-[var(--orange)] cursor-pointer transition-colors"
              >
                Privacy Policy
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => openLegal('cookies')}
                className="hover:text-[var(--orange)] cursor-pointer transition-colors"
              >
                Cookies
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => openLegal('terms')}
                className="hover:text-[var(--orange)] cursor-pointer transition-colors"
              >
                Terms
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => openLegal('credits')}
                className="hover:text-[var(--orange)] cursor-pointer transition-colors"
              >
                Credits
              </button>
              <span aria-hidden="true">·</span>
              <a
                href="/privacy.html"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[var(--orange)] transition-colors"
              >
                Full Policy Page
              </a>
            </div>
          </div>
        </footer>
      </div>

      {exportOpen && (
        <Suspense fallback={null}>
          <ExportModal
            open={exportOpen}
            initialTab={exportTab}
            txtContent={exportText}
            conversations={conversations}
            theme={theme}
            fontSize={fontSize}
            onClose={() => setExportOpen(false)}
            onRestore={handleRestoreBackup}
            onNotify={showToast}
          />
        </Suspense>
      )}

      {legalOpen && (
        <Suspense fallback={null}>
          <LegalModal
            open={legalOpen}
            initialTab={legalTab}
            onClose={() => setLegalOpen(false)}
            onNotify={showToast}
          />
        </Suspense>
      )}

      <CookieConsentBanner
        visible={showConsentBanner}
        onAcceptAll={() => handleAcceptConsent('all')}
        onEssentialOnly={() => handleAcceptConsent('essential')}
        onOpenLegal={openLegal}
      />

      <OfflineIndicator />

      {owlReady && (
        <Suspense fallback={null}>
          <OwlFeedbackBot lifted={showConsentBanner} onNotify={showToast} />
        </Suspense>
      )}

      {/* Clean Snackbar Toast */}
      <div
        role="status"
        aria-live="polite"
        className={`fixed left-1/2 z-75 px-4 py-2.5 rounded-lg bg-[#303134] text-[#e8eaed] font-si text-[13px] font-medium pointer-events-none whitespace-nowrap transition-[opacity,transform] duration-150 ${
          showConsentBanner ? 'bottom-[120px] md:bottom-[92px]' : 'bottom-6'
        } ${
          toastVisible
            ? 'opacity-100 -translate-x-1/2 translate-y-0'
            : 'opacity-0 -translate-x-1/2 translate-y-3'
        }`}
      >
        {toastMsg}
      </div>
    </div>
  );
}
