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
  hello: 'ආයුබෝවන්',
  hi: 'හෙලෝ',
  'good morning': 'සුබ උදෑසනක්',
  'good afternoon': 'සුබ දහවලක්',
  'good evening': 'සුබ සැන්දෑවක්',
  'good night': 'සුබ රාත්‍රියක්',
  'thank you': 'බොහෝම ස්තුතියි',
  thanks: 'ස්තුතියි',
  'how are you': 'කොහොමද ඔයාට?',
  'i am fine': 'මම හොඳින් ඉන්නවා',
  sorry: 'සමාවෙන්න',
  please: 'කරුණාකර',
  yes: 'ඔව්',
  no: 'නැහැ',
  welcome: 'සාදරයෙන් පිළිගනිමු',
  'happy birthday': 'සුබ උපන්දිනයක්',
  congratulations: 'සුබ පැතුම්!',
  'i love you': 'මම ඔයාට ආදරෙයි',
  'sri lanka': 'ශ්‍රී ලංකාව',
  friend: 'යාළුවා',
  water: 'වතුර',
  food: 'කෑම',
  home: 'ගෙදර',
  love: 'ආදරය',
  peace: 'සාමය',
};

export interface TranslateResult {
  status: 'translated' | 'online' | 'retry' | 'offline';
  text?: string;
}

export async function translateEnglishText(raw: string): Promise<TranslateResult> {
  const trimmed = raw.trim();
  if (!trimmed) return { status: 'retry' };

  const key = trimmed.toLowerCase().replace(/[.!?]+$/, '');
  if (OFFLINE_EN_SI[key]) {
    return { status: 'translated', text: OFFLINE_EN_SI[key] };
  }

  try {
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(trimmed)}&langpair=en|si`
    );
    if (!res.ok) throw new Error('network error');
    const data = (await res.json()) as {
      responseData?: { translatedText?: string };
    };
    const out = data?.responseData?.translatedText;
    if (out) {
      return { status: 'online', text: out };
    }
    return { status: 'retry' };
  } catch {
    return { status: 'offline' };
  }
}
