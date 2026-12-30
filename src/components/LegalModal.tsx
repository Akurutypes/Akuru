import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, ShieldCheck, X } from 'lucide-react';
import { formatLegalDocAsText, LEGAL_DOCS, type LegalTab } from '../data/legalContent';
import { copyToClipboard, spawnRipple } from '../utils/storage';

interface LegalModalProps {
  open: boolean;
  initialTab: LegalTab;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({
  open,
  initialTab,
  onClose,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<LegalTab>(initialTab);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) setActiveTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const currentDoc = LEGAL_DOCS.find((d) => d.id === activeTab) || LEGAL_DOCS[0];

  const handleCopyDoc = async () => {
    const text = formatLegalDocAsText(currentDoc);
    await copyToClipboard(text);
    setCopied(true);
    onNotify(`Copied ${currentDoc.label} ✓`);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legalModalTitle"
      aria-hidden={!open}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`fixed inset-0 z-70 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 transition-all duration-200 ${
        open ? 'opacity-100 pointer-events-auto visible' : 'opacity-0 pointer-events-none invisible'
      }`}
    >
      <div
        className={`w-full max-w-[620px] max-h-[88dvh] bg-[var(--surface)] border border-[var(--border-strong)] rounded-[22px] shadow-[0_24px_64px_rgba(0,0,0,0.5)] p-5 flex flex-col gap-4 transition-all duration-250 ${
          open ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-4 scale-95 opacity-0'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-[11px] bg-[var(--accent-soft)] text-[var(--orange)] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-[18px] h-[18px]" />
            </div>
            <div className="min-w-0">
              <h2
                id="legalModalTitle"
                className="font-brand text-[18px] font-bold text-[var(--text)] leading-tight truncate"
              >
                {currentDoc.title}
              </h2>
              <p className="text-[11.5px] text-[var(--text-muted)]">{currentDoc.updated}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal information"
            className="w-9 h-9 rounded-[11px] border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text-muted)] inline-flex items-center justify-center cursor-pointer shrink-0 hover:text-[var(--text)] hover:border-[var(--orange)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Legal documents"
          className="thin-scroll flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          {LEGAL_DOCS.map((doc) => (
            <button
              key={doc.id}
              type="button"
              role="tab"
              aria-selected={activeTab === doc.id}
              onClick={() => {
                setActiveTab(doc.id);
                setCopied(false);
              }}
              className={`px-3 py-1.5 rounded-full text-[12.5px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-all ${
                activeTab === doc.id
                  ? 'bg-[var(--orange)] text-[var(--orange-text)]'
                  : 'bg-[var(--surface-soft)] text-[var(--text-muted)] border border-[var(--border)] hover:text-[var(--text)]'
              }`}
            >
              {doc.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="thin-scroll flex-1 overflow-y-auto rounded-[14px] border border-[var(--border)] bg-[var(--surface-soft)] p-4 flex flex-col gap-4 select-text">
          {currentDoc.sections.map((section) => (
            <div key={section.heading} className="flex flex-col gap-1">
              <h3 className="text-[13.5px] font-semibold text-[var(--text)]">
                {section.heading}
              </h3>
              <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">
                {section.body}
              </p>
            </div>
          ))}
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onPointerDown={spawnRipple}
              onClick={handleCopyDoc}
              className={`akuru-ripple-host inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold border border-[var(--border)] bg-[var(--btn-neutral)] text-[var(--text)] cursor-pointer transition-all hover:bg-[var(--btn-neutral-hover)] active:scale-95 whitespace-nowrap ${
                copied ? 'akuru-btn-done border-transparent' : ''
              }`}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied text' : 'Copy text'}</span>
            </button>

            <a
              href={`/privacy.html#${activeTab}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text-muted)] hover:text-[var(--orange)] hover:border-[var(--orange)] transition-all whitespace-nowrap"
            >
              <span>Full page</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <button
            type="button"
            onPointerDown={spawnRipple}
            onClick={onClose}
            className="akuru-ripple-host rounded-full px-5 py-2 text-[13px] font-semibold bg-[var(--orange)] text-[var(--orange-text)] cursor-pointer transition-all hover:bg-[var(--orange-hover)] active:scale-95 whitespace-nowrap"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
