import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyToClipboard } from './storage';

const CodeBlock: React.FC<{ lang: string; code: string }> = ({ lang, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await copyToClipboard(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="my-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] overflow-hidden">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-[var(--border)] text-[11.5px] text-[var(--text-muted)]">
        <span className="font-mono-tabular uppercase tracking-wide">{lang || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-medium hover:bg-[var(--sidebar-hover)] hover:text-[var(--text)] cursor-pointer transition-colors"
        >
          {copied ? <Check className="w-3 h-3 text-[var(--emerald)]" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="thin-scroll overflow-x-auto p-3.5 m-0 text-[13px] leading-[1.6] font-mono-tabular text-[var(--text)]">
        <code>{code}</code>
      </pre>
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
    const fenceRegex = /```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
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

    while ((match = fenceRegex.exec(content)) !== null) {
      if (match.index > lastIndex) {
        pushTextBlocks(content.slice(lastIndex, match.index));
      }
      const lang = match[1] || '';
      const code = match[2].replace(/\n$/, '');
      parts.push(<CodeBlock key={`cb-${blockKey++}`} lang={lang} code={code} />);
      lastIndex = fenceRegex.lastIndex;
    }

    if (lastIndex < content.length) {
      pushTextBlocks(content.slice(lastIndex));
    }

    return (
      <div className="font-mixed text-[14.5px] sm:text-[15px] text-[var(--text)] space-y-0.5">
        {parts}
      </div>
    );
  }
);
SafeMarkdown.displayName = 'SafeMarkdown';
