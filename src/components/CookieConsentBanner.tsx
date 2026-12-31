import React from 'react';
import { Cookie } from 'lucide-react';
import type { LegalTab } from '../data/legalContent';

interface CookieConsentBannerProps {
  visible: boolean;
  onAcceptAll: () => void;
  onEssentialOnly: () => void;
  onOpenLegal: (tab: LegalTab) => void;
}

export const CookieConsentBanner: React.FC<CookieConsentBannerProps> = ({
  visible,
  onAcceptAll,
  onEssentialOnly,
  onOpenLegal,
}) => {
  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Privacy and cookie consent"
      className="akuru-slide-up fixed bottom-0 left-0 right-0 z-60 p-3 sm:p-4 pb-[max(12px,env(safe-area-inset-bottom))] pointer-events-none"
    >
      <div className="pointer-events-auto mx-auto max-w-[960px] rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col md:flex-row md:items-center gap-3.5 md:gap-5">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div className="w-9 h-9 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0 mt-0.5">
            <Cookie className="w-[18px] h-[18px]" />
          </div>
          <div className="min-w-0">
            <p className="text-[13.5px] font-semibold text-[var(--text)] leading-snug">
              Privacy &amp; Cookies Notice
            </p>
            <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)] leading-relaxed">
              Akuru uses local storage, offline caching, site measurement, and third-party
              advertising cookies (such as Google) to run the app and support free access. View our{' '}
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="text-[var(--accent)] hover:underline font-medium cursor-pointer"
              >
                Privacy Policy
              </button>
              ,{' '}
              <button
                type="button"
                onClick={() => onOpenLegal('cookies')}
                className="text-[var(--accent)] hover:underline font-medium cursor-pointer"
              >
                Cookies
              </button>
              , and{' '}
              <button
                type="button"
                onClick={() => onOpenLegal('terms')}
                className="text-[var(--accent)] hover:underline font-medium cursor-pointer"
              >
                Terms
              </button>{' '}
              — or{' '}
              <a
                href="/privacy.html"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent)] hover:underline font-medium whitespace-nowrap"
              >
                Read more &rarr;
              </a>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={onEssentialOnly}
            className="rounded-full px-4 py-2 text-[12.5px] font-medium border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] cursor-pointer transition-colors duration-100 hover:bg-[var(--btn-neutral-hover)] whitespace-nowrap"
          >
            Essential only
          </button>
          <button
            type="button"
            onClick={onAcceptAll}
            className="rounded-full px-5 py-2 text-[12.5px] font-medium bg-[var(--accent)] text-[var(--orange-text)] cursor-pointer transition-colors duration-100 hover:bg-[var(--orange-hover)] whitespace-nowrap"
          >
            Accept cookies
          </button>
        </div>
      </div>
    </div>
  );
};
