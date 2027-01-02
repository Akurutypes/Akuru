import React from 'react';

export type CopyBlockKind = 'code' | 'terminal' | 'email' | 'message' | 'prompt' | 'text';

export interface FenceMeta {
  lang: string;
  label: string;
  filename: string | null;
  ext: string;
  kind: CopyBlockKind;
}

const LANG_INFO: Record<string, { label: string; ext: string; kind?: CopyBlockKind }> = {
  js: { label: 'JavaScript', ext: 'js' },
  javascript: { label: 'JavaScript', ext: 'js' },
  mjs: { label: 'JavaScript', ext: 'mjs' },
  cjs: { label: 'JavaScript', ext: 'cjs' },
  jsx: { label: 'JSX', ext: 'jsx' },
  ts: { label: 'TypeScript', ext: 'ts' },
  typescript: { label: 'TypeScript', ext: 'ts' },
  tsx: { label: 'TSX', ext: 'tsx' },
  py: { label: 'Python', ext: 'py' },
  python: { label: 'Python', ext: 'py' },
  html: { label: 'HTML', ext: 'html' },
  htm: { label: 'HTML', ext: 'html' },
  xml: { label: 'XML', ext: 'xml' },
  svg: { label: 'SVG', ext: 'svg' },
  css: { label: 'CSS', ext: 'css' },
  scss: { label: 'SCSS', ext: 'scss' },
  sass: { label: 'Sass', ext: 'sass' },
  less: { label: 'Less', ext: 'less' },
  json: { label: 'JSON', ext: 'json' },
  jsonc: { label: 'JSONC', ext: 'jsonc' },
  yaml: { label: 'YAML', ext: 'yml' },
  yml: { label: 'YAML', ext: 'yml' },
  toml: { label: 'TOML', ext: 'toml' },
  ini: { label: 'INI', ext: 'ini' },
  env: { label: 'ENV', ext: 'env' },
  sql: { label: 'SQL', ext: 'sql' },
  graphql: { label: 'GraphQL', ext: 'graphql' },
  gql: { label: 'GraphQL', ext: 'graphql' },
  bash: { label: 'Terminal', ext: 'sh', kind: 'terminal' },
  sh: { label: 'Shell', ext: 'sh', kind: 'terminal' },
  shell: { label: 'Terminal', ext: 'sh', kind: 'terminal' },
  zsh: { label: 'Terminal', ext: 'sh', kind: 'terminal' },
  console: { label: 'Terminal', ext: 'sh', kind: 'terminal' },
  cmd: { label: 'Command', ext: 'bat', kind: 'terminal' },
  bat: { label: 'Batch', ext: 'bat', kind: 'terminal' },
  powershell: { label: 'PowerShell', ext: 'ps1', kind: 'terminal' },
  ps1: { label: 'PowerShell', ext: 'ps1', kind: 'terminal' },
  java: { label: 'Java', ext: 'java' },
  kt: { label: 'Kotlin', ext: 'kt' },
  kotlin: { label: 'Kotlin', ext: 'kt' },
  swift: { label: 'Swift', ext: 'swift' },
  dart: { label: 'Dart', ext: 'dart' },
  go: { label: 'Go', ext: 'go' },
  golang: { label: 'Go', ext: 'go' },
  rust: { label: 'Rust', ext: 'rs' },
  rs: { label: 'Rust', ext: 'rs' },
  c: { label: 'C', ext: 'c' },
  h: { label: 'C Header', ext: 'h' },
  cpp: { label: 'C++', ext: 'cpp' },
  'c++': { label: 'C++', ext: 'cpp' },
  cc: { label: 'C++', ext: 'cpp' },
  cs: { label: 'C#', ext: 'cs' },
  csharp: { label: 'C#', ext: 'cs' },
  php: { label: 'PHP', ext: 'php' },
  rb: { label: 'Ruby', ext: 'rb' },
  ruby: { label: 'Ruby', ext: 'rb' },
  r: { label: 'R', ext: 'r' },
  lua: { label: 'Lua', ext: 'lua' },
  perl: { label: 'Perl', ext: 'pl' },
  diff: { label: 'Diff', ext: 'diff' },
  patch: { label: 'Patch', ext: 'patch' },
  dockerfile: { label: 'Dockerfile', ext: 'Dockerfile' },
  docker: { label: 'Dockerfile', ext: 'Dockerfile' },
  nginx: { label: 'Nginx', ext: 'conf' },
  regex: { label: 'Regex', ext: 'txt' },
  csv: { label: 'CSV', ext: 'csv' },
  md: { label: 'Markdown', ext: 'md', kind: 'text' },
  markdown: { label: 'Markdown', ext: 'md', kind: 'text' },
  text: { label: 'Copyable Text', ext: 'txt', kind: 'text' },
  txt: { label: 'Copyable Text', ext: 'txt', kind: 'text' },
  plain: { label: 'Copyable Text', ext: 'txt', kind: 'text' },
  plaintext: { label: 'Copyable Text', ext: 'txt', kind: 'text' },
  copy: { label: 'Ready to Copy', ext: 'txt', kind: 'text' },
  template: { label: 'Template', ext: 'txt', kind: 'text' },
  draft: { label: 'Draft', ext: 'txt', kind: 'text' },
  letter: { label: 'Letter', ext: 'txt', kind: 'text' },
  bio: { label: 'Bio', ext: 'txt', kind: 'text' },
  caption: { label: 'Caption', ext: 'txt', kind: 'text' },
  post: { label: 'Post', ext: 'txt', kind: 'text' },
  quote: { label: 'Quote', ext: 'txt', kind: 'text' },
  poem: { label: 'Poem', ext: 'txt', kind: 'text' },
  lyrics: { label: 'Lyrics', ext: 'txt', kind: 'text' },
  sinhala: { label: 'Sinhala Text', ext: 'txt', kind: 'text' },
  singlish: { label: 'Singlish Text', ext: 'txt', kind: 'text' },
  translation: { label: 'Translation', ext: 'txt', kind: 'text' },
  formula: { label: 'Formula', ext: 'txt', kind: 'text' },
  email: { label: 'Email Draft', ext: 'txt', kind: 'email' },
  mail: { label: 'Email Draft', ext: 'txt', kind: 'email' },
  message: { label: 'Message', ext: 'txt', kind: 'message' },
  msg: { label: 'Message', ext: 'txt', kind: 'message' },
  whatsapp: { label: 'WhatsApp Message', ext: 'txt', kind: 'message' },
  sms: { label: 'SMS', ext: 'txt', kind: 'message' },
  reply: { label: 'Reply', ext: 'txt', kind: 'message' },
  prompt: { label: 'Prompt', ext: 'txt', kind: 'prompt' },
  ai_prompt: { label: 'Prompt', ext: 'txt', kind: 'prompt' },
};

const CODE_HINT_MAP = new Set([
  'js', 'javascript', 'mjs', 'cjs', 'jsx', 'ts', 'typescript', 'tsx',
  'py', 'python', 'html', 'htm', 'xml', 'svg', 'css', 'scss', 'sass', 'less',
  'json', 'jsonc', 'yaml', 'yml', 'toml', 'ini', 'env', 'sql', 'graphql', 'gql',
  'bash', 'sh', 'shell', 'zsh', 'console', 'cmd', 'bat', 'powershell', 'ps1',
  'java', 'kt', 'kotlin', 'swift', 'dart', 'go', 'golang', 'rust', 'rs',
  'c', 'h', 'cpp', 'c++', 'cc', 'cs', 'csharp', 'php', 'rb', 'ruby', 'r',
  'lua', 'perl', 'diff', 'patch', 'dockerfile', 'docker', 'nginx', 'regex', 'csv',
]);

const JSON_BRACE_RE = /^\s*[{[][\s\S]*"[^"]+"\s*:/;
const HTML_DETECT_RE = /^<!doctype\s+html|^<html\b|^<div\b|^<section\b|^<svg\b/im;
const SQL_DETECT_RE =
  /^\s*(SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+TABLE|ALTER\s+TABLE)\b/im;
const BASH_DETECT_RE =
  /^(\$\s+|npm\s+|npx\s+|pnpm\s+|yarn\s+|pip\s+|git\s+|curl\s+|cd\s+|mkdir\s+|sudo\s+|wrangler\s+)/m;
const PY_DETECT_RE =
  /^(def\s+\w+\(|from\s+[\w.]+\s+import\s+|import\s+\w+\s*$|\s*print\()/m;
const JS_DETECT_RE = /^(const|let|var|export|import|function|async\s+function|class)\s+/m;
const CSS_DETECT_RE = /^[.#]?[a-zA-Z][\w-]*\s*\{[^}]*:[^}]+;/m;

function detectLanguage(code: string): string {
  const sample = code.slice(0, 1200).trim();
  if (!sample) return 'text';
  if (
    ((sample.startsWith('{') && code.trimEnd().endsWith('}')) ||
      (sample.startsWith('[') && code.trimEnd().endsWith(']'))) &&
    JSON_BRACE_RE.test(sample)
  ) {
    return 'json';
  }
  if (HTML_DETECT_RE.test(sample)) return 'html';
  if (SQL_DETECT_RE.test(sample)) return 'sql';
  if (BASH_DETECT_RE.test(sample)) return 'bash';
  if (PY_DETECT_RE.test(sample)) return 'python';
  if (JS_DETECT_RE.test(sample) || sample.includes('=> {')) return 'javascript';
  if (CSS_DETECT_RE.test(sample)) return 'css';
  return 'text';
}

export function parseFenceMeta(rawInfo: string, code: string): FenceMeta {
  const trimmed = rawInfo.trim();
  let langToken = '';
  let filename: string | null = null;

  if (trimmed) {
    const titleMatch = trimmed.match(/(?:title|file|filename)=["']?([^"'\s]+)["']?/i);
    if (titleMatch) {
      filename = titleMatch[1];
    }
    const tokens = trimmed.split(/\s+/);
    langToken = (tokens[0] || '').toLowerCase().replace(/[^a-z0-9_+#.-]/g, '');
    if (!filename && tokens.length >= 2 && !/=/.test(tokens[1])) {
      filename = tokens[1];
    }
  }

  // Handle fences where author wrote a filename directly as the info string (e.g. ```index.html)
  if (!filename && langToken.includes('.') && !CODE_HINT_MAP.has(langToken)) {
    const extMatch = langToken.match(/\.([a-z0-9]+)$/i);
    if (extMatch) {
      filename = trimmed.split(/\s+/)[0];
      langToken = extMatch[1].toLowerCase();
    }
  }

  const effectiveLang = langToken || detectLanguage(code);
  const info = LANG_INFO[effectiveLang];

  if (info) {
    return {
      lang: effectiveLang,
      label: info.label,
      filename,
      ext: info.ext,
      kind: info.kind || 'code',
    };
  }

  return {
    lang: effectiveLang || 'text',
    label: effectiveLang ? effectiveLang.toUpperCase() : 'Copyable Text',
    filename,
    ext: effectiveLang && CODE_HINT_MAP.has(effectiveLang) ? effectiveLang : 'txt',
    kind: CODE_HINT_MAP.has(effectiveLang) ? 'code' : 'text',
  };
}

// ---------- Safe Zero-Dependency Syntax Highlighter ----------

const HASH_COMMENT_LANGS = new Set([
  'py', 'python', 'bash', 'sh', 'shell', 'zsh', 'console', 'yaml', 'yml', 'toml', 'ini', 'env',
  'rb', 'ruby', 'r', 'perl', 'dockerfile', 'docker', 'nginx', 'powershell', 'ps1',
]);
const HTML_LANGS = new Set(['html', 'htm', 'xml', 'svg']);
const SQL_LANGS = new Set(['sql']);
const JSON_LANGS = new Set(['json', 'jsonc']);
const DIFF_LANGS = new Set(['diff', 'patch']);

const KEYWORDS = new Set([
  // JS/TS/Java/C/Go/Rust/PHP/Swift/Kotlin/Dart
  'abstract', 'as', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
  'debugger', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends', 'finally', 'fn',
  'for', 'from', 'func', 'function', 'get', 'if', 'impl', 'implements', 'import', 'in', 'instanceof',
  'interface', 'let', 'match', 'mod', 'mut', 'namespace', 'new', 'of', 'package', 'private',
  'protected', 'pub', 'public', 'readonly', 'return', 'set', 'static', 'struct', 'super', 'switch',
  'this', 'throw', 'throws', 'trait', 'try', 'type', 'typeof', 'use', 'using', 'var', 'void',
  'while', 'with', 'yield', 'override', 'final', 'val', 'where', 'echo', 'require', 'include',
  // Python
  'and', 'def', 'elif', 'except', 'global', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass',
  'raise', 'None', 'True', 'False',
  // Shell
  'fi', 'then', 'done', 'esac', 'sudo', 'export', 'source', 'exit',
]);

const LITERALS = new Set(['true', 'false', 'null', 'undefined', 'NaN', 'Infinity', 'nil', 'self']);

const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE',
  'TABLE', 'ALTER', 'DROP', 'INDEX', 'JOIN', 'INNER', 'LEFT', 'RIGHT', 'OUTER', 'FULL', 'ON',
  'AS', 'AND', 'OR', 'NOT', 'NULL', 'IS', 'IN', 'LIKE', 'BETWEEN', 'ORDER', 'BY', 'GROUP',
  'HAVING', 'LIMIT', 'OFFSET', 'DISTINCT', 'UNION', 'ALL', 'CASE', 'WHEN', 'THEN', 'ELSE',
  'END', 'PRIMARY', 'KEY', 'FOREIGN', 'REFERENCES', 'DEFAULT', 'UNIQUE', 'ASC', 'DESC',
  'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'EXISTS', 'IF', 'CONSTRAINT', 'RETURNING', 'WITH',
]);

const CLASS_COMMENT = 'text-[#6e7781] dark:text-[#8b949e] italic';
const CLASS_STRING = 'text-[#116329] dark:text-[#8fd16f]';
const CLASS_KEYWORD = 'text-[#cf222e] dark:text-[#ff8383] font-medium';
const CLASS_NUMBER = 'text-[#0550ae] dark:text-[#79c0ff]';
const CLASS_FUNC = 'text-[#6639ba] dark:text-[#d2a8ff]';
const CLASS_TAG = 'text-[#0550ae] dark:text-[#6cb6ff]';
const CLASS_ATTR = 'text-[#953800] dark:text-[#e5c07b]';
const CLASS_KEY = 'text-[#0550ae] dark:text-[#6cb6ff]';
const CLASS_TYPE = 'text-[#953800] dark:text-[#f0c674]';
const CLASS_VAR = 'text-[#953800] dark:text-[#f0c674]';
const CLASS_CSS_PROP = 'text-[#0550ae] dark:text-[#6cb6ff]';

// Pre-compiled global tokenizers (reset lastIndex = 0 before each line)
const HTML_TOKEN_RE =
  /(<!--[\s\S]*?-->|<\/?[a-zA-Z][\w:-]*|\/?>|\s+[a-zA-Z_:][\w:.-]*(?==)|\s*=\s*|"(?:\\.|[^"])*"|'(?:\\.|[^'])*')/g;
const JSON_TOKEN_RE =
  /("(?:\\.|[^"])*"\s*:|"(?:\\.|[^"])*"|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
const CSS_TOKEN_RE =
  /(\/\*[\s\S]*?\*\/|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|#[0-9a-fA-F]{3,8}\b|--?[\w-]+(?=\s*:)|@[a-z-]+|-?\d+(?:\.\d+)?(?:px|rem|em|vh|vw|%|s|ms|deg)?\b)/g;
const SQL_TOKEN_RE =
  /(--.*$|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|`(?:\\.|[^`])*`|\$\{[^}]*\}|\$[a-zA-Z_][\w]*|\b0x[0-9a-fA-F]+\b|\b\d+(?:\.\d+)?\b|\b[a-zA-Z_][\w]*\b(?=\s*\()|\b[a-zA-Z_][\w]*\b|--[a-zA-Z][\w-]*)/g;
const HASH_CODE_TOKEN_RE =
  /(#.*$|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|`(?:\\.|[^`])*`|\$\{[^}]*\}|\$[a-zA-Z_][\w]*|\b0x[0-9a-fA-F]+\b|\b\d+(?:\.\d+)?\b|\b[a-zA-Z_][\w]*\b(?=\s*\()|\b[a-zA-Z_][\w]*\b|--[a-zA-Z][\w-]*)/g;
const SLASH_CODE_TOKEN_RE =
  /(\/\/.*$|\/\*[\s\S]*?\*\/|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|`(?:\\.|[^`])*`|\$\{[^}]*\}|\$[a-zA-Z_][\w]*|\b0x[0-9a-fA-F]+\b|\b\d+(?:\.\d+)?\b|\b[a-zA-Z_][\w]*\b(?=\s*\()|\b[a-zA-Z_][\w]*\b|--[a-zA-Z][\w-]*)/g;

const CAPITALIZED_TYPE_RE = /^[A-Z][a-zA-Z0-9]+$/;
const FUNC_IDENT_START_RE = /^[a-zA-Z_]/;

function highlightHtmlLine(line: string, keyPrefix: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  HTML_TOKEN_RE.lastIndex = 0;
  let last = 0;
  let m: RegExpExecArray | null;
  let idx = 0;
  while ((m = HTML_TOKEN_RE.exec(line)) !== null) {
    if (m.index > last) tokens.push(line.slice(last, m.index));
    const t = m[0];
    const k = `${keyPrefix}-${idx++}`;
    if (t.startsWith('<!--')) {
      tokens.push(<span key={k} className={CLASS_COMMENT}>{t}</span>);
    } else if (t.startsWith('<')) {
      tokens.push(<span key={k} className={CLASS_TAG}>{t}</span>);
    } else if (t === '>' || t === '/>') {
      tokens.push(<span key={k} className="opacity-70">{t}</span>);
    } else if (t.startsWith('"') || t.startsWith("'")) {
      tokens.push(<span key={k} className={CLASS_STRING}>{t}</span>);
    } else if (t.trim() === '=') {
      tokens.push(<span key={k} className="opacity-70">{t}</span>);
    } else {
      tokens.push(<span key={k} className={CLASS_ATTR}>{t}</span>);
    }
    last = HTML_TOKEN_RE.lastIndex;
  }
  if (last < line.length) tokens.push(line.slice(last));
  return tokens;
}

function highlightJsonLine(line: string, keyPrefix: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  JSON_TOKEN_RE.lastIndex = 0;
  let last = 0;
  let m: RegExpExecArray | null;
  let idx = 0;
  while ((m = JSON_TOKEN_RE.exec(line)) !== null) {
    if (m.index > last) tokens.push(line.slice(last, m.index));
    const t = m[0];
    const k = `${keyPrefix}-${idx++}`;
    if (t.startsWith('"') && t.endsWith(':')) {
      const colonIdx = t.lastIndexOf(':');
      tokens.push(
        <React.Fragment key={k}>
          <span className={CLASS_KEY}>{t.slice(0, colonIdx)}</span>
          <span>:</span>
        </React.Fragment>
      );
    } else if (t.startsWith('"')) {
      tokens.push(<span key={k} className={CLASS_STRING}>{t}</span>);
    } else if (t === 'true' || t === 'false' || t === 'null') {
      tokens.push(<span key={k} className={CLASS_KEYWORD}>{t}</span>);
    } else {
      tokens.push(<span key={k} className={CLASS_NUMBER}>{t}</span>);
    }
    last = JSON_TOKEN_RE.lastIndex;
  }
  if (last < line.length) tokens.push(line.slice(last));
  return tokens;
}

function highlightCssLine(line: string, keyPrefix: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  CSS_TOKEN_RE.lastIndex = 0;
  let last = 0;
  let m: RegExpExecArray | null;
  let idx = 0;
  while ((m = CSS_TOKEN_RE.exec(line)) !== null) {
    if (m.index > last) tokens.push(line.slice(last, m.index));
    const t = m[0];
    const k = `${keyPrefix}-${idx++}`;
    if (t.startsWith('/*')) {
      tokens.push(<span key={k} className={CLASS_COMMENT}>{t}</span>);
    } else if (t.startsWith('"') || t.startsWith("'")) {
      tokens.push(<span key={k} className={CLASS_STRING}>{t}</span>);
    } else if (t.startsWith('@')) {
      tokens.push(<span key={k} className={CLASS_KEYWORD}>{t}</span>);
    } else if (t.startsWith('#')) {
      tokens.push(<span key={k} className={CLASS_NUMBER}>{t}</span>);
    } else if (t[0] === '-' || (t[0] >= '0' && t[0] <= '9')) {
      tokens.push(<span key={k} className={CLASS_NUMBER}>{t}</span>);
    } else {
      tokens.push(<span key={k} className={CLASS_CSS_PROP}>{t}</span>);
    }
    last = CSS_TOKEN_RE.lastIndex;
  }
  if (last < line.length) tokens.push(line.slice(last));
  return tokens;
}

export function highlightCodeLine(
  line: string,
  lang: string,
  lineIndex = 0
): React.ReactNode {
  if (!line) return ' ';
  if (line.length > 600) return line;
  const kp = `l${lineIndex}`;

  if (DIFF_LANGS.has(lang)) {
    if (line.startsWith('+') && !line.startsWith('+++')) {
      return (
        <span className="block -mx-3.5 px-3.5 bg-[#dafbe1]/60 dark:bg-[#2ea043]/20 text-[#116329] dark:text-[#7ee787]">
          {line}
        </span>
      );
    }
    if (line.startsWith('-') && !line.startsWith('---')) {
      return (
        <span className="block -mx-3.5 px-3.5 bg-[#ffebe9]/70 dark:bg-[#f85149]/18 text-[#cf222e] dark:text-[#ffa198]">
          {line}
        </span>
      );
    }
    if (line.startsWith('@@')) {
      return <span className={CLASS_FUNC}>{line}</span>;
    }
    return line;
  }

  if (HTML_LANGS.has(lang)) return highlightHtmlLine(line, kp);
  if (JSON_LANGS.has(lang)) return highlightJsonLine(line, kp);
  if (lang === 'css' || lang === 'scss' || lang === 'sass' || lang === 'less') {
    return highlightCssLine(line, kp);
  }

  const isHashComment = HASH_COMMENT_LANGS.has(lang);
  const isSql = SQL_LANGS.has(lang);
  const regex = isSql ? SQL_TOKEN_RE : isHashComment ? HASH_CODE_TOKEN_RE : SLASH_CODE_TOKEN_RE;
  regex.lastIndex = 0;

  const tokens: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let idx = 0;
  while ((m = regex.exec(line)) !== null) {
    if (m.index > last) tokens.push(line.slice(last, m.index));
    const t = m[0];
    const k = `${kp}-${idx++}`;

    if (
      (!isSql && !isHashComment && (t.startsWith('//') || t.startsWith('/*'))) ||
      (isHashComment && t.startsWith('#')) ||
      (isSql && t.startsWith('--'))
    ) {
      tokens.push(<span key={k} className={CLASS_COMMENT}>{t}</span>);
    } else if (t.startsWith('"') || t.startsWith("'") || t.startsWith('`')) {
      tokens.push(<span key={k} className={CLASS_STRING}>{t}</span>);
    } else if (t.startsWith('$')) {
      tokens.push(<span key={k} className={CLASS_VAR}>{t}</span>);
    } else if (t.startsWith('--') && !isSql) {
      tokens.push(<span key={k} className={CLASS_ATTR}>{t}</span>);
    } else if (t[0] >= '0' && t[0] <= '9') {
      tokens.push(<span key={k} className={CLASS_NUMBER}>{t}</span>);
    } else if (isSql && SQL_KEYWORDS.has(t.toUpperCase())) {
      tokens.push(<span key={k} className={CLASS_KEYWORD}>{t}</span>);
    } else if (!isSql && KEYWORDS.has(t)) {
      tokens.push(<span key={k} className={CLASS_KEYWORD}>{t}</span>);
    } else if (LITERALS.has(t)) {
      tokens.push(<span key={k} className={CLASS_NUMBER}>{t}</span>);
    } else if (
      line.slice(m.index + t.length).trimStart().startsWith('(') &&
      FUNC_IDENT_START_RE.test(t)
    ) {
      tokens.push(<span key={k} className={CLASS_FUNC}>{t}</span>);
    } else if (CAPITALIZED_TYPE_RE.test(t) && !isSql) {
      tokens.push(<span key={k} className={CLASS_TYPE}>{t}</span>);
    } else {
      tokens.push(t);
    }
    last = regex.lastIndex;
  }
  if (last < line.length) tokens.push(line.slice(last));
  return tokens;
}
