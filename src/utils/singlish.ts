const VOWELS: [string, string][] = [
  ['aae', '\u0D88'], ['Ae', '\u0D88'], ['AE', '\u0D88'],
  ['aa', '\u0D86'], ['A', '\u0D86'], ['ae', '\u0D87'],
  ['ii', '\u0D8A'], ['I', '\u0D8A'], ['uu', '\u0D8C'], ['U', '\u0D8C'],
  ['ee', '\u0D92'], ['E', '\u0D92'], ['ai', '\u0D93'],
  ['oo', '\u0D95'], ['O', '\u0D95'], ['au', '\u0D96'], ['ou', '\u0D96'],
  ['a', '\u0D85'], ['i', '\u0D89'], ['u', '\u0D8B'],
  ['e', '\u0D91'], ['o', '\u0D94'], ['R', '\u0D8D'],
];

const VOWEL_SIGNS: [string, string][] = [
  ['aae', '\u0DD1'], ['Ae', '\u0DD1'], ['AE', '\u0DD1'],
  ['aa', '\u0DCF'], ['A', '\u0DCF'], ['ae', '\u0DD0'],
  ['ii', '\u0DD3'], ['I', '\u0DD3'], ['uu', '\u0DD6'], ['U', '\u0DD6'],
  ['ee', '\u0DDA'], ['E', '\u0DDA'], ['ai', '\u0DDB'],
  ['oo', '\u0DDD'], ['O', '\u0DDD'], ['au', '\u0DDE'], ['ou', '\u0DDE'],
  ['a', ''], ['i', '\u0DD2'], ['u', '\u0DD4'],
  ['e', '\u0DD9'], ['o', '\u0DDC'], ['R', '\u0DD8'],
];

const CONSONANTS: [string, string][] = [
  ['nndh', '\u0DB3'], ['nnd', '\u0DB3'], ['nnD', '\u0DAC'], ['nng', '\u0D9F'],
  ['nnj', '\u0DA6'], ['mmb', '\u0DB9'], ['mB', '\u0DB9'],
  ['ksh', '\u0D9A\u0DCA\u200D\u0DC2'],
  ['chh', '\u0DA1'], ['ch', '\u0DA0'],
  ['kh', '\u0D9B'], ['gh', '\u0D9D'], ['jh', '\u0DA3'],
  ['Th', '\u0DAE'], ['Dh', '\u0DB0'],
  ['th', '\u0DAD'], ['dh', '\u0DAF'],
  ['ph', '\u0DB5'], ['bh', '\u0DB7'],
  ['sh', '\u0DC1'], ['Sh', '\u0DC2'],
  ['gn', '\u0DA5'], ['ny', '\u0DA4'], ['kn', '\u0DA4'],
  ['k', '\u0D9A'], ['K', '\u0D9B'], ['g', '\u0D9C'], ['G', '\u0D9D'], ['X', '\u0D9E'],
  ['c', '\u0DA0'], ['C', '\u0DA1'], ['j', '\u0DA2'], ['J', '\u0DA3'],
  ['T', '\u0DA8'], ['D', '\u0DAA'], ['t', '\u0DA7'], ['d', '\u0DA9'],
  ['N', '\u0DAB'], ['n', '\u0DB1'], ['p', '\u0DB4'], ['P', '\u0DB5'],
  ['b', '\u0DB6'], ['B', '\u0DB7'], ['m', '\u0DB8'], ['y', '\u0DBA'],
  ['r', '\u0DBB'], ['l', '\u0DBD'], ['L', '\u0DC5'],
  ['v', '\u0DC0'], ['w', '\u0DC0'], ['S', '\u0DC2'], ['s', '\u0DC3'],
  ['h', '\u0DC4'], ['f', '\u0DC6'],
];

const QUICK_WORDS: Record<string, string> = {
  sri: 'ශ්‍රී',
  shri: 'ශ්‍රී',
  lanka: 'ලංකා',
  lankaa: 'ලංකා',
  sinhala: 'සිංහල',
  ayubowan: 'ආයුබෝවන්',
  sthuthiyi: 'ස්තුතියි',
  kohomada: 'කොහොමද',
  hondayi: 'හොඳයි',
  bohoma: 'බොහෝම',
  machan: 'මචං',
  machang: 'මචං',
  suba: 'සුබ',
  subha: 'සුබ',
};

const NO_RAKARANSAYA = new Set(['r', 'y', 'w', 'v', 'h', 'L', 'ksh']);
const NO_YANSAYA = new Set(['y', 'h', 'gn', 'ny', 'kn']);

function isVowelAt(s: string, i: number): boolean {
  for (let idx = 0; idx < VOWELS.length; idx++) {
    if (s.startsWith(VOWELS[idx][0], i)) return true;
  }
  return false;
}

function convertWord(word: string): string {
  const lower = word.toLowerCase();
  if (QUICK_WORDS[lower]) return QUICK_WORDS[lower];

  let out = '';
  let i = 0;
  const len = word.length;

  while (i < len) {
    if (word[i] === 'M' || (word[i] === '\\' && word[i + 1] === 'n')) {
      out += '\u0D82';
      i += word[i] === '\\' ? 2 : 1;
      continue;
    }
    if (word[i] === 'H') {
      out += '\u0D83';
      i++;
      continue;
    }
    if (
      word.startsWith('ng', i) &&
      !word.startsWith('nng', i) &&
      (i + 2 >= len || !isVowelAt(word, i + 2))
    ) {
      out += '\u0D82';
      i += 2;
      continue;
    }

    let cMatch: [string, string] | null = null;
    for (const pair of CONSONANTS) {
      if (word.startsWith(pair[0], i)) {
        cMatch = pair;
        break;
      }
    }
    if (cMatch) {
      const [ck, cv] = cMatch;
      i += ck.length;
      let cluster = cv;

      if (word[i] === 'r' && !NO_RAKARANSAYA.has(ck)) {
        cluster += '\u0DCA\u200D\u0DBB';
        i++;
      } else if (word[i] === 'y' && !NO_YANSAYA.has(ck)) {
        cluster += '\u0DCA\u200D\u0DBA';
        i++;
      }

      let vMatch: [string, string] | null = null;
      for (const pair of VOWEL_SIGNS) {
        if (word.startsWith(pair[0], i)) {
          vMatch = pair;
          break;
        }
      }
      if (vMatch) {
        out += cluster + vMatch[1];
        i += vMatch[0].length;
      } else {
        out += cluster + '\u0DCA';
      }
      continue;
    }

    let svMatch: [string, string] | null = null;
    for (const pair of VOWELS) {
      if (word.startsWith(pair[0], i)) {
        svMatch = pair;
        break;
      }
    }
    if (svMatch) {
      out += svMatch[1];
      i += svMatch[0].length;
      continue;
    }

    out += word[i++];
  }

  return out;
}

export function singlishToSinhala(text: string): string {
  if (!text) return '';
  return text.replace(/[A-Za-z\\]+/g, convertWord);
}

export const OFFLINE_EN_SI: Record<string, string> = {
  // Greetings & polite phrases
  hello: 'ආයුබෝවන්',
  hi: 'හායි',
  'hi there': 'ආයුබෝවන්',
  hey: 'හේයි',
  'good morning': 'සුබ උදෑසනක්',
  'good afternoon': 'සුබ දහවලක්',
  'good evening': 'සුබ සැන්දෑවක්',
  'good night': 'සුබ රාත්‍රියක්',
  goodbye: 'ගිහින් එන්නම්',
  bye: 'බායි',
  'see you': 'හමුවෙමු',
  'see you later': 'පසුව හමුවෙමු',
  'see you tomorrow': 'හෙට හමුවෙමු',
  'take care': 'ප්‍රවේසම් වන්න',
  'good luck': 'සුබ පැතුම්',
  'thank you': 'බොහෝම ස්තුතියි',
  'thank you very much': 'ඔබට බොහෝම ස්තුතියි',
  thanks: 'ස්තුතියි',
  'you are welcome': 'සාදරයෙන් පිළිගනිමු',
  "you're welcome": 'ඒකට කමක් නැහැ',
  'no problem': 'ප්‍රශ්නයක් නැහැ',
  'how are you': 'කොහොමද ඔයාට?',
  'i am fine': 'මම හොඳින් ඉන්නවා',
  "i'm fine": 'මම හොඳින් ඉන්නවා',
  'what is your name': 'ඔයාගේ නම මොකක්ද?',
  sorry: 'සමාවෙන්න',
  'excuse me': 'සමාවෙන්න',
  please: 'කරුණාකර',
  yes: 'ඔව්',
  no: 'නැහැ',
  ok: 'හරි',
  okay: 'හරි',
  welcome: 'සාදරයෙන් පිළිගනිමු',
  'good morning friend, welcome to sri lanka': 'සුභ උදෑසනක් මිත්‍රයා, ශ්‍රී ලංකාවට ඔබව සාදරයෙන් පිළිගන්නවා',
  'good morning friend, we warmly welcome you to sri lanka': 'සුභ උදෑසනක් මිත්‍රයා, ශ්‍රී ලංකාවට ඔබව සාදරයෙන් පිළිගන්නවා',
  'happy birthday': 'සුබ උපන්දිනයක්',
  'happy new year': 'සුබ අලුත් අවුරුද්දක්',
  congratulations: 'සුබ පැතුම්!',
  'i love you': 'මම ඔයාට ආදරෙයි',
  'i miss you': 'මට ඔයාව මතක් වෙනවා',
  "don't worry": 'කරදර වෙන්න එපා',
  "i don't know": 'මම දන්නේ නැහැ',
  'call me': 'මට කතා කරන්න',
  'what happened': 'මොකද වුණේ?',
  'wait a minute': 'පොඩ්ඩක් ඉන්න',
  'help me': 'මට උදව් කරන්න',
  'good job': 'හොඳ වැඩක්!',
  'well done': 'නියමයි!',
  'very nice': 'ගොඩක් ලස්සනයි',
  'see you soon': 'ඉක්මනින්ම හමුවෙමු',
  'tomorrow morning': 'හෙට උදෑසන',
  'thank you for everything': 'සියල්ලටම ස්තුතියි',
  'have a safe journey': 'සුරක්ෂිත ගමනක් වේවා',
  'how much is this': 'මේකේ මිල කීයද?',
  'please wait for me': 'කරුණාකර මට ටිකක් ඉන්න',
  'what time is it': 'දැන් වේලාව කීයද?',
  'where are you': 'ඔයා කොහෙද ඉන්නේ?',
  'i am sorry': 'මට සමාවෙන්න',
  'nice to meet you': 'ඔබව හමුවීම සතුටක්',
  'god bless you': 'දෙවි පිහිටයි',
  'good morning everyone': 'හැමෝටම සුබ උදෑසනක්',
  'good afternoon everyone': 'හැමෝටම සුබ දහවලක්',
  'good evening everyone': 'හැමෝටම සුබ සැන්දෑවක්',
  // People & family
  'sri lanka': 'ශ්‍රී ලංකාව',
  friend: 'යාළුවා',
  mother: 'මව',
  mom: 'අම්මා',
  father: 'පියා',
  dad: 'තාත්තා',
  brother: 'සහෝදරයා',
  sister: 'සහෝදරිය',
  family: 'පවුල',
  boy: 'පිරිමි ළමයා',
  girl: 'ගැහැණු ළමයා',
  child: 'ළමයා',
  teacher: 'ගුරුවරයා',
  student: 'ශිෂ්‍යයා',
  doctor: 'වෛද්‍යවරයා',
  // Everyday nouns
  water: 'වතුර',
  food: 'කෑම',
  rice: 'බත්',
  tea: 'තේ',
  milk: 'කිරි',
  home: 'ගෙදර',
  house: 'නිවස',
  school: 'පාසල',
  work: 'වැඩ',
  office: 'කාර්යාලය',
  hospital: 'රෝහල',
  book: 'පොත',
  phone: 'දුරකථනය',
  car: 'මෝටර් රථය',
  bus: 'බස් රථය',
  money: 'මුදල්',
  time: 'වේලාව',
  today: 'අද',
  tomorrow: 'හෙට',
  yesterday: 'ඊයේ',
  morning: 'උදෑසන',
  night: 'රාත්‍රිය',
  sun: 'ඉර',
  moon: 'සඳ',
  rain: 'වැස්ස',
  flower: 'මල',
  tree: 'ගස',
  dog: 'බල්ලා',
  cat: 'පූසා',
  country: 'රට',
  language: 'භාෂාව',
  name: 'නම',
  music: 'සංගීතය',
  // Feelings & adjectives
  love: 'ආදරය',
  peace: 'සාමය',
  happy: 'සතුටුයි',
  sad: 'දුකයි',
  angry: 'කෝපයෙන්',
  tired: 'මහන්සියි',
  excited: 'සතුටින් පිරිලා',
  good: 'හොඳයි',
  bad: 'නරකයි',
  beautiful: 'ලස්සන',
  big: 'විශාල',
  small: 'කුඩා',
  hot: 'උණුසුම්',
  cold: 'සීතල',
  new: 'අලුත්',
  old: 'පරණ',
  fast: 'වේගවත්',
  slow: 'සෙමින්',
  easy: 'පහසුයි',
  hard: 'අමාරුයි',
  true: 'ඇත්ත',
  false: 'බොරු',
  // Common verbs
  go: 'යන්න',
  come: 'එන්න',
  eat: 'කන්න',
  drink: 'බොන්න',
  sleep: 'නිදාගන්න',
  run: 'දුවන්න',
  running: 'දුවනවා',
  walk: 'ඇවිදින්න',
  walking: 'ඇවිදිනවා',
  read: 'කියවන්න',
  write: 'ලියන්න',
  speak: 'කතා කරන්න',
  listen: 'අහන්න',
  learn: 'ඉගෙන ගන්න',
  help: 'උදව් කරන්න',
  wait: 'ඉන්න',
  stop: 'නවතින්න',
  start: 'පටන් ගන්න',
  open: 'විවෘත කරන්න',
  close: 'වහන්න',
};

const TRANSLATE_CACHE_KEY = 'akuru_en_si_cache_v1';
const TRANSLATE_CACHE_MAX = 150;
const REQUEST_TIMEOUT_MS = 7000;
const CHUNK_MAX_CHARS = 900;

// Restore missing ZWJ in Sinhala Rakaransaya (e.g. ප්ර -> ප්‍ර) and Yansaya (e.g. විද්යා -> විද්‍යා).
// Excludes ර (\u0DBB), ය (\u0DBA), හ (\u0DC4), and ළ (\u0DC5) before hal so words like කාර්යාලය stay untouched.
const RAKARANSAYA_RE = /([කඛගඝචඡජඣටඨඩඪතථදධනපඵබභමවශෂසෆ])\u0DCA\u0DBB/g;
const YANSAYA_RE = /([කඛගඝචඡජඣටඨඩඪණතථදධනපඵබභමලවශෂස])\u0DCA\u0DBA/g;

export function normalizeSinhalaZwj(text: string): string {
  if (!text) return '';
  return text
    .replace(RAKARANSAYA_RE, '$1\u0DCA\u200D\u0DBB')
    .replace(YANSAYA_RE, '$1\u0DCA\u200D\u0DBA');
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

let memoryCache: Map<string, string> | null = null;

function getCache(): Map<string, string> {
  if (memoryCache) return memoryCache;
  memoryCache = new Map<string, string>();
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(TRANSLATE_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as [string, string][];
        if (Array.isArray(parsed)) {
          for (const entry of parsed.slice(-TRANSLATE_CACHE_MAX)) {
            if (Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'string') {
              memoryCache.set(entry[0], entry[1]);
            }
          }
        }
      }
    }
  } catch {
    // Ignore storage read errors (private mode / quota)
  }
  return memoryCache;
}

function setCachedTranslation(key: string, value: string): void {
  const cache = getCache();
  if (cache.has(key)) cache.delete(key);
  cache.set(key, value);
  while (cache.size > TRANSLATE_CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(TRANSLATE_CACHE_KEY, JSON.stringify(Array.from(cache.entries())));
    }
  } catch {
    // Ignore storage write errors
  }
}

function hasSinhalaScript(text: string): boolean {
  return /[\u0D80-\u0DFF]/.test(text);
}

function hasEnglishLetters(text: string): boolean {
  return /[A-Za-z]/.test(text);
}

function isGarbageMyMemoryText(candidate: string, source: string): boolean {
  const clean = candidate.trim();
  const srcClean = source.trim();
  if (!clean) return true;
  if (/^MYMEMORY WARNING/i.test(clean)) return true;
  // Reject leaked UI/dictionary tags seen in crowdsourced MyMemory entries
  if (/(dictionary variant|process status|all of the letters of the alphabet|check-size)/i.test(clean)) {
    return true;
  }
  // Reject movie-subtitle artifacts (OpenSubtitles Public_Corpora)
  if (/^[-–—,),]\s*/.test(clean)) return true;
  if (/\u00A0/.test(clean)) return true;
  if (clean.length > Math.max(24, srcClean.length * 3.5)) return true;
  if (/\.\.\.\s*$/.test(clean) && !/\.\.\.\s*$/.test(srcClean)) return true;
  // Reject profane crowdsourced junk
  if (/\b(fuck|shit)\b/i.test(clean)) return true;
  // Reject unchanged English echo
  if (clean.toLowerCase() === srcClean.toLowerCase() && hasEnglishLetters(srcClean)) {
    return true;
  }
  // Reject Latin-heavy output (e.g. Singlish like "mata dukai") when translating English -> Sinhala
  const latinCount = (clean.match(/[A-Za-z]/g) || []).length;
  const sinhalaCount = (clean.match(/[\u0D80-\u0DFF]/g) || []).length;
  if (hasEnglishLetters(srcClean) && !hasSinhalaScript(srcClean)) {
    if (sinhalaCount === 0) return true;
    if (latinCount > sinhalaCount * 0.5) return true;
  }
  return false;
}

function combineSignal(external?: AbortSignal): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const onExternalAbort = () => controller.abort();
  if (external) {
    if (external.aborted) {
      controller.abort();
    } else {
      external.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      globalThis.clearTimeout(timer);
      if (external) external.removeEventListener('abort', onExternalAbort);
    },
  };
}

let googleCooldownUntil = 0;

async function fetchGoogleChunk(
  text: string,
  client: 'at' | 'it',
  externalSignal?: AbortSignal
): Promise<string | null> {
  if (Date.now() < googleCooldownUntil) return null;
  const url =
    `https://translate.googleapis.com/translate_a/single?client=${client}` +
    `&sl=en&tl=si&dt=t&q=${encodeURIComponent(text)}`;
  const { signal, cleanup } = combineSignal(externalSignal);
  try {
    const res = await fetch(url, { signal });
    if (res.status === 429) {
      // Back off briefly so consecutive lookups fall straight through to MyMemory
      googleCooldownUntil = Date.now() + 60_000;
      return null;
    }
    if (!res.ok) return null;
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
    const joined = data[0]
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
      .join('');
    const normalized = normalizeSinhalaZwj(joined);
    return normalized.trim() ? normalized : null;
  } catch (err) {
    if (externalSignal?.aborted) throw err;
    return null;
  } finally {
    cleanup();
  }
}

interface MyMemoryMatch {
  translation?: string;
  'created-by'?: string;
  match?: number | string;
}

async function fetchMyMemoryChunk(
  text: string,
  externalSignal?: AbortSignal
): Promise<string | null> {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|si&mt=1`;
  const { signal, cleanup } = combineSignal(externalSignal);
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      responseStatus?: number;
      responseData?: { translatedText?: string; match?: number };
      matches?: MyMemoryMatch[];
    };
    if (data?.responseStatus && data.responseStatus !== 200) return null;

    const matches = Array.isArray(data?.matches) ? data.matches : [];

    // 1. Strongly prefer clean Machine Translation ("MT!")
    const mtMatch = matches.find(
      (m) =>
        m?.['created-by'] === 'MT!' &&
        typeof m.translation === 'string' &&
        !isGarbageMyMemoryText(decodeHtmlEntities(m.translation), text)
    );
    if (mtMatch?.translation) {
      return normalizeSinhalaZwj(decodeHtmlEntities(mtMatch.translation));
    }

    // 2. Prefer non-subtitle sources (avoid Public_Corpora OpenSubtitles junk)
    const cleanNonSubtitle = matches.find(
      (m) =>
        m?.['created-by'] !== 'Public_Corpora' &&
        typeof m.translation === 'string' &&
        !isGarbageMyMemoryText(decodeHtmlEntities(m.translation), text)
    );
    if (cleanNonSubtitle?.translation) {
      return normalizeSinhalaZwj(decodeHtmlEntities(cleanNonSubtitle.translation));
    }

    // 3. Check responseData only if it passes strict quality filtering
    const primary = data?.responseData?.translatedText;
    if (typeof primary === 'string') {
      const decoded = decodeHtmlEntities(primary);
      if (!isGarbageMyMemoryText(decoded, text)) {
        return normalizeSinhalaZwj(decoded);
      }
    }

    return null;
  } catch (err) {
    if (externalSignal?.aborted) throw err;
    return null;
  } finally {
    cleanup();
  }
}

function splitIntoChunks(text: string): string[] {
  if (text.length <= CHUNK_MAX_CHARS) return [text];
  const chunks: string[] = [];
  const lines = text.split('\n');
  let current = '';

  const pushCurrent = () => {
    if (current) {
      chunks.push(current);
      current = '';
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const withNewline = i < lines.length - 1 ? `${line}\n` : line;
    if (withNewline.length > CHUNK_MAX_CHARS) {
      pushCurrent();
      const sentences = withNewline.match(/[^.!?]+[.!?\n]*/g) || [withNewline];
      for (const s of sentences) {
        if ((current + s).length > CHUNK_MAX_CHARS) {
          pushCurrent();
          if (s.length > CHUNK_MAX_CHARS) {
            for (let pos = 0; pos < s.length; pos += CHUNK_MAX_CHARS) {
              chunks.push(s.slice(pos, pos + CHUNK_MAX_CHARS));
            }
          } else {
            current = s;
          }
        } else {
          current += s;
        }
      }
    } else if ((current + withNewline).length > CHUNK_MAX_CHARS) {
      pushCurrent();
      current = withNewline;
    } else {
      current += withNewline;
    }
  }
  pushCurrent();
  return chunks;
}

async function translateChunk(text: string, signal?: AbortSignal): Promise<string | null> {
  if (!text.trim()) return text;

  const fromGoogleAt = await fetchGoogleChunk(text, 'at', signal);
  if (fromGoogleAt) return fromGoogleAt;

  const fromGoogleIt = await fetchGoogleChunk(text, 'it', signal);
  if (fromGoogleIt) return fromGoogleIt;

  return fetchMyMemoryChunk(text, signal);
}

export interface TranslateResult {
  status: 'translated' | 'online' | 'retry' | 'offline' | 'aborted';
  text?: string;
}

export async function translateEnglishText(
  raw: string,
  signal?: AbortSignal
): Promise<TranslateResult> {
  const trimmed = raw.trim();
  if (!trimmed) return { status: 'retry' };

  // Instant exact offline starter dictionary match (preserves trailing ? or !)
  const punctMatch = trimmed.match(/([!?]+)$/);
  const trailingPunct = punctMatch ? punctMatch[1] : '';
  const key = trimmed.toLowerCase().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
  if (OFFLINE_EN_SI[key]) {
    const base = OFFLINE_EN_SI[key];
    const text =
      trailingPunct && !/[!?]$/.test(base) ? `${base}${trailingPunct}` : base;
    return { status: 'translated', text };
  }

  // Instant local cache hit
  const cacheHit = getCache().get(trimmed);
  if (cacheHit) {
    return { status: 'online', text: cacheHit };
  }

  try {
    const chunks = splitIntoChunks(trimmed);
    const parts: string[] = [];
    for (const chunk of chunks) {
      if (signal?.aborted) return { status: 'aborted' };
      const out = await translateChunk(chunk, signal);
      if (out === null) {
        return {
          status:
            typeof navigator !== 'undefined' && navigator.onLine === false
              ? 'offline'
              : 'retry',
        };
      }
      parts.push(out);
    }

    const combined = normalizeSinhalaZwj(parts.join(''));
    if (!combined.trim()) return { status: 'retry' };

    setCachedTranslation(trimmed, combined);
    return { status: 'online', text: combined };
  } catch {
    if (signal?.aborted) return { status: 'aborted' };
    return { status: 'offline' };
  }
}

