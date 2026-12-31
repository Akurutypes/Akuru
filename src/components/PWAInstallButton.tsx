import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { spawnRipple } from '../utils/storage';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'navbar';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'sidebar' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  const baseClass =
    variant === 'sidebar'
      ? 'akuru-ripple-host w-full h-8 rounded-full border border-[var(--border)] bg-[var(--accent-soft)] text-[var(--orange)] text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-transform duration-150 active:scale-95 whitespace-nowrap'
      : 'akuru-ripple-host h-9 px-3.5 rounded-full border border-[var(--orange)]/35 bg-[var(--accent-soft)] text-[var(--orange)] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-transform duration-150 active:scale-95 whitespace-nowrap';

  if (isInstallable) {
    return (
      <button type="button" onPointerDown={spawnRipple} onClick={install} className={baseClass}>
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Install app</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onPointerDown={spawnRipple}
          onClick={() => setShowIOSGuide(true)}
          className={baseClass}
        >
          <Share className="w-3.5 h-3.5 shrink-0" />
          <span>{variant === 'sidebar' ? 'Install on iPhone / iPad' : 'Install'}</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install Akuru on iOS"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowIOSGuide(false);
            }}
            className="fixed inset-0 z-70 bg-[#0c0e14]/70 md:bg-[#0c0e14]/55 md:backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="akuru-modal-enter w-full max-w-sm rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-5 shadow-[0_14px_36px_rgba(0,0,0,0.35)] flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="font-brand text-[17px] font-bold text-[var(--text)]">
                  Install Akuru
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-soft)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-[13.5px] text-[var(--text-muted)] space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  Tap the <strong className="text-[var(--text)]">Share</strong> button in Safari.
                </li>
                <li>
                  Scroll down and tap{' '}
                  <strong className="text-[var(--text)]">Add to Home Screen</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-1 w-full py-2.5 rounded-[11px] bg-[var(--orange)] text-[var(--orange-text)] text-[13.5px] font-semibold cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
