import React from 'react';
import { LayoutGrid, Menu, Moon, Sun } from 'lucide-react';
import { useSlidingIndicator } from '../hooks/useSlidingIndicator';
import type { TabName, Theme } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

export type NavSection = 'converter' | 'words' | 'emoji' | 'guide' | 'chat';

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
  { id: 'chat', label: 'AI Chat' },
];

export const Navbar: React.FC<NavbarProps> = React.memo(({
  theme,
  activeNav,
  onToggleTheme,
  onToggleSidebar,
  onNavigate,
  onOpenBackup,
}) => {
  const { setItemRef, indicatorStyle } = useSlidingIndicator<NavSection>(activeNav);

  return (
    <header className="akuru-sticky-nav pt-safe sticky top-0 z-30 border-b border-[var(--border)]">
      <div className="w-full max-w-[1200px] mx-auto px-3 sm:px-6 h-[56px] sm:h-[60px] flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Menu button (mobile) + clean wordmark */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            title="Menu"
            aria-label="Toggle sidebar menu"
            className="w-10 h-10 rounded-full text-[var(--text-muted)] inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors duration-100 hover:bg-[var(--sidebar-hover)] hover:text-[var(--text)] active:bg-[var(--sidebar-hover)]"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('converter')}
            className="font-brand text-[20px] font-semibold tracking-tight text-[var(--text)] cursor-pointer whitespace-nowrap shrink-0 transition-opacity hover:opacity-80 px-1"
          >
            Akuru
          </button>
        </div>

        {/* Zone 2: Clean single-line text nav with GPU-sliding underline */}
        <nav
          aria-label="Primary navigation"
          className="relative hidden md:flex items-center gap-6 lg:gap-8 h-full"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                ref={setItemRef(item.id)}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative h-full px-1 inline-flex items-center text-[13.5px] cursor-pointer whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  isActive
                    ? 'text-[var(--accent)] font-semibold'
                    : 'text-[var(--text-muted)] font-medium hover:text-[var(--text)]'
                }`}
              >
                <span>{item.label}</span>
              </button>
            );
          })}
          <span
            aria-hidden="true"
            style={indicatorStyle}
            className="h-[2.5px] rounded-t-full bg-[var(--accent)] absolute bottom-0 left-0 pointer-events-none"
          />
        </nav>

        {/* Zone 3: Minimal utility actions */}
        <div className="flex items-center gap-1 shrink-0">
          <PWAInstallButton variant="navbar" />

          <button
            type="button"
            onClick={onOpenBackup}
            title="Export & Backup"
            aria-label="Export and Backup"
            className="w-10 h-10 rounded-full text-[var(--text-muted)] inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors duration-100 hover:bg-[var(--sidebar-hover)] hover:text-[var(--text)] active:bg-[var(--sidebar-hover)]"
          >
            <LayoutGrid className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label="Toggle theme"
            className="w-10 h-10 rounded-full text-[var(--text-muted)] inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors duration-100 hover:bg-[var(--sidebar-hover)] hover:text-[var(--text)] active:bg-[var(--sidebar-hover)]"
          >
            {theme === 'dark' ? (
              <Sun className="w-[18px] h-[18px]" />
            ) : (
              <Moon className="w-[18px] h-[18px]" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
});
Navbar.displayName = 'Navbar';
