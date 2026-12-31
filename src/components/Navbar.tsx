import React, { useState } from 'react';
import { LayoutGrid, Menu, Moon, Sun } from 'lucide-react';
import type { TabName, Theme } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

export type NavSection = 'converter' | 'words' | 'emoji' | 'guide';

interface NavbarProps {
  theme: Theme;
  activeNav: NavSection;
  onToggleTheme: () => void;
  onToggleSidebar: () => void;
  onNavigate: (target: NavSection) => void;
  onOpenBackup: () => void;
}

const NAV_ITEMS: { id: NavSection; label: string; tab?: TabName }[] = [
  { id: 'converter', label: 'Converter' },
  { id: 'words', label: 'Hard Words', tab: 'words' },
  { id: 'emoji', label: 'Emojis', tab: 'emoji' },
  { id: 'guide', label: 'Key Guide', tab: 'guide' },
];

export const Navbar: React.FC<NavbarProps> = React.memo(({
  theme,
  activeNav,
  onToggleTheme,
  onToggleSidebar,
  onNavigate,
  onOpenBackup,
}) => {
  const [spin, setSpin] = useState(false);

  const handleTheme = () => {
    setSpin(true);
    window.setTimeout(() => setSpin(false), 320);
    onToggleTheme();
  };

  return (
    <header
      className="akuru-sticky-nav pt-safe sticky top-0 z-30 border-b border-[var(--border)] md:backdrop-blur-xl md:transition-colors md:duration-250"
      style={{ background: 'var(--nav-bg)' }}
    >
      <div className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 h-[64px] flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand wordmark (+ mobile drawer trigger) */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            title="Toggle drafts sidebar"
            aria-label="Toggle drafts sidebar"
            className="lg:hidden w-9 h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors hover:text-[var(--text)] hover:border-[var(--orange)]"
          >
            <Menu className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('converter')}
            className="font-brand text-[21px] font-bold tracking-[0.06em] uppercase text-[var(--text)] cursor-pointer whitespace-nowrap shrink-0 transition-opacity hover:opacity-85"
          >
            AKURU
          </button>
        </div>

        {/* Zone 2: Clean single-line text nav with reference orange wave underline */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 lg:gap-9 h-full"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative h-full px-1 inline-flex items-center text-[13.5px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'text-[var(--text)] font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                <span>{item.label}</span>
                {isActive && (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 46 8"
                    className="akuru-wave-in w-[46px] h-[8px] absolute -bottom-[1px] left-1/2 pointer-events-none"
                  >
                    <path
                      d="M0 8C8 8 15 0 23 0C31 0 38 8 46 8Z"
                      fill="#f17c4c"
                    />
                  </svg>
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Minimal utility actions */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="navbar" />

          <button
            type="button"
            onClick={onOpenBackup}
            title="Export & Backup"
            aria-label="Export and Backup"
            className="akuru-btn-press w-9 h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] inline-flex items-center justify-center cursor-pointer shrink-0 hover:text-[var(--text)] hover:border-[var(--orange)]"
          >
            <LayoutGrid className="w-[16px] h-[16px] transition-transform duration-200 hover:rotate-90" />
          </button>

          <button
            type="button"
            onClick={handleTheme}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label="Toggle theme"
            className="akuru-btn-press w-9 h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] inline-flex items-center justify-center cursor-pointer shrink-0 hover:text-[var(--text)] hover:border-[var(--orange)]"
          >
            {theme === 'dark' ? (
              <Sun
                className={`w-[16px] h-[16px] transition-transform duration-300 ${
                  spin ? 'rotate-180' : ''
                }`}
              />
            ) : (
              <Moon
                className={`w-[16px] h-[16px] transition-transform duration-300 ${
                  spin ? 'rotate-180' : ''
                }`}
              />
            )}
          </button>
        </div>
      </div>
    </header>
  );
});
Navbar.displayName = 'Navbar';
