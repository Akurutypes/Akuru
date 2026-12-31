import { singlishToSinhala } from './singlish';

export interface SinglishSuggestion {
  key: string; // Singlish text to insert into input box
  sinhala: string; // Sinhala Unicode preview shown on chip
  kind: 'word' | 'variant';
}

// Curated everyday Sri Lankan Singlish dictionary: [singlishKey, sinhalaPreview]
const SINGLISH_DICT: [string, string][] = [
  ['ayubowan', 'ආයුබෝවන්'],
  ['sthuthiyi', 'ස්තුතියි'],
  ['bohoma', 'බොහෝම'],
  ['kohomadha', 'කොහොමද'],
  ['hondayi', 'හොඳයි'],
  ['subha', 'සුබ'],
  ['udhaesanak', 'උදෑසනක්'],
  ['raathriyak', 'රාත්‍රියක්'],
  ['upandhinayak', 'උපන්දිනයක්'],
  ['paethum', 'පැතුම්'],
  ['samaawenna', 'සමාවෙන්න'],
  ['karunaakara', 'කරුණාකර'],
  ['saadharayen', 'සාදරයෙන්'],
  ['piliganimu', 'පිළිගනිමු'],
  ['shrii', 'ශ්‍රී'],
  ['lankaa', 'ලංකා'],
  ['lankaawa', 'ලංකාව'],
  ['sinhala', 'සිංහල'],
  ['machan', 'මචං'],
  ['yaaluwaa', 'යාළුවා'],
  ['aadharaya', 'ආදරය'],
  ['aadhareyi', 'ආදරෙයි'],
  ['aadharaNiiya', 'ආදරණීය'],
  ['mama', 'මම'],
  ['oyaa', 'ඔයා'],
  ['api', 'අපි'],
  ['owu', 'ඔව්'],
  ['naehae', 'නැහැ'],
  ['inne', 'ඉන්නේ'],
  ['innawaa', 'ඉන්නවා'],
  ['yanna', 'යන්න'],
  ['enna', 'එන්න'],
  ['kanna', 'කන්න'],
  ['bonna', 'බොන්න'],
  ['balanna', 'බලන්න'],
  ['ahanna', 'අහන්න'],
  ['kiyanna', 'කියන්න'],
  ['liyanawaa', 'ලියනවා'],
  ['karanawaa', 'කරනවා'],
  ['wada', 'වැඩ'],
  ['waeda', 'වැඩ'],
  ['gedhara', 'ගෙදර'],
  ['ammaa', 'අම්මා'],
  ['thaaththaa', 'තාත්තා'],
  ['akkaa', 'අක්කා'],
  ['ayiyaa', 'අයියා'],
  ['nangi', 'නංගි'],
  ['malli', 'මල්ලි'],
  ['paasala', 'පාසල'],
  ['vishwavidhyaalaya', 'විශ්වවිද්‍යාලය'],
  ['vidhyaawa', 'විද්‍යාව'],
  ['thaakShaNaya', 'තාක්‍ෂණය'],
  ['kshEthraya', 'ක්‍ෂේත්‍රය'],
  ['adhyaapanaya', 'අධ්‍යාපනය'],
  ['mahaachaarya', 'මහාචාර්ය'],
  ['shishyayaa', 'ශිෂ්‍යයා'],
  ['potha', 'පොත'],
  ['wathura', 'වතුර'],
  ['kaeema', 'කෑම'],
  ['bath', 'බත්'],
  ['gamana', 'ගමන'],
  ['paara', 'පාර'],
  ['adha', 'අද'],
  ['heta', 'හෙට'],
  ['iiyee', 'ඊයේ'],
  ['dhaen', 'දැන්'],
  ['hari', 'හරි'],
  ['lassana', 'ලස්සන'],
  ['loku', 'ලොකු'],
  ['podda', 'පොඩ්ඩ'],
  ['podi', 'පොඩි'],
  ['eka', 'එක'],
  ['dheka', 'දෙක'],
  ['thuna', 'තුන'],
  ['hathara', 'හතර'],
  ['paha', 'පහ'],
  ['rata', 'රට'],
  ['ratayi', 'රටයි'],
  ['colombo', 'කොළඹ'],
  ['kandy', 'මහනුවර'],
  ['galle', 'ගාල්ල'],
  ['dheewaa', 'දේවා'],
  ['jayawEwaa', 'ජයවේවා'],
  ['theruwan', 'තෙරුවන්'],
  ['saraNayi', 'සරණයි'],
  ['nirmaaNaya', 'නිර්මාණය'],
  ['parisaraya', 'පරිසරය'],
  ['saukhya', 'සෞඛ්‍ය'],
  ['sampraDhaaya', 'සම්ප්‍රදාය'],
  ['budhdhiya', 'බුද්ධිය'],
  ['gnaanaya', 'ඥානය'],
  ['pragnaawa', 'ප්‍රඥාව'],
  ['shrEshta', 'ශ්‍රේෂ්ඨ'],
  ['shraavya', 'ශ්‍රව්‍ය'],
  ['drushya', 'දෘශ්‍ය'],
  ['aashirwaadhaya', 'ආශීර්වාදය'],
  ['saahithyaya', 'සාහිත්‍යය'],
  ['vyaapaaraya', 'ව්‍යාපාරය'],
  ['oshadha', 'ඖෂධ'],
  ['owshada', 'ඖෂධ'],
  ['dheshapaalanaya', 'දේශපාලනය'],
  ['raajya', 'රාජ්‍ය'],
  ['prEmaya', 'ප්‍රේමය'],
  ['wagakiima', 'වගකීම'],
  ['hamuwemu', 'හමුවෙමු'],
  ['nawawasarak', 'නවවසරක්'],
  ['kaalaya', 'කාලය'],
  ['paedhi', 'පැදි'],
  ['sathuta', 'සතුට'],
  ['saamaya', 'සාමය'],
  ['dhuka', 'දුක'],
  ['wishaala', 'විශාල'],
  ['aluth', 'අලුත්'],
  ['parana', 'පරණ'],
  ['suwa', 'සුව'],
  ['waesi', 'වැසි'],
  ['ira', 'ඉර'],
  ['handha', 'හඳ'],
  ['tharuka', 'තරුක'],
  ['mala', 'මල'],
  ['gaha', 'ගහ'],
  ['kiri', 'කිරි'],
  ['thE', 'තේ'],
  ['kaalE', 'කාලේ'],
];

const SINGLISH_DICT_INDEXED: [string, string, string][] = SINGLISH_DICT.map(([k, si]) => [
  k,
  si,
  k.toLowerCase(),
]);

const VARIANT_RULES: [RegExp, string][] = [
  [/d(?!h)/, 'dh'],
  [/dh/, 'd'],
  [/t(?!h)/, 'th'],
  [/th/, 't'],
  [/s(?!h)/, 'sh'],
  [/sh/, 'Sh'],
  [/n(?![ngdDj])/, 'N'],
  [/l/, 'L'],
  [/a$/, 'aa'],
  [/e$/, 'ee'],
  [/o$/, 'oo'],
  [/i$/, 'ii'],
  [/u$/, 'uu'],
  [/k/, 'kh'],
  [/p/, 'ph'],
  [/b/, 'bh'],
  [/g(?!n)/, 'gh'],
  [/c(?![h])/, 'ch'],
];

export interface ActiveWordInfo {
  word: string;
  start: number;
  end: number;
}

export function getActiveWordAtCursor(text: string, cursor: number): ActiveWordInfo | null {
  const safeCursor = Math.max(0, Math.min(cursor, text.length));
  let start = safeCursor;
  while (start > 0 && /[A-Za-z\\]/.test(text[start - 1])) {
    start--;
  }
  let end = safeCursor;
  while (end < text.length && /[A-Za-z\\]/.test(text[end])) {
    end++;
  }
  const word = text.slice(start, end);
  if (!word) return null;
  return { word, start, end };
}

export function getSinglishSuggestions(rawWord: string, limit = 6): SinglishSuggestion[] {
  const word = rawWord.trim();
  if (!word) return [];

  const lower = word.toLowerCase();
  const seenSinhala = new Set<string>();
  const results: SinglishSuggestion[] = [];

  const pushUnique = (key: string, sinhala: string, kind: 'word' | 'variant') => {
    if (!sinhala || seenSinhala.has(sinhala)) return;
    seenSinhala.add(sinhala);
    results.push({ key, sinhala, kind });
  };

  // Mark exact live output as already shown so chips offer genuinely helpful completions/alternatives
  const exactLive = singlishToSinhala(word);

  // 1. Dictionary exact / prefix matches (prioritize shorter/closer completions)
  const dictMatches: [string, string, number][] = [];
  for (let i = 0; i < SINGLISH_DICT_INDEXED.length; i++) {
    const [k, si, kl] = SINGLISH_DICT_INDEXED[i];
    if (kl === lower) {
      dictMatches.push([k, si, 0]);
    } else if (kl.startsWith(lower)) {
      dictMatches.push([k, si, 1 + (kl.length - lower.length) * 0.01]);
    } else if (lower.length >= 3 && kl.includes(lower)) {
      dictMatches.push([k, si, 2 + (kl.length - lower.length) * 0.01]);
    }
  }
  dictMatches.sort((a, b) => a[2] - b[2]);

  for (let i = 0; i < dictMatches.length; i++) {
    const [k, si] = dictMatches[i];
    if (si !== exactLive || k.toLowerCase() !== lower) {
      pushUnique(k, si, 'word');
    }
    if (results.length >= limit) return results;
  }

  // 2. Smart phonetic spelling variants (e.g. d->dh, t->th, s->sh, l->L, n->N, long vowels)
  for (const [pattern, replacement] of VARIANT_RULES) {
    const altKey = word.replace(pattern, replacement);
    if (altKey === word) continue;
    const altSinhala = singlishToSinhala(altKey);
    if (altSinhala !== exactLive) {
      pushUnique(altKey, altSinhala, 'variant');
    }
    if (results.length >= limit) return results;
  }

  return results;
}
