import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ClipboardPaste, Copy, Download, Share2, Type, X } from 'lucide-react';
import { useSlidingIndicator } from '../hooks/useSlidingIndicator';
import type { ConverterMode } from '../types';
import {
  getActiveWordAtCursor,
  getSinglishSuggestions,
  type SinglishSuggestion,
} from '../utils/suggestions';

interface ConverterWorkspaceProps {
  mode: ConverterMode;
  inputValue: string;
  outputValue: string;
  fontSize: number;
  statusLabel: string;
  statusLive: boolean;
  isLoading: boolean;
  pulseSeq: number;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  outputRef: React.RefObject<HTMLTextAreaElement | null>;
  onModeChange: (mode: ConverterMode) => void;
  onInputChange: (val: string) => void;
  onOutputChange: (val: string) => void;
  onFontSizeChange: (size: number) => void;
  onRecordSelection: (box: 'input' | 'output', el: HTMLTextAreaElement) => void;
  onApplySuggestion: (start: number, end: number, replacementKey: string) => void;
  onTrySample: () => void;
  onClear: () => void;
  onPaste: () => void;
  onCopyOutput: () => Promise<boolean>;
  onDownloadSingle: () => void;
  onShare: () => void;
}

export const ConverterWorkspace: React.FC<ConverterWorkspaceProps> = ({
  mode,
  inputValue,
  outputValue,
  fontSize,
  statusLabel,
  statusLive,
  isLoading,
  inputRef,
  outputRef,
  onModeChange,
  onInputChange,
  onOutputChange,
  onFontSizeChange,
  onRecordSelection,
  onApplySuggestion,
  onTrySample,
  onClear,
  onPaste,
  onCopyOutput,
  onDownloadSingle,
  onShare,
}) => {
  const [copiedDone, setCopiedDone] = useState(false);
  const [uiMode, setUiMode] = useState<ConverterMode>(mode);
  const [cursorPos, setCursorPos] = useState<number>(inputValue.length);
  const copyTimerRef = useRef<number | null>(null);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const { setItemRef: setModeRef, indicatorStyle: modeIndicatorStyle } =
    useSlidingIndicator<ConverterMode>(uiMode);

  useEffect(() => {
    setUiMode(mode);
  }, [mode]);

  const handleSelectMode = (nextMode: ConverterMode) => {
    setUiMode(nextMode);
    onModeChange(nextMode);
  };

  const handleTrackInputCursor = (el: HTMLTextAreaElement) => {
    const nextPos = el.selectionStart ?? el.value.length;
    setCursorPos((prev) => (prev === nextPos ? prev : nextPos));
    onRecordSelection('input', el);
  };

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const wordCount = inputValue.trim() ? inputValue.trim().split(/\s+/).length : 0;

  const activeWord = useMemo(() => {
    if (mode !== 'singlish') return null;
    return getActiveWordAtCursor(inputValue, cursorPos);
  }, [mode, inputValue, cursorPos]);

  const suggestions: SinglishSuggestion[] = useMemo(() => {
    if (!activeWord) return [];
    return getSinglishSuggestions(activeWord.word, 6);
  }, [activeWord]);

  const handleSelectSuggestion = (s: SinglishSuggestion) => {
    if (!activeWord) return;
    onApplySuggestion(activeWord.start, activeWord.end, s.key);
    setCursorPos(activeWord.start + s.key.length + 1);
  };

  const handleCopy = async () => {
    const ok = await onCopyOutput();
    if (!ok) return;
    setCopiedDone(true);
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedDone(false), 1250);
  };

  return (
    <section id="converter" className="mb-8">
      {/* Compact Converter Toolbar */}
      <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
        <div className="flex items-center gap-2 min-w-0 text-[13px]">
          <span
            className={`font-medium inline-flex items-center gap-1.5 ${
              statusLive ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
            }`}
          >
            <span>{statusLabel}</span>
            {isLoading && (
              <span className="akuru-dots inline-flex gap-[3px]" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            )}
          </span>
          <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
          <span className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
            {wordCount} word{wordCount === 1 ? '' : 's'}
          </span>
        </div>

        <label
          className="inline-flex items-center gap-2 text-[12px] text-[var(--text-muted)] select-none"
          title="Adjust Sinhala output font size"
        >
          <Type className="w-3.5 h-3.5 shrink-0" />
          <input
            type="range"
            min={16}
            max={34}
            step={1}
            value={fontSize}
            onChange={(e) => onFontSizeChange(Number(e.target.value))}
            aria-label="Output font size"
            className="akuru-slider w-[80px]"
          />
          <span className="font-mono-tabular w-[30px] text-right">{fontSize}px</span>
        </label>
      </div>

      {/* Google Translate–style two-pane converter card */}
      <div className="akuru-card rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border)]">
        {/* Input Pane */}
        <div className="flex flex-col min-w-0 bg-[var(--surface)]">
          {/* Underline Mode Tabs */}
          <div className="flex items-center justify-between gap-2 px-3 sm:px-4 border-b border-[var(--border)] h-[46px]">
            <div
              role="tablist"
              aria-label="Converter mode"
              className="relative flex items-center h-full gap-1"
            >
              <button
                ref={setModeRef('singlish')}
                type="button"
                role="tab"
                aria-selected={uiMode === 'singlish'}
                onClick={() => handleSelectMode('singlish')}
                className={`relative h-full px-3 text-[13.5px] cursor-pointer transition-colors duration-150 whitespace-nowrap ${
                  uiMode === 'singlish'
                    ? 'text-[var(--accent)] font-semibold'
                    : 'text-[var(--text-muted)] font-medium hover:text-[var(--text)]'
                }`}
              >
                <span>Singlish</span>
              </button>
              <button
                ref={setModeRef('english')}
                type="button"
                role="tab"
                aria-selected={uiMode === 'english'}
                onClick={() => handleSelectMode('english')}
                className={`relative h-full px-3 text-[13.5px] cursor-pointer transition-colors duration-150 whitespace-nowrap ${
                  uiMode === 'english'
                    ? 'text-[var(--accent)] font-semibold'
                    : 'text-[var(--text-muted)] font-medium hover:text-[var(--text)]'
                }`}
              >
                <span>English</span>
              </button>
              <span
                aria-hidden="true"
                style={modeIndicatorStyle}
                className="h-[2.5px] rounded-t-full bg-[var(--accent)] absolute bottom-0 left-0 pointer-events-none"
              />
            </div>

            <button
              type="button"
              onClick={onTrySample}
              className="text-[12.5px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] px-2.5 py-1 rounded-md cursor-pointer transition-colors duration-100 whitespace-nowrap"
            >
              Sample
            </button>
          </div>

          {/* Input Textarea */}
          <textarea
            ref={inputRef}
            value={inputValue}
            onChange={(e) => {
              const nextPos = e.currentTarget.selectionStart ?? e.currentTarget.value.length;
              setCursorPos((prev) => (prev === nextPos ? prev : nextPos));
              onRecordSelection('input', e.currentTarget);
              onInputChange(e.target.value);
            }}
            onKeyDown={(e) => {
              if (mode === 'singlish' && e.key === 'Tab' && suggestions.length > 0 && activeWord) {
                e.preventDefault();
                handleSelectSuggestion(suggestions[0]);
              }
            }}
            onFocus={(e) => handleTrackInputCursor(e.currentTarget)}
            onClick={(e) => handleTrackInputCursor(e.currentTarget)}
            onKeyUp={(e) => handleTrackInputCursor(e.currentTarget)}
            onSelect={(e) => handleTrackInputCursor(e.currentTarget)}
            onMouseUp={(e) => handleTrackInputCursor(e.currentTarget)}
            onTouchEnd={(e) => handleTrackInputCursor(e.currentTarget)}
            placeholder={
              mode === 'singlish'
                ? 'Type Singlish here (e.g. ayubowan, kohomada, shrii lanka)'
                : 'Type English here (e.g. Good morning friend)'
            }
            spellCheck={false}
            aria-label={mode === 'singlish' ? 'Singlish input' : 'English input'}
            className="w-full flex-1 min-h-[136px] sm:min-h-[190px] resize-y bg-transparent text-[var(--text)] placeholder:text-[var(--lcd-placeholder)] px-4 py-3.5 font-mixed text-[16px] sm:text-[17px] leading-[1.55] outline-none"
          />

          {/* Live Suggestions Strip */}
          {mode === 'singlish' && suggestions.length > 0 && (
            <div
              aria-label="Singlish word suggestions"
              className="thin-scroll flex items-center gap-1.5 overflow-x-auto px-3 pb-2"
            >
              {suggestions.map((s, idx) => (
                <button
                  key={`${s.key}-${s.sinhala}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSelectSuggestion(s)}
                  title={`Replace with "${s.key}"`}
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-si text-[13.5px] leading-none cursor-pointer whitespace-nowrap transition-colors duration-100 ${
                    idx === 0
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)]/45 text-[var(--accent)] font-medium'
                      : 'bg-[var(--surface-soft)] border-[var(--border)] text-[var(--text)] hover:bg-[var(--btn-neutral-hover)]'
                  }`}
                >
                  <span>{s.sinhala}</span>
                  <span className="font-mono-tabular text-[10.5px] text-[var(--text-muted)]">
                    {s.key}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Input Action Bar */}
          <div className="flex items-center justify-between gap-2 px-3 sm:px-4 h-[48px] border-t border-[var(--border)]">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onPaste}
                className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--sidebar-hover)] cursor-pointer transition-colors duration-100 whitespace-nowrap"
              >
                <ClipboardPaste className="w-4 h-4 shrink-0" />
                <span>Paste</span>
              </button>
              {inputValue && (
                <button
                  type="button"
                  onClick={onClear}
                  className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--coral)] hover:bg-[var(--sidebar-hover)] cursor-pointer transition-colors duration-100 whitespace-nowrap"
                >
                  <X className="w-4 h-4 shrink-0" />
                  <span>Clear</span>
                </button>
              )}
            </div>
            <span className="font-mono-tabular text-[11.5px] text-[var(--text-muted)]">
              {inputValue.length} chars
            </span>
          </div>
        </div>

        {/* Output Pane */}
        <div className="flex flex-col min-w-0 bg-[var(--lcd-bg)]">
          <div className="flex items-center justify-between gap-2 px-4 border-b border-[var(--border)] h-[46px]">
            <span className="text-[13.5px] font-semibold text-[var(--text)]">
              Sinhala Unicode
            </span>
            <span className="text-[12px] text-[var(--text-muted)]">Plain text</span>
          </div>

          <textarea
            ref={outputRef}
            value={outputValue}
            style={{ fontSize: `${fontSize}px` }}
            onChange={(e) => {
              onRecordSelection('output', e.currentTarget);
              onOutputChange(e.target.value);
            }}
            onFocus={(e) => onRecordSelection('output', e.currentTarget)}
            onClick={(e) => onRecordSelection('output', e.currentTarget)}
            onKeyUp={(e) => onRecordSelection('output', e.currentTarget)}
            onSelect={(e) => onRecordSelection('output', e.currentTarget)}
            onMouseUp={(e) => onRecordSelection('output', e.currentTarget)}
            onTouchEnd={(e) => onRecordSelection('output', e.currentTarget)}
            placeholder="ආයුබෝවන්! ශ්‍රී ලංකාවට ඔබව සාදරයෙන් පිළිගන්නවා!"
            aria-label="Sinhala Unicode output"
            className={`w-full flex-1 min-h-[136px] sm:min-h-[190px] resize-y block bg-transparent text-[var(--lcd-ink)] placeholder:text-[var(--lcd-placeholder)] px-4 py-3.5 font-si leading-[1.55] outline-none ${
              isLoading ? 'opacity-60' : ''
            }`}
          />

          {/* Output Action Bar */}
          <div className="flex items-center justify-between gap-2 px-3 sm:px-4 h-[48px] border-t border-[var(--border)]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopy}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-medium bg-[var(--accent)] text-[var(--orange-text)] cursor-pointer transition-colors duration-100 hover:bg-[var(--orange-hover)] active:opacity-85 whitespace-nowrap ${
                  copiedDone ? 'akuru-btn-done' : ''
                }`}
              >
                {copiedDone ? (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{copiedDone ? 'Copied' : 'Copy'}</span>
              </button>

              <button
                type="button"
                onClick={onDownloadSingle}
                title="Download this draft as .txt"
                aria-label="Download this draft as .txt"
                className="w-8 h-8 rounded-full text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--sidebar-hover)] inline-flex items-center justify-center cursor-pointer transition-colors duration-100 shrink-0"
              >
                <Download className="w-4 h-4" />
              </button>

              {canShare && (
                <button
                  type="button"
                  onClick={onShare}
                  title="Share"
                  aria-label="Share Sinhala text"
                  className="w-8 h-8 rounded-full text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--sidebar-hover)] inline-flex items-center justify-center cursor-pointer transition-colors duration-100 shrink-0"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <span className="font-mono-tabular text-[11.5px] text-[var(--text-muted)]">
              {outputValue.length} chars
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
