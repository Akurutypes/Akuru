import type { EmojiGroupMap, HalKombuGroup, SkinToneOption } from '../types';

export const HARD_DATA: Record<'letters' | 'words' | 'phrases', [string, string][]> = {
  letters: [
    // Most searched special letters & conjuncts
    ['ශ්‍රී', 'shrii'], ['ශ්‍ර', 'shra'], ['ක්‍ෂ', 'ksha'], ['ක්ෂ', 'ksha std'],
    ['ක්‍ෂේ', 'kshee'], ['ක්‍ෂා', 'kshaa'], ['ක්‍ෂි', 'kshi'],
    ['ඥ', 'gna'], ['ඥා', 'gnaa'], ['ඤ', 'nya'], ['ඤ්', 'ny'],
    // Unique curved u/uu & vowel forms
    ['ළු', 'Lu'], ['ළූ', 'Luu'], ['රු', 'ru'], ['රූ', 'ruu'], ['ලු', 'lu'], ['ලූ', 'luu'],
    // Sanyaka (half-nasal)
    ['ඟ', 'nnga'], ['ඳ', 'nnda'], ['ඬ', 'nnDa'], ['ඹ', 'mmba'], ['ඦ', 'nnja (rare)'],
    // Common Rakaransaya
    ['ක්‍ර', 'kra'], ['ග්‍ර', 'gra'], ['ත්‍ර', 'thra'], ['ද්‍ර', 'dra'],
    ['ප්‍ර', 'pra'], ['බ්‍ර', 'bra'], ['ස්‍ර', 'sra'], ['ට්‍ර', 'Tra'], ['ඩ්‍ර', 'Dra'], ['ෆ්‍ර', 'fra'],
    // Common Yansaya
    ['ක්‍ය', 'kya'], ['ඛ්‍ය', 'khya'], ['ග්‍ය', 'gya'], ['ජ්‍ය', 'jya'],
    ['ත්‍ය', 'thya'], ['ද්‍ය', 'dya'], ['ධ්‍ය', 'Dhya'], ['න්‍ය', 'nya conj'],
    ['භ්‍ය', 'bhya'], ['ම්‍ය', 'mya'], ['ව්‍ය', 'vya'], ['ශ්‍ය', 'shya'], ['ෂ්‍ය', 'Shya'],
    // Gæta-pilla (vocalic r)
    ['කෘ', 'kR'], ['ගෘ', 'gR'], ['තෘ', 'thR'], ['දෘ', 'dR'], ['නෘ', 'nR'],
    ['පෘ', 'pR'], ['බෘ', 'bR'], ['මෘ', 'mR'], ['වෘ', 'vR'], ['හෘ', 'hR'],
    // Common consonant pairs / bændum
    ['ද්ධ', 'ddha'], ['ත්ව', 'thva'], ['ද්ව', 'dva'], ['ශ්ව', 'shva'],
    ['ෂ්ඨ', 'ShTha'], ['ස්ථ', 'sth'], ['න්ධ', 'ndha'], ['ර්ය', 'rya'],
    // Mahaprana & Murdhaja
    ['ඛ', 'kh'], ['ඝ', 'gh'], ['ඡ', 'chh'], ['ඣ', 'jh'], ['ඨ', 'T'], ['ඪ', 'D'],
    ['ථ', 'Th'], ['ධ', 'Dh'], ['ඵ', 'ph'], ['භ', 'bh'],
    ['ණ', 'N'], ['ළ', 'L'], ['ශ', 'sh'], ['ෂ', 'Sh'], ['ෆ', 'f'],
    // Special vowels & marks
    ['ඍ', 'R'], ['ඎ', 'RR'], ['ඓ', 'ai'], ['ඖ', 'au'], ['ං', 'ng / M'], ['ඃ', 'H'], ['ඞ', 'X (old)'],
  ],
  words: [
    ['ශ්‍රී ලංකාව', 'Sri Lanka'], ['ප්‍රශ්නය', 'question / problem'], ['ක්‍ෂේත්‍රය', 'field'],
    ['අධ්‍යක්‍ෂ', 'director'], ['පරීක්‍ෂණය', 'test / exam'], ['සාක්‍ෂ්‍ය', 'evidence'],
    ['විශේෂඥ', 'specialist'], ['ශ්‍රේෂ්ඨ', 'great'], ['ජ්‍යෙෂ්ඨ', 'senior'],
    ['විශ්වවිද්‍යාලය', 'university'], ['සංස්කෘතිය', 'culture'], ['විද්‍යාව', 'science'],
    ['විද්‍යුත්', 'electronic'], ['වෛද්‍යවරයා', 'doctor'], ['ඥානය', 'knowledge'],
    ['ඥාතියා', 'relative'], ['ප්‍රඥාව', 'wisdom'], ['ශිෂ්‍යයා', 'student'],
    ['ශිෂ්‍යත්වය', 'scholarship'], ['මහාචාර්ය', 'professor'], ['කෘෂිකර්මය', 'agriculture'],
    ['පෘථිවිය', 'Earth'], ['මෘදුකාංග', 'software'], ['වෘත්තිය', 'profession'],
    ['හෘදය', 'heart'], ['කර්තෘ', 'author / editor'], ['සෞඛ්‍යය', 'health'],
    ['ඖෂධ', 'medicine'], ['ව්‍යාපාරය', 'business'], ['ව්‍යවස්ථාව', 'constitution'],
    ['ප්‍රාථමික', 'primary'], ['ප්‍රමාණය', 'amount / size'], ['ත්‍රිපිටකය', 'Tripitaka'],
    ['ත්‍රිකුණාමලය', 'Trincomalee'], ['අනුරාධපුරය', 'Anuradhapura'], ['කොළඹ', 'Colombo'],
    ['බ්‍රහ්ම', 'Brahma'], ['බ්‍රහස්පතින්දා', 'Thursday'], ['උද්‍යෝගය', 'enthusiasm'],
    ['ශ්‍රව්‍ය', 'audio'], ['දෘශ්‍ය', 'visual'], ['අධ්‍යාපනය', 'education'],
    ['මාධ්‍යය', 'media'], ['සාහිත්‍යය', 'literature'], ['පරිසරය', 'environment'],
    ['තාක්‍ෂණය', 'technology'], ['නිර්මාණය', 'creation'], ['ආශීර්වාදය', 'blessing'],
    ['ආර්ථිකය', 'economy'], ['කාර්යාලය', 'office'], ['සම්ප්‍රදාය', 'tradition'],
    ['සංවර්ධනය', 'development'], ['සාමාන්‍ය', 'general / normal'], ['අවශ්‍යතාව', 'requirement'],
    ['තත්ත්වය', 'status / quality'], ['භාග්‍යය', 'fortune / luck'], ['අභ්‍යාසය', 'exercise'],
    ['ක්‍රීඩාව', 'sport'], ['ක්‍රියාත්මක', 'active'], ['මුද්‍රණය', 'printing'],
    ['ග්‍රන්ථය', 'book / text'], ['ඡායාරූපය', 'photograph'], ['ඵලදායී', 'productive'],
    ['පරිගණකය', 'computer'], ['දුරකථනය', 'telephone'], ['ස්ථානය', 'place'],
    ['ප්‍රේමය', 'love / affection'], ['රාජ්‍ය', 'state'], ['දේශපාලනය', 'politics'],
    ['බුද්ධිය', 'intelligence'], ['යුද්ධය', 'war'], ['සිද්ධිය', 'incident'],
    ['ප්‍රසිද්ධ', 'famous'], ['විශ්වය', 'universe'], ['සන්ධ්‍යා', 'evening'],
    ['ඉන්දියාව', 'India'], ['ඓතිහාසික', 'historical'], ['ඍෂිවරයා', 'sage'],
    ['පඤ්ච', 'five'], ['සඤ්ඤා', 'signal'], ['මඤ්ඤොක්කා', 'manioc'],
    ['ළමයා', 'child'], ['ළඟ', 'near'], ['පාළම', 'bridge'],
    ['ලුණු', 'salt'], ['ළූණු', 'onion'], ['ගඟ', 'river'],
    ['හඳ', 'moon'], ['හඬ', 'sound / voice'], ['අඹ', 'mango'],
  ],
  phrases: [
    ['ආයුබෝවන්!', 'ayubowan'], ['සුබ උදෑසනක්!', 'good morning'], ['සුබ දහවලක්!', 'good afternoon'],
    ['සුබ සැන්දෑවක්!', 'good evening'], ['සුබ රාත්‍රියක්!', 'good night'], ['සුබ දවසක්!', 'have a nice day'],
    ['සුබ උපන්දිනයක්!', 'happy birthday'], ['සුබ නව වසරක් වේවා!', 'happy new year'],
    ['බොහෝම ස්තුතියි!', 'thank you very much'], ['කොහොමද ඔයාට?', 'how are you'],
    ['මම හොඳින් ඉන්නවා', 'i am fine'], ['සාදරයෙන් පිළිගනිමු!', 'welcome'],
    ['සමාවෙන්න', 'sorry / excuse me'], ['සුබ පැතුම්!', 'congratulations'],
    ['ප්‍රවේසම් වන්න!', 'take care'], ['තෙරුවන් සරණයි!', 'triple gem blessing'],
    ['බුදු සරණයි!', 'budu saranai'], ['ජය වේවා!', 'victory / good luck'],
    ['මම ඔයාට ආදරෙයි', 'i love you'], ['ගිහින් එන්නම්!', 'goodbye'], ['හමුවෙමු!', 'see you'],
  ],
};

// Strictly authentic, actually-used Sinhala pillam, rakaransaya, yansaya, sanyaka & conjunct forms
export const HAL_KOMBU_GROUPS: HalKombuGroup[] = [
  {
    title: 'ක — All Pillam (පිල්ලම්)',
    hint: 'complete vowel sign chart',
    items: [
      ['ක', 'base'], ['ක්', 'hal'], ['කා', 'aa'], ['කැ', 'ae'],
      ['කෑ', 'aae'], ['කි', 'i'], ['කී', 'ii'], ['කු', 'u'],
      ['කූ', 'uu'], ['කෘ', 'R'], ['කෙ', 'e'], ['කේ', 'ee'],
      ['කෛ', 'ai'], ['කො', 'o'], ['කෝ', 'oo'], ['කෞ', 'au'],
    ],
  },
  {
    title: 'ර — Curved r Forms',
    hint: 'ru ruu rya tricky shapes',
    items: [
      ['ර', 'base'], ['ර්', 'hal'], ['රා', 'aa'], ['රැ', 'ae'],
      ['රෑ', 'aae'], ['රි', 'i'], ['රී', 'ii'], ['රු', 'ru'],
      ['රූ', 'ruu'], ['රෙ', 'e'], ['රේ', 'ee'], ['රො', 'o'], ['රෝ', 'oo'],
    ],
  },
  {
    title: 'ළ & ල — Curved u / ū',
    hint: 'lamaya lunu Luu lu',
    items: [
      ['ළ', 'La'], ['ළ්', 'hal'], ['ළා', 'aa'], ['ළි', 'i'], ['ළු', 'Lu'], ['ළූ', 'Luu'],
      ['ල', 'la'], ['ල්', 'hal'], ['ලු', 'lu'], ['ලූ', 'luu'], ['ළෙ', 'Le'],
    ],
  },
  {
    title: 'ශ්‍ර (shra — Sri Lanka)',
    hint: 'sri lanka sreshta sravaka',
    items: [['ශ්‍ර', 'base'], ['ශ්‍රා', 'aa'], ['ශ්‍රී', 'shrii'], ['ශ්‍රේ', 'shree'], ['ශ්‍රො', 'shro']],
  },
  {
    title: 'ප්‍ර (pra)',
    hint: 'prashnaya priya prema',
    items: [['ප්‍ර', 'base'], ['ප්‍රා', 'aa'], ['ප්‍රි', 'i'], ['ප්‍රී', 'ii'], ['ප්‍රේ', 'ee'], ['ප්‍රො', 'o']],
  },
  {
    title: 'ක්‍ර (kra)',
    hint: 'kramaya kriya kreedawa',
    items: [['ක්‍ර', 'base'], ['ක්‍රා', 'aa'], ['ක්‍රි', 'i'], ['ක්‍රී', 'ii'], ['ක්‍රේ', 'ee']],
  },
  {
    title: 'ත්‍ර (thra)',
    hint: 'rathriya thripitaka sthri',
    items: [['ත්‍ර', 'base'], ['ත්‍රා', 'aa'], ['ත්‍රි', 'i'], ['ත්‍රී', 'ii']],
  },
  {
    title: 'ග්‍ර / ද්‍ර / බ්‍ර',
    hint: 'gramiya dravya brahma',
    items: [
      ['ග්‍ර', 'gra'], ['ග්‍රා', 'graa'], ['ග්‍රී', 'grii'],
      ['ද්‍ර', 'dra'], ['ද්‍රා', 'draa'],
      ['බ්‍ර', 'bra'], ['බ්‍රා', 'braa'],
    ],
  },
  {
    title: 'ට්‍ර / ඩ්‍ර / ෆ්‍ර (Loanwords)',
    hint: 'track train driver free',
    items: [
      ['ට්‍ර', 'Tra'], ['ට්‍රැ', 'Trae'], ['ට්‍රේ', 'Tree'],
      ['ඩ්‍ර', 'Dra'], ['ඩ්‍රැ', 'Drae'], ['ඩ්‍රයි', 'Dry'],
      ['ෆ්‍ර', 'fra'], ['ෆ්‍රැ', 'frae'], ['ෆ්‍රී', 'frii'],
    ],
  },
  {
    title: 'ක්‍ෂ / ක්ෂ (ksha)',
    hint: 'kshethraya pareekshanaya',
    items: [
      ['ක්‍ෂ', 'ksha'], ['ක්‍ෂා', 'aa'], ['ක්‍ෂි', 'i'], ['ක්‍ෂු', 'u'], ['ක්‍ෂේ', 'ee'],
      ['ක්ෂ', 'std'], ['ක්ෂා', 'aa'], ['ක්ෂි', 'i'], ['ක්ෂේ', 'ee'],
    ],
  },
  {
    title: 'ඥ & ඤ',
    hint: 'gnanaya pragna pancha',
    items: [['ඥ', 'gna'], ['ඥා', 'gnaa'], ['ඤ', 'nya'], ['ඤ්', 'hal'], ['ඤා', 'nyaa']],
  },
  {
    title: 'ද්‍ය / ධ්‍ය / ජ්‍ය (Yansaya)',
    hint: 'vidyawa adhyapana jyeshta',
    items: [
      ['ද්‍ය', 'dya'], ['ද්‍යා', 'dyaa'], ['ද්‍යු', 'dyu'], ['ද්‍යෝ', 'dyoo'],
      ['ධ්‍ය', 'Dhya'], ['ධ්‍යා', 'Dhyaa'],
      ['ජ්‍ය', 'jya'], ['ජ්‍යෙ', 'jye'],
    ],
  },
  {
    title: 'ව්‍ය / ත්‍ය / න්‍ය (Yansaya)',
    hint: 'vyaparaya sathyaya anya',
    items: [
      ['ව්‍ය', 'vya'], ['ව්‍යා', 'vyaa'],
      ['ත්‍ය', 'thya'], ['ත්‍යා', 'thyaa'],
      ['න්‍ය', 'nya'], ['න්‍යා', 'nyaa'],
    ],
  },
  {
    title: 'ශ්‍ය / ෂ්‍ය / ඛ්‍ය / භ්‍ය / ග්‍ය',
    hint: 'avashya shishya saukhya abhyasa',
    items: [
      ['ශ්‍ය', 'shya'], ['ෂ්‍ය', 'Shya'], ['ඛ්‍ය', 'khya'],
      ['භ්‍ය', 'bhya'], ['ග්‍ය', 'gya'], ['ම්‍ය', 'mya'],
    ],
  },
  {
    title: 'ෘ — Gæta-pilla (ගැටපිල්ල)',
    hint: 'krushi pruthiviya mrudukaanga',
    items: [
      ['කෘ', 'kR'], ['ගෘ', 'gR'], ['තෘ', 'thR'], ['දෘ', 'dR'], ['නෘ', 'nR'],
      ['පෘ', 'pR'], ['බෘ', 'bR'], ['මෘ', 'mR'], ['වෘ', 'vR'], ['හෘ', 'hR'],
    ],
  },
  {
    title: 'ර් — Repaya / r-hal',
    hint: 'karyalaya arthika dharma varsha',
    items: [
      ['ර්', 'hal'], ['ර්ය', 'rya'], ['ර්ථ', 'rtha'],
      ['ර්ම', 'rma'], ['ර්ෂ', 'rsha'], ['ර්ව', 'rva'], ['ර්ශ', 'rsh'],
    ],
  },
  {
    title: 'ඟ (sanyaka g)',
    hint: 'ganga langa angilla anguru',
    items: [['ඟ', 'base'], ['ඟා', 'aa'], ['ඟි', 'i'], ['ඟු', 'u'], ['ඟේ', 'ee']],
  },
  {
    title: 'ඳ (sanyaka dh)',
    hint: 'handa honda anda kandu',
    items: [['ඳ', 'base'], ['ඳා', 'aa'], ['ඳි', 'i'], ['ඳු', 'u'], ['ඳේ', 'ee']],
  },
  {
    title: 'ඬ (sanyaka d)',
    hint: 'handa voice dandu pandi',
    items: [['ඬ', 'base'], ['ඬා', 'aa'], ['ඬි', 'i'], ['ඬු', 'u'], ['ඬේ', 'ee']],
  },
  {
    title: 'ඹ (sanyaka b)',
    hint: 'amba colombo kumbura',
    items: [['ඹ', 'base'], ['ඹා', 'aa'], ['ඹු', 'u'], ['ඹේ', 'ee']],
  },
  {
    title: 'ණ (murdhaja N)',
    hint: 'guna karuna pani dakunu',
    items: [['ණ', 'base'], ['ණ්', 'hal'], ['ණා', 'aa'], ['ණි', 'i'], ['ණු', 'u'], ['ණේ', 'ee']],
  },
  {
    title: 'ශ & ෂ (sh / Sh)',
    hint: 'vishesha bhashawa shishya',
    items: [
      ['ශ', 'sha'], ['ශ්', 'hal'], ['ශා', 'aa'], ['ශි', 'i'], ['ශේ', 'ee'],
      ['ෂ', 'Sha'], ['ෂ්', 'hal'], ['ෂා', 'aa'], ['ෂි', 'i'], ['ෂ්ඨ', 'ShTha'],
    ],
  },
  {
    title: 'භ / ධ / ථ (Mahaprana)',
    hint: 'bhasha pradhana sthanaya',
    items: [
      ['භ', 'bha'], ['භා', 'bhaa'], ['භි', 'bhi'], ['භූ', 'bhuu'], ['භේ', 'bhee'],
      ['ධ', 'Dha'], ['ධා', 'Dhaa'], ['ධි', 'Dhi'], ['ධී', 'Dhii'], ['ධු', 'Dhu'],
      ['ථ', 'Tha'], ['ථා', 'Thaa'], ['ථි', 'Thi'], ['ථේ', 'Thee'],
    ],
  },
  {
    title: 'ඝ / ඛ / ඡ / ඵ / ඨ',
    hint: 'sangha shakha chaya phala',
    items: [
      ['ඝ', 'gha'], ['ඝා', 'ghaa'], ['ඝෝ', 'ghoo'],
      ['ඛ', 'kha'], ['ඛා', 'khaa'], ['ඛි', 'khi'],
      ['ඡ', 'chha'], ['ඡා', 'chhaa'], ['ඡේ', 'chhee'],
      ['ඵ', 'pha'], ['ඨ', 'Ta'],
    ],
  },
];

export const GUIDE_ITEMS: [string, string][] = [
  ['a / aa', 'අ / ආ'], ['ae / aae', 'ඇ / ඈ'], ['i / ii', 'ඉ / ඊ'], ['u / uu', 'උ / ඌ'],
  ['e / ee', 'එ / ඒ'], ['o / oo', 'ඔ / ඕ'], ['ai / au', 'ඓ / ඖ'], ['R / kR', 'ඍ / කෘ'],
  ['M / ng / H', 'ං / ඃ'], ['k / kh', 'ක / ඛ'], ['g / gh', 'ග / ඝ'], ['ch / chh', 'ච / ඡ'],
  ['j / jh', 'ජ / ඣ'], ['th / dh', 'ත / ද'], ['Th / Dh', 'ථ / ධ'], ['t / d', 'ට / ඩ'],
  ['T / D', 'ඨ / ඪ'], ['n / N', 'න / ණ'], ['l / L', 'ල / ළ'], ['ru / ruu', 'රු / රූ'],
  ['lu / Lu', 'ලු / ළු'], ['p / ph / f', 'ප / ඵ / ෆ'], ['b / bh', 'බ / භ'], ['s / sh / Sh', 'ස / ශ / ෂ'],
  ['gn / ny', 'ඥ / ඤ'], ['nng / nnd', 'ඟ / ඳ'], ['nnD / mmb', 'ඬ / ඹ'], ['shrii', 'ශ්‍රී'],
  ['ksha / kshee', 'ක්‍ෂ / ක්‍ෂේ'], ['dya / vya', 'ද්‍ය / ව්‍ය'],
];

export const EMOJI_DATA_URL =
  'https://cdn.jsdelivr.net/npm/unicode-emoji-json@0.9.0/data-by-group.json';

export const CAT_ICONS: Record<string, string> = {
  Recents: '🕒',
  'Smileys & Emotion': '😀',
  'People & Body': '👋',
  'Animals & Nature': '🐘',
  'Food & Drink': '🍛',
  'Travel & Places': '✈️',
  Activities: '🏏',
  Objects: '💡',
  Symbols: '❤️',
  Flags: '🇱🇰',
};

export const SKIN_TONES: SkinToneOption[] = [
  { label: 'Default', mod: '', dot: '#ffcf4d' },
  { label: 'Light', mod: '\u{1F3FB}', dot: '#f7d7c4' },
  { label: 'Medium-Light', mod: '\u{1F3FC}', dot: '#d8b094' },
  { label: 'Medium', mod: '\u{1F3FD}', dot: '#bb8e67' },
  { label: 'Medium-Dark', mod: '\u{1F3FE}', dot: '#8d5b3e' },
  { label: 'Dark', mod: '\u{1F3FF}', dot: '#5c3b28' },
];

export const FALLBACK_EMOJIS: EmojiGroupMap = {
  'Smileys & Emotion': [
    { emoji: '😀', name: 'grinning face' },
    { emoji: '😂', name: 'joy laugh' },
    { emoji: '🥰', name: 'smiling hearts' },
    { emoji: '😍', name: 'heart eyes' },
    { emoji: '😊', name: 'smile' },
    { emoji: '😎', name: 'cool' },
    { emoji: '🤔', name: 'thinking' },
    { emoji: '😭', name: 'crying' },
    { emoji: '🥳', name: 'party' },
    { emoji: '❤️', name: 'red heart' },
    { emoji: '🔥', name: 'fire' },
    { emoji: '✨', name: 'sparkles' },
    { emoji: '🎉', name: 'party popper' },
    { emoji: '⭐', name: 'star' },
  ],
  'People & Body': [
    { emoji: '👋', name: 'wave', skin_tone_support: true },
    { emoji: '🙏', name: 'folded hands', skin_tone_support: true },
    { emoji: '👍', name: 'thumbs up', skin_tone_support: true },
    { emoji: '👏', name: 'clap', skin_tone_support: true },
    { emoji: '🤝', name: 'handshake' },
    { emoji: '💪', name: 'muscle', skin_tone_support: true },
    { emoji: '✌️', name: 'victory hand', skin_tone_support: true },
    { emoji: '👌', name: 'ok hand', skin_tone_support: true },
  ],
  'Animals & Nature': [
    { emoji: '🐘', name: 'elephant' },
    { emoji: '🦁', name: 'lion' },
    { emoji: '🦚', name: 'peacock' },
    { emoji: '🌸', name: 'blossom flower' },
    { emoji: '🌺', name: 'hibiscus' },
    { emoji: '🌴', name: 'palm tree' },
  ],
  'Food & Drink': [
    { emoji: '🍛', name: 'curry rice' },
    { emoji: '☕', name: 'hot beverage tea' },
    { emoji: '🥥', name: 'coconut' },
    { emoji: '🎂', name: 'birthday cake' },
  ],
  Activities: [
    { emoji: '🏏', name: 'cricket game' },
    { emoji: '⚽', name: 'soccer ball' },
    { emoji: '🎵', name: 'music note' },
  ],
  Flags: [
    { emoji: '🇱🇰', name: 'Sri Lanka flag' },
    { emoji: '🇮🇳', name: 'India flag' },
    { emoji: '🇬🇧', name: 'UK flag' },
    { emoji: '🇺🇸', name: 'US flag' },
    { emoji: '🇦🇺', name: 'Australia flag' },
    { emoji: '🇯🇵', name: 'Japan flag' },
  ],
};
