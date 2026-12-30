import React, { useEffect, useRef, useState } from 'react';
import { Copy, Download, FileJson, Upload, X } from 'lucide-react';
import type { Conversation, Theme } from '../types';
import {
  buildBackupJson,
  copyToClipboard,
  downloadTextFile,
  loadStoredRecentEmojis,
  loadStoredSkinTone,
  parseBackupJson,
  spawnRipple,
} from '../utils/storage';

interface ExportModalProps {
  open: boolean;
  initialTab?: 'txt' | 'backup';
  txtContent: string;
  conversations: Conversation[];
  theme: Theme;
  fontSize: number;
  onClose: () => void;
  onRestore: (
    restored: Conversation[],
    strategy: 'merge' | 'replace',
    prefs?: { fontSize?: number; theme?: Theme }
  ) => void;
  onNotify: (msg: string) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  initialTab = 'txt',
  txtContent,
  conversations,
  theme,
  fontSize,
  onClose,
  onRestore,
  onNotify,
}) => {
  const [tab, setTab] = useState<'txt' | 'backup'>(initialTab);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [restoreError, setRestoreError] = useState<string>('');
  const [copyDone, setCopyDone] = useState(false);
  const [dlDone, setDlDone] = useState(false);
  const [jsonDone, setJsonDone] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimer = useRef<number | null>(null);
  const dlTimer = useRef<number | null>(null);
  const jsonTimer = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setRestoreError('');
    }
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
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      if (dlTimer.current) window.clearTimeout(dlTimer.current);
      if (jsonTimer.current) window.clearTimeout(jsonTimer.current);
    };
  }, []);

  const handleCopyAll = async () => {
    await copyToClipboard(txtContent);
    setCopyDone(true);
    onNotify('Copied all conversations ✓');
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopyDone(false), 1250);
  };

  const handleDownloadTxt = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `akuru-conversations-${dateStamp}.txt`;
    downloadTextFile(filename, txtContent, 'text/plain;charset=utf-8');
    setDlDone(true);
    onNotify(`Downloaded ${filename} ✓`);
    if (dlTimer.current) window.clearTimeout(dlTimer.current);
    dlTimer.current = window.setTimeout(() => setDlDone(false), 1250);
  };

  const handleDownloadJson = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `akuru-backup-${dateStamp}.json`;
    const json = buildBackupJson(conversations, {
      theme,
      fontSize,
      skinTone: loadStoredSkinTone(),
      recentEmojis: loadStoredRecentEmojis(),
    });
    downloadTextFile(filename, json, 'application/json;charset=utf-8');
    setJsonDone(true);
    onNotify(`Saved backup ${filename} ✓`);
    if (jsonTimer.current) window.clearTimeout(jsonTimer.current);
    jsonTimer.current = window.setTimeout(() => setJsonDone(false), 1250);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setRestoreError('');
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      if (!parsed.ok) {
        setRestoreError(parsed.error || 'Invalid backup file.');
        return;
      }
      onRestore(parsed.conversations, restoreMode, {
        fontSize: parsed.fontSize,
        theme: parsed.theme,
      });
      onClose();
    } catch {
      setRestoreError('Failed to read the selected file.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exportTitle"
      aria-hidden={!open}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`fixed inset-0 z-55 bg-[#0c0e14]/55 backdrop-blur-sm flex items-center justify-center p-4 transition-all duration-250 ${
        open ? 'opacity-100 pointer-events-auto visible' : 'opacity-0 pointer-events-none invisible'
      }`}
    >
      <div
        className={`w-full max-w-[560px] max-h-[88dvh] bg-[var(--surface)] border border-[var(--border)] rounded-[20px] shadow-[0_22px_60px_rgba(0,0,0,0.35)] p-5 flex flex-col gap-3.5 transition-all duration-300 ${
          open ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-4 scale-95 opacity-0'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="exportTitle" className="font-brand text-[18px] font-bold text-[var(--text)]">
            Export &amp; Backup
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="akuru-btn-shadow w-[38px] h-[38px] rounded-[11px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] inline-flex items-center justify-center cursor-pointer transition-all hover:text-[var(--text)] hover:border-[var(--accent)] active:scale-90"
          >
            <X className="w-[18px] h-[18px]" />
          </button>
        </div>

        {/* Mode Switch */}
        <div
          role="tablist"
          aria-label="Export or backup mode"
          className="inline-flex self-start bg-[var(--surface-soft)] border border-[var(--border)] p-[3px] rounded-[11px] gap-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'txt'}
            onClick={() => setTab('txt')}
            className={`px-3.5 py-1.5 rounded-[8px] text-[13px] font-semibold cursor-pointer transition-all whitespace-nowrap ${
              tab === 'txt'
                ? 'bg-[var(--orange)] text-[var(--orange-text)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Export .txt
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'backup'}
            onClick={() => setTab('backup')}
            className={`px-3.5 py-1.5 rounded-[8px] text-[13px] font-semibold cursor-pointer transition-all whitespace-nowrap ${
              tab === 'backup'
                ? 'bg-[var(--orange)] text-[var(--orange-text)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Backup / Restore JSON
          </button>
        </div>

        {tab === 'txt' ? (
          <>
            <textarea
              readOnly
              value={txtContent}
              aria-label="Export preview"
              className="thin-scroll w-full h-[250px] resize-y rounded-[12px] border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] p-3 font-si text-[13px] leading-relaxed outline-none"
            />
            <p className="text-[12.5px] text-[var(--text-muted)]">
              Saved as UTF-8 <code className="font-mono-tabular">.txt</code> so Sinhala Unicode
              opens cleanly in Notepad, Word, and mobile apps. If your browser blocks downloads, tap{' '}
              <strong className="font-semibold text-[var(--text)]">Copy All</strong>.
            </p>
            <div className="flex items-center justify-end gap-2 flex-wrap">
              <button
                type="button"
                onPointerDown={spawnRipple}
                onClick={handleCopyAll}
                className={`akuru-ripple-host akuru-btn-shadow inline-flex items-center gap-1.5 rounded-[11px] px-4 py-2.5 text-[13.5px] font-semibold bg-[var(--btn-neutral)] text-[var(--text)] border border-[var(--border)] cursor-pointer transition-all hover:bg-[var(--btn-neutral-hover)] active:scale-95 whitespace-nowrap ${
                  copyDone ? 'akuru-btn-done border-transparent' : ''
                }`}
              >
                <Copy className="w-4 h-4" />
                <span>{copyDone ? 'Copied ✓' : 'Copy All'}</span>
              </button>
              <button
                type="button"
                onPointerDown={spawnRipple}
                onClick={handleDownloadTxt}
                className={`akuru-ripple-host akuru-btn-shadow inline-flex items-center gap-1.5 rounded-[11px] px-4 py-2.5 text-[13.5px] font-semibold bg-[var(--orange)] text-[var(--orange-text)] cursor-pointer transition-all hover:bg-[var(--orange-hover)] active:scale-95 whitespace-nowrap ${
                  dlDone ? 'akuru-btn-done' : ''
                }`}
              >
                <Download className="w-4 h-4" />
                <span>{dlDone ? 'Downloaded ✓' : 'Download .txt'}</span>
              </button>
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-3">
            {/* Download Backup */}
            <div className="rounded-[14px] border border-[var(--border)] bg-[var(--surface-soft)] p-4 flex flex-col gap-2.5">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--text)]">
                <FileJson className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <span>Backup all drafts locally</span>
              </div>
              <p className="text-[12.5px] text-[var(--text-muted)] leading-relaxed">
                Download a complete <code className="font-mono-tabular">.json</code> backup of your{' '}
                <strong className="text-[var(--text)] font-mono-tabular">
                  {conversations.length}
                </strong>{' '}
                saved draft{conversations.length === 1 ? '' : 's'} plus theme and font size settings.
                Everything stays private on your device.
              </p>
              <button
                type="button"
                onPointerDown={spawnRipple}
                onClick={handleDownloadJson}
                className={`akuru-ripple-host akuru-btn-shadow self-start inline-flex items-center gap-1.5 rounded-[11px] px-4 py-2 text-[13px] font-semibold bg-[var(--orange)] text-[var(--orange-text)] cursor-pointer transition-all hover:bg-[var(--orange-hover)] active:scale-95 whitespace-nowrap ${
                  jsonDone ? 'akuru-btn-done' : ''
                }`}
              >
                <Download className="w-4 h-4" />
                <span>{jsonDone ? 'Backup Saved ✓' : 'Download Backup .json'}</span>
              </button>
            </div>

            {/* Restore Backup */}
            <div className="rounded-[14px] border border-[var(--border)] bg-[var(--surface-soft)] p-4 flex flex-col gap-2.5">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--text)]">
                <Upload className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <span>Restore from backup file</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap text-[12.5px] text-[var(--text-muted)]">
                <span>On import:</span>
                <button
                  type="button"
                  onClick={() => setRestoreMode('merge')}
                  className={`px-3 py-1 rounded-full text-[12px] font-semibold border cursor-pointer transition-all ${
                    restoreMode === 'merge'
                      ? 'bg-[var(--orange)] text-[var(--orange-text)] border-transparent'
                      : 'bg-[var(--surface)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text)]'
                  }`}
                >
                  Merge with existing
                </button>
                <button
                  type="button"
                  onClick={() => setRestoreMode('replace')}
                  className={`px-3 py-1 rounded-full text-[12px] font-semibold border cursor-pointer transition-all ${
                    restoreMode === 'replace'
                      ? 'bg-[#d94a4a] text-white border-transparent'
                      : 'bg-[var(--surface)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text)]'
                  }`}
                >
                  Replace all
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onPointerDown={spawnRipple}
                onClick={() => fileInputRef.current?.click()}
                className="akuru-ripple-host akuru-btn-shadow self-start inline-flex items-center gap-1.5 rounded-[11px] px-4 py-2 text-[13px] font-semibold bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] cursor-pointer transition-all hover:border-[var(--accent)] active:scale-95 whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                <span>Choose .json file…</span>
              </button>
              {restoreError && (
                <p role="alert" className="text-[12.5px] font-medium text-[#d94a4a]">
                  {restoreError}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
