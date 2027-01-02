import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileCode2,
  FileText,
  Mail,
  MessageSquare,
  Sparkles,
  Terminal,
  WrapText,
} from 'lucide-react';
import { copyToClipboard } from './storage';
import { highlightCodeLine, parseFenceMeta, type CopyBlockKind } from './codeHighlight';

const COLLAPSE_THRESHOLD = 28;
const COLLAPSE_PREVIEW_LINES = 18;
const FOOTER_COPY_THRESHOLD = 14;

function sanitizeDownloadFilename(rawName: string | null, ext: string): string {
  if (rawName) {
    const clean = rawName
      .split(/[\\/]/)
      .pop()
      ?.replace(/[^a-zA-Z0-9._-]/g, '')
      .trim();
    if (clean && clean.length >= 2) return clean;
  }
  return ext === 'Dockerfile' ? 'Dockerfile' : `akuru-snippet.${ext || 'txt'}`;
}

function renderBlockIcon(kind: CopyBlockKind): React.ReactNode {
  const cls = 'w-3.5 h-3.5 shrink-0';
  if (kind === 'terminal') return <Terminal className={`${cls} text-[var(--emerald)]`} />;
  if (kind === 'email') return <Mail className={`${cls} text-[var(--accent)]`} />;
  if (kind === 'message') return <MessageSquare className={`${cls} text-[var(--accent)]`} />;
  if (kind === 'prompt') return <Sparkles className={`${cls} text-[var(--accent)]`} />;
  if (kind === 'text') return <FileText className={`${cls} text-[var(--accent)]`} />;
  return <FileCode2 className={`${cls} text-[var(--accent)]`} />;
}

const CodeBlock: React.FC<{ rawInfo: string; code: string; isStreaming?: boolean }> = ({
  rawInfo,
  code,
  isStreaming = false,
}) => {
  const [copied, setCopied] = useState(false);
  const [wrapLines, setWrapLines] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const meta = useMemo(() => parseFenceMeta(rawInfo, code), [rawInfo, code]);
  const isCodeLike = meta.kind === 'code' || meta.kind === 'terminal';

  const lines = useMemo(() => code.split('\n'), [code]);
  const totalLines = lines.length;
  const canCollapse = !isStreaming && totalLines > COLLAPSE_THRESHOLD;
  const visibleLines = canCollapse && !expanded ? lines.slice(0, COLLAPSE_PREVIEW_LINES) : lines;
  const showLineNumbers = isCodeLike && meta.kind !== 'terminal' && totalLines >= 2;
  const showBottomCopy = !isStreaming && (!canCollapse || expanded) && totalLines > FOOTER_COPY_THRESHOLD;

  const handleCopy = async () => {
    await copyToClipboard(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleDownload = () => {
    const filename = sanitizeDownloadFilename(meta.filename, meta.ext);
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const copyButton = (compact = false) => (
    <button
      type="button"
      onClick={() => void handleCopy()}
      title={copied ? 'Copied to clipboard' : 'Copy'}
      aria-label={copied ? 'Copied' : `Copy ${meta.label}`}
      className={`inline-flex items-center gap-1.5 rounded-lg font-medium cursor-pointer transition-all active:scale-[0.96] shrink-0 ${
        compact ? 'px-2.5 py-1 text-[11.5px]' : 'px-2.5 py-1 text-[12px]'
      } ${
        copied
          ? 'bg-[#188038]/12 dark:bg-[#81c995]/18 text-[#188038] dark:text-[#81c995] border border-[#188038]/30 dark:border-[#81c995]/35'
          : isCodeLike
            ? 'bg-white dark:bg-[#21262d] hover:bg-[#f3f4f6] dark:hover:bg-[#30363d] text-[#24292f] dark:text-[#e6edf3] border border-[#d0d7de] dark:border-[#363c44]'
            : 'bg-[var(--surface)] hover:bg-[var(--accent-soft)] text-[var(--text)] border border-[var(--border)] hover:border-[var(--accent)]/40'
      }`}
    >
      {copied ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
      <span>{copied ? 'Copied' : 'Copy'}</span>
    </button>
  );

  // Ready-to-copy draft card (emails, messages, captions, prompts, Sinhala/English text)
  if (!isCodeLike) {
    return (
      <div className="my-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-[var(--border)] bg-[var(--surface-soft)]/80">
          <div className="flex items-center gap-2 min-w-0">
            {renderBlockIcon(meta.kind)}
            <span className="text-[12px] font-semibold text-[var(--text)] truncate">
              {meta.label}
            </span>
            {meta.filename && (
              <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-[var(--surface)] border border-[var(--border)] font-mono-tabular text-[11px] text-[var(--text-muted)] truncate max-w-[180px]">
                {meta.filename}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleDownload}
              title="Download as file"
              aria-label={`Download ${meta.label}`}
              className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            {copyButton()}
          </div>
        </div>

        <div className="relative">
          <div className="px-4 py-3.5 text-[14.5px] leading-[1.72] font-mixed text-[var(--text)] whitespace-pre-wrap break-words select-text">
            {visibleLines.join('\n')}
          </div>

          {canCollapse && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="w-full flex items-center justify-center gap-1.5 py-2 border-t border-[var(--border)] bg-[var(--surface-soft)]/60 hover:bg-[var(--surface-soft)] text-[12px] font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer transition-colors"
            >
              {expanded ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>Show less</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>Show all {totalLines} lines</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    );
  }

  // Polished IDE-style code & terminal tab
  return (
    <div className="my-3.5 rounded-2xl border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-[#d0d7de] dark:border-[#30363d] bg-[#eaeef2] dark:bg-[#161b22]">
        <div className="flex items-center gap-2 min-w-0">
          {renderBlockIcon(meta.kind)}
          <span className="text-[12px] font-semibold text-[#24292f] dark:text-[#e6edf3] truncate">
            {meta.label}
          </span>
          {meta.filename && (
            <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-white/80 dark:bg-[#0d1117] border border-[#d0d7de] dark:border-[#30363d] font-mono-tabular text-[11px] text-[#57606a] dark:text-[#9aa0a6] truncate max-w-[180px]">
              {meta.filename}
            </span>
          )}
          {totalLines >= 5 && (
            <span className="hidden md:inline text-[11px] font-mono-tabular text-[#6e7781] dark:text-[#7d8590] shrink-0">
              {totalLines} lines
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setWrapLines((v) => !v)}
            title={wrapLines ? 'Disable line wrap' : 'Wrap long lines'}
            aria-label={wrapLines ? 'Disable line wrap' : 'Wrap long lines'}
            aria-pressed={wrapLines}
            className={`w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
              wrapLines
                ? 'bg-[#dbeafe] dark:bg-[#1f6feb]/25 text-[#0969da] dark:text-[#79c0ff]'
                : 'text-[#57606a] dark:text-[#9aa0a6] hover:text-[#24292f] dark:hover:text-[#e6edf3] hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            <WrapText className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDownload}
            title={`Download ${sanitizeDownloadFilename(meta.filename, meta.ext)}`}
            aria-label={`Download ${meta.label}`}
            className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[#57606a] dark:text-[#9aa0a6] hover:text-[#24292f] dark:hover:text-[#e6edf3] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          {copyButton()}
        </div>
      </div>

      <div className="relative">
        <pre
          className={`thin-scroll m-0 px-3.5 py-3 text-[12.8px] sm:text-[13px] leading-[1.62] font-mono-tabular text-[#1f2328] dark:text-[#e6edf3] ${
            wrapLines ? 'whitespace-pre-wrap break-words' : 'overflow-x-auto whitespace-pre'
          }`}
        >
          <code className="block">
            {visibleLines.map((line, idx) => (
              <span
                key={idx}
                className={showLineNumbers ? 'flex items-start gap-3.5' : 'block'}
              >
                {showLineNumbers && (
                  <span
                    aria-hidden="true"
                    className="select-none shrink-0 w-7 text-right text-[11.5px] leading-[1.78] text-[#8c959f] dark:text-[#484f58]"
                  >
                    {idx + 1}
                  </span>
                )}
                <span className={showLineNumbers ? 'min-w-0 flex-1' : ''}>
                  {line ? highlightCodeLine(line, meta.lang, idx) : ' '}
                </span>
              </span>
            ))}
          </code>
        </pre>

        {showBottomCopy && (
          <div className="flex justify-end px-3 pb-2.5 pt-0.5">
            {copyButton(true)}
          </div>
        )}

        {canCollapse && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="w-full flex items-center justify-center gap-1.5 py-2 border-t border-[#d0d7de] dark:border-[#30363d] bg-[#eaeef2]/80 dark:bg-[#161b22]/90 hover:bg-[#eaeef2] dark:hover:bg-[#1c2128] text-[12px] font-medium text-[#57606a] dark:text-[#9aa0a6] hover:text-[#24292f] dark:hover:text-[#e6edf3] cursor-pointer transition-colors"
          >
            {expanded ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Collapse code</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Show all {totalLines} lines</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
};

function sanitizeHref(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function formatSourceDomain(rawUrl: string): string {
  try {
    const host = new URL(rawUrl).hostname.replace(/^www\./i, '');
    return host || 'source';
  } catch {
    return 'source';
  }
}

function renderInline(
  text: string,
  keyPrefix: string,
  showFullUrls = false
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Matches: **bold**, `code`, [label](url), bare https://url, *italic*
  const pattern =
    /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\(([^)\s]+)\)|https?:\/\/[^\s<>)\]]+|(?<!\*)\*[^*\n]+\*(?!\*))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;

    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-[var(--text)]">
          {renderInline(token.slice(2, -2), `${key}-b`, showFullUrls)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="px-1.5 py-0.5 rounded-md bg-[var(--surface-soft)] border border-[var(--border)] font-mono-tabular text-[0.87em] text-[var(--text)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[')) {
      const closeBracket = token.indexOf(']');
      const rawLabel = token.slice(1, closeBracket);
      const safeUrl = sanitizeHref(match[2] || '');
      if (safeUrl) {
        const labelLooksLikeUrl = /^https?:\/\//i.test(rawLabel.trim());
        const displayLabel =
          !showFullUrls && labelLooksLikeUrl ? formatSourceDomain(safeUrl) : rawLabel;
        nodes.push(
          <a
            key={key}
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            title={safeUrl}
            className="text-[var(--accent)] underline decoration-[var(--accent)]/40 underline-offset-2 hover:decoration-[var(--accent)] transition-colors break-words"
          >
            {displayLabel}
          </a>
        );
      } else {
        nodes.push(rawLabel);
      }
    } else if (/^https?:\/\//i.test(token)) {
      const trimmed = token.replace(/[.,;:!?)]+$/, '');
      const trailing = token.slice(trimmed.length);
      const safeUrl = sanitizeHref(trimmed);
      if (safeUrl) {
        nodes.push(
          <a
            key={key}
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            title={safeUrl}
            className={
              showFullUrls
                ? 'text-[var(--accent)] underline underline-offset-2 break-all hover:opacity-80'
                : 'inline-flex items-center px-1.5 py-0.5 rounded-md bg-[var(--surface-soft)] border border-[var(--border)] text-[0.86em] font-medium text-[var(--text-muted)] hover:text-[var(--accent)] hover:border-[var(--border-strong)] no-underline transition-colors'
            }
          >
            {showFullUrls ? safeUrl : formatSourceDomain(safeUrl)}
          </a>
        );
        if (trailing) nodes.push(trailing);
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  return /^\|?[\s:|-]+\|?$/.test(trimmed) && splitTableRow(trimmed).every((c) => /^:?-{2,}:?$/.test(c));
}

function isSpecialLineStart(rawLine: string): boolean {
  const trimmed = rawLine.trim();
  if (!trimmed) return true;
  if (/^(#{1,4}\s+|>\s+|[-*•]\s+|\d+[.)]\s+|---+$|\*\*\*+$)/.test(trimmed)) return true;
  if (trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length > 2) return true;
  return false;
}

/**
 * Renders a safe, clean editorial subset of Markdown using React elements
 * (never dangerouslySetInnerHTML). Supports headings, tables, nested lists,
 * blockquotes, fenced code blocks, and compact domain link display.
 */
export const SafeMarkdown: React.FC<{ content: string; showFullUrls?: boolean }> = React.memo(
  ({ content, showFullUrls = false }) => {
    const parts: React.ReactNode[] = [];
    let blockKey = 0;

    const pushTextBlocks = (chunk: string) => {
      const lines = chunk.replace(/\r\n/g, '\n').split('\n');
      let i = 0;

      while (i < lines.length) {
        const rawLine = lines[i];
        const trimmed = rawLine.trim();

        if (!trimmed) {
          i++;
          continue;
        }

        // Headings (H1–H4)
        const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
        if (headingMatch) {
          const level = headingMatch[1].length;
          const text = headingMatch[2].replace(/\s+#+$/, '');
          const cls =
            level === 1
              ? 'font-brand text-[19px] sm:text-[20px] font-semibold mt-5 first:mt-0 mb-2 text-[var(--text)] tracking-tight leading-snug'
              : level === 2
                ? 'font-brand text-[16.5px] sm:text-[17.5px] font-semibold mt-4.5 first:mt-0 mb-1.5 text-[var(--text)] tracking-tight leading-snug'
                : level === 3
                  ? 'font-brand text-[15px] sm:text-[15.5px] font-semibold mt-4 first:mt-0 mb-1.5 text-[var(--text)] leading-snug'
                  : 'text-[13.5px] sm:text-[14px] font-semibold mt-3 first:mt-0 mb-1 text-[var(--text)] uppercase tracking-[0.03em] opacity-90';
          parts.push(
            <div key={`h-${blockKey++}`} className={cls}>
              {renderInline(text, `hi-${blockKey}`, showFullUrls)}
            </div>
          );
          i++;
          continue;
        }

        // Markdown Table
        if (
          trimmed.includes('|') &&
          i + 1 < lines.length &&
          isTableSeparatorLine(lines[i + 1])
        ) {
          const headers = splitTableRow(trimmed);
          i += 2;
          const rows: string[][] = [];
          while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
            rows.push(splitTableRow(lines[i]));
            i++;
          }
          const tableKey = blockKey++;
          parts.push(
            <div
              key={`tbl-${tableKey}`}
              className="my-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
            >
              <div className="thin-scroll overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13.5px] sm:text-[14px]">
                  <thead className="bg-[var(--surface-soft)] border-b border-[var(--border)]">
                    <tr>
                      {headers.map((h, hi) => (
                        <th
                          key={hi}
                          className="px-3.5 py-2.5 font-semibold text-[var(--text)] whitespace-nowrap"
                        >
                          {renderInline(h, `th-${tableKey}-${hi}`, showFullUrls)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {rows.map((row, ri) => (
                      <tr key={ri} className="hover:bg-[var(--surface-soft)]/50 transition-colors">
                        {headers.map((_, ci) => (
                          <td
                            key={ci}
                            className="px-3.5 py-2.5 text-[var(--text)] align-top leading-relaxed"
                          >
                            {renderInline(row[ci] || '', `td-${tableKey}-${ri}-${ci}`, showFullUrls)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
          continue;
        }

        // Blockquote
        if (trimmed.startsWith('> ')) {
          const quoteLines: string[] = [];
          while (i < lines.length && lines[i].trim().startsWith('> ')) {
            quoteLines.push(lines[i].trim().slice(2));
            i++;
          }
          const qKey = blockKey++;
          parts.push(
            <blockquote
              key={`q-${qKey}`}
              className="my-3 pl-3.5 py-1 border-l-2 border-[var(--accent)] text-[var(--text-muted)] bg-[var(--surface-soft)]/40 rounded-r-lg"
            >
              {quoteLines.map((ql, qi) => (
                <p key={qi} className="my-0.5 leading-[1.68]">
                  {renderInline(ql, `qi-${qKey}-${qi}`, showFullUrls)}
                </p>
              ))}
            </blockquote>
          );
          continue;
        }

        // Unordered list (supports simple indentation for sub-bullets)
        if (/^[-*•]\s+/.test(trimmed)) {
          const items: { text: string; nested: boolean }[] = [];
          while (i < lines.length) {
            const curRaw = lines[i];
            const curTrim = curRaw.trim();
            if (!/^[-*•]\s+/.test(curTrim)) break;
            const indent = curRaw.match(/^\s*/)?.[0].length || 0;
            items.push({
              text: curTrim.replace(/^[-*•]\s+/, ''),
              nested: indent >= 2,
            });
            i++;
          }
          const ulKey = blockKey++;
          parts.push(
            <ul key={`ul-${ulKey}`} className="my-2.5 pl-5 list-disc space-y-1.5 marker:text-[var(--text-muted)]">
              {items.map((it, li) => (
                <li
                  key={li}
                  className={`leading-[1.7] ${it.nested ? 'ml-5 list-[circle]' : ''}`}
                >
                  {renderInline(it.text, `uli-${ulKey}-${li}`, showFullUrls)}
                </li>
              ))}
            </ul>
          );
          continue;
        }

        // Ordered list (allows indented sub-bullets tucked right under a numbered item)
        if (/^\d+[.)]\s+/.test(trimmed)) {
          const items: { text: string; sub: string[] }[] = [];
          while (i < lines.length) {
            const curRaw = lines[i];
            const curTrim = curRaw.trim();
            if (/^\d+[.)]\s+/.test(curTrim)) {
              items.push({
                text: curTrim.replace(/^\d+[.)]\s+/, ''),
                sub: [],
              });
              i++;
            } else if (
              items.length > 0 &&
              (curRaw.match(/^\s*/)?.[0].length || 0) >= 2 &&
              /^[-*•]\s+/.test(curTrim)
            ) {
              items[items.length - 1].sub.push(curTrim.replace(/^[-*•]\s+/, ''));
              i++;
            } else {
              break;
            }
          }
          const olKey = blockKey++;
          parts.push(
            <ol
              key={`ol-${olKey}`}
              className="my-2.5 pl-5 list-decimal space-y-2 marker:font-semibold marker:text-[var(--text-muted)]"
            >
              {items.map((it, li) => (
                <li key={li} className="leading-[1.7] pl-0.5">
                  <div>{renderInline(it.text, `oli-${olKey}-${li}`, showFullUrls)}</div>
                  {it.sub.length > 0 && (
                    <ul className="mt-1.5 pl-4 list-disc space-y-1 marker:text-[var(--text-muted)]">
                      {it.sub.map((s, si) => (
                        <li key={si} className="leading-[1.65]">
                          {renderInline(s, `olis-${olKey}-${li}-${si}`, showFullUrls)}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          );
          continue;
        }

        // Horizontal rule
        if (/^(---+|\*\*\*+)$/.test(trimmed)) {
          parts.push(<hr key={`hr-${blockKey++}`} className="my-4 border-[var(--border)]" />);
          i++;
          continue;
        }

        // Regular paragraph (group contiguous plain lines)
        const paraLines: string[] = [];
        while (i < lines.length && !isSpecialLineStart(lines[i])) {
          paraLines.push(lines[i]);
          i++;
        }
        const pKey = blockKey++;
        parts.push(
          <p
            key={`p-${pKey}`}
            className="my-2 first:mt-0 last:mb-0 leading-[1.75] whitespace-pre-wrap break-words"
          >
            {paraLines.map((pl, pi) => (
              <React.Fragment key={pi}>
                {pi > 0 && <br />}
                {renderInline(pl, `pi-${pKey}-${pi}`, showFullUrls)}
              </React.Fragment>
            ))}
          </p>
        );
      }
    };

    const normalized = content.replace(/\r\n/g, '\n');
    const allLines = normalized.split('\n');
    let textBuffer: string[] = [];
    let li = 0;

    const flushText = () => {
      if (textBuffer.length > 0) {
        pushTextBlocks(textBuffer.join('\n'));
        textBuffer = [];
      }
    };

    while (li < allLines.length) {
      const openMatch = allLines[li].match(/^(\s*)(`{3,})\s*([^\n`]*)$/);
      if (openMatch) {
        flushText();
        const leadIndent = openMatch[1];
        const fenceChars = openMatch[2];
        const rawInfo = openMatch[3].trim();
        const codeLines: string[] = [];
        let closed = false;
        li++;
        while (li < allLines.length) {
          const closeMatch = allLines[li].match(/^\s*(`{3,})\s*$/);
          if (closeMatch && closeMatch[1].length >= fenceChars.length) {
            closed = true;
            li++;
            break;
          }
          const line =
            leadIndent && allLines[li].startsWith(leadIndent)
              ? allLines[li].slice(leadIndent.length)
              : allLines[li];
          codeLines.push(line);
          li++;
        }
        parts.push(
          <CodeBlock
            key={`cb-${blockKey++}`}
            rawInfo={rawInfo}
            code={codeLines.join('\n').replace(/\n+$/, '')}
            isStreaming={!closed}
          />
        );
      } else {
        textBuffer.push(allLines[li]);
        li++;
      }
    }

    flushText();

    return (
      <div className="font-mixed text-[14.5px] sm:text-[15px] text-[var(--text)] space-y-0.5">
        {parts}
      </div>
    );
  }
);
SafeMarkdown.displayName = 'SafeMarkdown';
