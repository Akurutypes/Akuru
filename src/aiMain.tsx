import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AiChatPage } from './components/AiChatPage';
import type { Theme } from './types';
import { loadStoredTheme, THEME_KEY } from './utils/storage';
import './index.css';

function AiStandaloneApp() {
  const [theme, setTheme] = useState<Theme>(() => loadStoredTheme());
  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    const meta = document.getElementById('metaThemeColor');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#131314' : '#f8f9fa');
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const handleNotify = useCallback((msg: string) => {
    setToastMsg(msg);
    setToastVisible(true);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastVisible(false), 2400);
  }, []);

  const handleBackToConverter = useCallback(() => {
    window.location.href = '/';
  }, []);

  return (
    <>
      <AiChatPage
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onBackToConverter={handleBackToConverter}
        onNotify={handleNotify}
      />

      <div
        role="status"
        aria-live="polite"
        className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-90 px-4 py-2 rounded-full bg-[var(--text)] text-[var(--bg)] text-[13px] font-medium pointer-events-none transition-all duration-200 whitespace-nowrap max-w-[92vw] truncate ${
          toastVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
        }`}
      >
        {toastMsg}
      </div>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<AiStandaloneApp />);
