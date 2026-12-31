import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ClipboardPaste, Copy, Download, Share2, Type } from 'lucide-react';
import type { ConverterMode } from '../types';
import { spawnRipple } from '../utils/storage';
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
  pulseSeq,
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
  const [pulsing, setPulsing] = useState(false);
  const [inputPulsing, setInputPulsing] = useState(false);
  const [cursorPos, setCursorPos] = useState<number>(inputValue.length);
  const copyTimerRef = useRef<number | null>(null);
  const inputPulseTimerRef = useRef<number | null>(null);
  const isMobileRef = useRef<boolean>(false);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => {
      isMobileRef.current = mq.matches;
    };
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const handleTrackInputCursor = (el: HTMLTextAreaElement) => {
    const nextPos = el.selectionStart ?? el.value.length;
    setCursorPos((prev) => (prev === nextPos ? prev : nextPos));
    onRecordSelection('input', el);
  };

  useEffect(() => {
    if (pulseSeq === 0 || isMobileRef.current) return;
    setPulsing(false);
    const raf = requestAnimationFrame(() => setPulsing(true));
    const timer = window.setTimeout(() => setPulsing(false), 420);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [pulseSeq]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      if (inputPulseTimerRef.current) window.clearTimeout(inputPulseTimerRef.current);
    };
  }, []);

  const triggerTypingPulse = () => {
    if (isMobileRef.current) return;
    setInputPulsing(false);
    requestAnimationFrame(() => setInputPulsing(true));
    if (inputPulseTimerRef.current) window.clearTimeout(inputPulseTimerRef.current);
    inputPulseTimerRef.current = window.setTimeout(() => setInputPulsing(false), 320);
  };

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
      {/* Section Header (echoes MOVEA "Continue Watching | 4 Movies") */}
      <div className="flex items-center justify-between gap-3 flex-wrap mb-3.5">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h2 className="font-brand text-[19px] font-bold text-[var(--text)]">Converter</h2>
          <span className="text-[var(--border-strong)]" aria-hidden="true">
            |
          </span>
          <span
            className={`text-[12.5px] font-medium inline-flex items-center gap-1.5 ${
              statusLive ? 'text-[var(--orange)]' : 'text-[var(--text-muted)]'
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
            className="akuru-slider w-[82px]"
          />
          <span className="font-mono-tabular w-[30px] text-right">{fontSize}px</span>
        </label>
      </div>

      {/* Two-Column Card Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 items-stretch">
        {/* Input Card */}
        <div className="akuru-card rounded-[20px] sm:rounded-[22px] p-3.5 sm:p-5 flex flex-col gap-2.5 sm:gap-3 min-w-0">
          <div className="flex items-center justify-between gap-2.5 flex-wrap">
            <div
              role="tablist"
              aria-label="Converter mode"
              className="inline-flex bg-[var(--surface-soft)] border border-[var(--border)] p-[3px] rounded-full gap-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'singlish'}
                onClick={() => onModeChange('singlish')}
                className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold cursor-pointer transition-[background-color,color,transform] duration-150 active:scale-95 whitespace-nowrap ${
                  mode === 'singlish'
                    ? 'bg-[var(--orange)] text-[var(--orange-text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Singlish
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'english'}
                onClick={() => onModeChange('english')}
                className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold cursor-pointer transition-[background-color,color,transform] duration-150 active:scale-95 whitespace-nowrap ${
                  mode === 'english'
                    ? 'bg-[var(--orange)] text-[var(--orange-text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                English
              </button>
            </div>

            <button
              type="button"
              onPointerDown={spawnRipple}
              onClick={onTrySample}
              className="akuru-ripple-host text-[12px] font-semibold text-[#a89bfa] hover:text-white bg-[#7b6cf6]/16 hover:bg-[#7b6cf6]/28 border border-[#7b6cf6]/28 px-3 py-1.5 rounded-full cursor-pointer transition-[background-color,color,transform] duration-150 active:scale-95 whitespace-nowrap"
            >
              Try sample
            </button>
          </div>

          <textarea
            ref={inputRef}
            value={inputValue}
            onChange={(e) => {
              setCursorPos((prev) => {
                const nextPos = e.currentTarget.selectionStart ?? e.currentTarget.value.length;
                return prev === nextPos ? prev : nextPos;
              });
              onRecordSelection('input', e.currentTarget);
              triggerTypingPulse();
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
                ? 'Type Singlish here… e.g. ayubowan! kohomadha? shrii lankaa'
                : 'Type English here… e.g. Good morning friend, welcome to Sri Lanka!'
            }
            spellCheck={false}
            aria-label={mode === 'singlish' ? 'Singlish input' : 'English input'}
            className={`akuru-input-box w-full flex-1 min-h-[124px] sm:min-h-[172px] resize-y rounded-[14px] sm:rounded-[16px] px-3.5 py-2.5 sm:px-4 sm:py-3.5 font-mixed text-[16px] sm:text-[15.5px] leading-[1.55] sm:leading-[1.6] ${
              inputPulsing ? 'typing-pulse' : ''
            }`}
          />

          {/* Live Singlish Suggestions Strip */}
          {mode === 'singlish' && suggestions.length > 0 && (
            <div
              aria-label="Singlish word suggestions"
              className="thin-scroll flex items-center gap-1.5 overflow-x-auto pb-0.5"
            >
              {suggestions.map((s, idx) => (
                <button
                  key={`${s.key}-${s.sinhala}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onPointerDown={spawnRipple}
                  onClick={() => handleSelectSuggestion(s)}
                  title={`Replace with "${s.key}"`}
                  style={{ animationDelay: `${idx * 28}ms` }}
                  className={`akuru-chip-enter akuru-ripple-host akuru-btn-press shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-si text-[14px] leading-none cursor-pointer whitespace-nowrap ${
                    idx === 0
                      ? 'bg-[var(--orange)] border-transparent text-[var(--orange-text)] font-semibold'
                      : 'bg-[var(--surface-soft)] border-[var(--border)] text-[var(--text)] hover:border-[var(--violet)]'
                  }`}
                >
                  <span>{s.sinhala}</span>
                  <span className="font-mono-tabular text-[10px] opacity-75 font-normal">
                    {s.key}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-2.5 flex-wrap pt-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onPointerDown={spawnRipple}
                onClick={onClear}
                className="akuru-ripple-host akuru-btn-press rounded-full px-4 py-2 text-[13px] font-semibold bg-[var(--btn-neutral)] border border-[var(--border)] text-[#f08b8b] cursor-pointer hover:bg-[#e86b6b]/20 hover:border-[#e86b6b]/40 whitespace-nowrap"
              >
                Clear
              </button>
              <button
                type="button"
                onPointerDown={spawnRipple}
                onClick={onPaste}
                className="akuru-ripple-host akuru-btn-press inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold bg-[var(--btn-neutral)] text-[var(--text)] border border-[var(--border)] cursor-pointer hover:bg-[var(--btn-neutral-hover)] whitespace-nowrap"
              >
                <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                <span>Paste</span>
              </button>
            </div>
            <span className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
              {wordCount} word{wordCount === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        {/* Output Card */}
        <div className="akuru-card rounded-[20px] sm:rounded-[22px] p-3.5 sm:p-5 flex flex-col gap-2.5 sm:gap-3 min-w-0">
          <div className="flex items-center justify-between gap-2 min-h-[34px]">
            <span className="font-brand text-[14.5px] font-bold text-[var(--text)]">
              Sinhala Unicode
            </span>
            <span className="font-mono-tabular text-[11.5px] text-[var(--text-muted)]">
              Clean plain text
            </span>
          </div>

          <div className="relative flex-1 flex flex-col">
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
              placeholder="ආයුබෝවන්! කොහොමද? ශ්‍රී ලංකා"
              aria-label="Sinhala Unicode output"
              className={`akuru-lcd w-full flex-1 min-h-[124px] sm:min-h-[172px] resize-y block rounded-[14px] sm:rounded-[16px] px-3.5 py-2.5 sm:px-4 sm:py-3.5 font-si font-medium leading-[1.55] outline-none ${
                pulsing ? 'pulse' : ''
              } ${isLoading ? 'loading' : ''}`}
            />
            {isLoading && (
              <div
                aria-hidden="true"
                className="translating-overlay absolute inset-0 rounded-[16px] pointer-events-none"
              />
            )}
          </div>

          <div className="flex items-center justify-between gap-2.5 flex-wrap pt-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              {/* Primary action styled like MOVEA's coral-orange "Watch Now" pill with frosted circular icon */}
              <button
                type="button"
                onPointerDown={spawnRipple}
                onClick={handleCopy}
                className={`akuru-ripple-host akuru-btn-shadow inline-flex items-center gap-2 rounded-full pl-1.5 pr-4 py-1.5 text-[13px] font-semibold bg-[var(--orange)] text-[var(--orange-text)] cursor-pointer transition-[background-color,color,transform] duration-150 md:hover:bg-[var(--orange-hover)] md:hover:-translate-y-px active:scale-95 whitespace-nowrap ${
                  copiedDone ? 'akuru-btn-done' : ''
                }`}
              >
                <span className="w-7 h-7 rounded-full bg-white/30 inline-flex items-center justify-center shrink-0">
                  {copiedDone ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </span>
                <span>{copiedDone ? 'Copied!' : 'Copy Unicode'}</span>
              </button>

              <button
                type="button"
                onPointerDown={spawnRipple}
                onClick={onDownloadSingle}
                title="Download this draft as .txt"
                aria-label="Download this draft as .txt"
                className="akuru-ripple-host inline-flex items-center justify-center rounded-full w-9 h-9 bg-[var(--btn-neutral)] text-[var(--text)] border border-[var(--border)] cursor-pointer transition-[background-color,color,transform] duration-150 md:hover:bg-[var(--btn-neutral-hover)] active:scale-90 shrink-0"
              >
                <Download className="w-4 h-4" />
              </button>

              {canShare && (
                <button
                  type="button"
                  onPointerDown={spawnRipple}
                  onClick={onShare}
                  className="akuru-ripple-host inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold bg-[var(--btn-neutral)] text-[var(--text)] border border-[var(--border)] cursor-pointer transition-[background-color,color,transform] duration-150 md:hover:bg-[var(--btn-neutral-hover)] active:scale-95 whitespace-nowrap"
                >
                  <Share2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Share</span>
                </button>
              )}
            </div>
            <span className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
              {outputValue.length} chars
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
