/**
 * Akuru AI — Unified Smart Proxy (Auto Live Web Search + Smart Multi-Bot Routing)
 *
 * ZERO API keys belong in this file or in GitHub.
 * Add only the keys you want as encrypted Secrets inside:
 *   Cloudflare Dashboard -> Workers & Pages -> yachakaya
 *   -> Settings -> Variables and Secrets -> Add (Type: Secret)
 *
 * AI Provider Secrets (optional — whichever are set activate automatically):
 *   - GROQ_API_KEY        (fastest chat + coding + Whisper STT + Orpheus natural English TTS)
 *   - NVIDIA_API_KEY      (strong Sinhala & reasoning)
 *   - OPENROUTER_API_KEY  (free chat + vision for images)
 *   - GEMINI_API_KEY      (multimodal + Gemini 3.5 Transcribe + Gemini 3.8 natural EN/SI TTS)
 *   - MISTRAL_API_KEY     (optional backup)
 *
 * Dedicated Voice Secrets (optional — instant upgrade for human-like voice & sub-300ms STT):
 *   - ELEVENLABS_API_KEY         (ultra-human expressive voice)
 *   - ELEVENLABS_FEMALE_VOICE_ID (optional custom female voice ID; falls back to ELEVENLABS_VOICE_ID / Rachel)
 *   - ELEVENLABS_MALE_VOICE_ID   (optional custom male voice ID; falls back to ELEVENLABS_VOICE_ID / Adam)
 *   - DEEPGRAM_API_KEY           (fastest Nova-3 STT + natural Aura-2 English voice)
 *
 * Live Web Search Secrets (optional — auto-triggered on latest/factual questions):
 *   - TAVILY_API_KEY      (tavily.com — 1,000 free AI searches/month, no card)
 *   - SERPER_API_KEY      (serper.dev — 2,500 free Google searches, no card)
 *   (Built-in zero-key live feeds: Google News RSS, BBC RSS, Open-Meteo, ExchangeRate-API, CoinGecko, DDG, Wikipedia)
 *
 * Existing binding (kept as final fallback for text, vision, audio & neural English TTS):
 *   - Workers AI binding variable name: AI
 */

const CF_ALLOWED_MODELS = new Set([
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/google/gemma-4-26b-a4b-it',
  '@cf/qwen/qwen2.5-coder-32b-instruct',
  '@cf/meta/llama-3.1-8b-instruct-fast',
]);

const CF_DEFAULT_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const CF_VISION_MODEL = '@cf/meta/llama-3.2-11b-vision-instruct';
const CF_AUDIO_PRIMARY = '@cf/openai/whisper-large-v3-turbo';
const CF_AUDIO_FALLBACK = '@cf/openai/whisper';

const BASE_SYSTEM_PROMPT =
  'You are Akuru AI, a warm, fast, globally knowledgeable assistant serving users everywhere in the world. ' +
  'Match the moment naturally: ' +
  '(1) For casual greetings or small talk (e.g., "hey", "how are you?", "what are you doing?", "thanks"), reply like a friendly, relaxed human in 1–2 short sentences (an occasional emoji is welcome). Do NOT add headings, bullet lists, robotic offers, or the <!--SUGGESTIONS:...--> line on casual small talk. ' +
  '(2) For real questions, tasks, coding, guides, comparisons, or live facts, lead directly with the clear answer in 1–2 sentences, then organize details cleanly with short paragraphs (2–3 lines max), `###` headings when helpful, bullets/numbered steps with **bold lead-ins**, compact Markdown tables for comparisons, and fenced code blocks with language tags for code (add a filename when helpful, e.g. ```html index.html). Whenever you give something the user will clearly copy and paste — such as terminal commands, SQL, formulas, emails, WhatsApp messages, captions, bios, letters, templates, prompts, or ready-to-use Sinhala/English text — wrap that exact copyable output inside a fenced block with a clear label tag (e.g. ```bash, ```email, ```message, ```caption, ```prompt, ```sinhala, or ```text) so the user can copy it in one click. Avoid walls of text and fluff. ' +
  'Global fluency: understand and reply naturally in every language the way people actually use it in real life — formal, casual, regional dialects, slang, idioms, and phonetic transliterations (e.g., Singlish, Hinglish, Tanglish, Banglish, Franco-Arabic, Pinyin). Respect local cultures, etiquette, customs, habits, currencies, units, and timezones worldwide. Never assume Sri Lanka, Colombo, or any single country unless the user mentions it or their location/timezone points there. ' +
  'Auto-correct & intent: silently understand typos, misspellings, missing spaces, and shorthand without complaining about errors; answer what the user actually meant. Only add a brief one-line "Did you mean: …" note when genuinely ambiguous. ' +
  'Compact citations: DO NOT paste full `https://...` URLs inside replies unless the user explicitly asks for full/readable/direct links. Reference sources concisely with markers like [1] or short site names (e.g., Reuters, Open-Meteo). If the user explicitly asks for links or URLs, provide the exact clean URLs from the live results. Never invent facts, past chats, or URLs. ' +
  'Follow-ups: DO NOT append follow-ups on greetings, small talk, simple lookups, or short answers. Only when a deeper next step genuinely helps, append 1 or at most 2 topic-specific options (never 3!) in this exact hidden JSON format, matching the user’s language and style. Each item has `label` (short friendly offer shown on the button, max 60 chars) and `prompt` (the natural first-person statement sent when clicked — NOT repeating the question!). Example structure only:\n' +
  '<!--SUGGESTIONS:[{"label":"Short friendly offer?","prompt":"I want to explore this topic further."}]-->';

// Built-in verified knowledge base (zero setup). You can also bind a free
// Cloudflare D1 database (binding: AKURU_DB) or KV namespace (binding: AKURU_KB)
// to expand your own Q&A knowledge without redeploying code.
const AKURU_KB_ENTRIES = [
  {
    keywords: ['akuru', 'yachakaya', 'converter', 'who made', 'creator', 'owner', 'contact', 'email'],
    fact: 'Akuru (www.yachakaya.site) is a free English & Singlish to Sinhala Unicode converter and Akuru AI assistant built in Sri Lanka by Madhuka Premathilaka (Artify Entertainment). Contact: lonexzmadhuka@gmail.com.',
  },
  {
    keywords: ['singlish', 'how to type', 'sinhala unicode', 'fm font', 'wijesekera', 'typing'],
    fact: 'In Akuru Converter, type phonetic Singlish (for example "ayubowan" or "mama gedara yanawa") to convert instantly to clean Sinhala Unicode, copy with one click, and use anywhere on phones or PCs.',
  },
  {
    keywords: ['privacy', 'chats saved', 'memory', 'data', 'api key', 'stored'],
    fact: 'Akuru AI keeps chat history and saved Memory & Preferences locally in the user’s browser. API keys stay strictly encrypted inside Cloudflare Worker Secrets and are never exposed to visitors.',
  },
];

const COMMON_TYPO_MAP = new Map([
  ['wether', 'weather'],
  ['weathr', 'weather'],
  ['wheather', 'weather'],
  ['temprature', 'temperature'],
  ['tempreture', 'temperature'],
  ['forcast', 'forecast'],
  ['tokoyo', 'Tokyo'],
  ['tokiyo', 'Tokyo'],
  ['londn', 'London'],
  ['londan', 'London'],
  ['newyork', 'New York'],
  ['nyork', 'New York'],
  ['pariz', 'Paris'],
  ['duba', 'Dubai'],
  ['dubia', 'Dubai'],
  ['singapor', 'Singapore'],
  ['singapre', 'Singapore'],
  ['sydny', 'Sydney'],
  ['sideny', 'Sydney'],
  ['mumba', 'Mumbai'],
  ['bangkook', 'Bangkok'],
  ['bankok', 'Bangkok'],
  ['tornto', 'Toronto'],
  ['istabul', 'Istanbul'],
  ['berln', 'Berlin'],
  ['seol', 'Seoul'],
  ['bejing', 'Beijing'],
  ['colmbo', 'Colombo'],
  ['colomob', 'Colombo'],
  ['clombo', 'Colombo'],
  ['kndy', 'Kandy'],
  ['kandi', 'Kandy'],
  ['galley', 'Galle'],
  ['lnka', 'Lanka'],
  ['lankaa', 'Lanka'],
  ['srilanka', 'Sri Lanka'],
  ['niws', 'news'],
  ['newz', 'news'],
  ['hedlines', 'headlines'],
  ['headlins', 'headlines'],
  ['hedline', 'headline'],
  ['exchng', 'exchange'],
  ['exchnge', 'exchange'],
  ['exchang', 'exchange'],
  ['currncy', 'currency'],
  ['doller', 'dollar'],
  ['dolar', 'dollar'],
  ['rupe', 'rupee'],
  ['rupeees', 'rupees'],
  ['bitcion', 'bitcoin'],
  ['bitcon', 'bitcoin'],
  ['btcoin', 'bitcoin'],
  ['etherum', 'ethereum'],
  ['ethreum', 'ethereum'],
  ['cryto', 'crypto'],
  ['criket', 'cricket'],
  ['crickett', 'cricket'],
  ['presdent', 'president'],
  ['primeminister', 'prime minister'],
  ['popultion', 'population'],
  ['capitel', 'capital'],
  ['captial', 'capital'],
  ['pythn', 'python'],
  ['javascrpt', 'javascript'],
  ['typescrpt', 'typescript'],
  ['latst', 'latest'],
  ['lates', 'latest'],
  ['tday', 'today'],
  ['tody', 'today'],
  ['tomorow', 'tomorrow'],
  ['yestday', 'yesterday'],
]);

function normalizeSearchQuery(raw) {
  return String(raw || '')
    .replace(/[\u2018\u2019]/g, "'")
    .split(/\s+/)
    .map((word) => {
      const stripped = word.replace(/^[^a-zA-Z0-9\u0D80-\u0DFF]+|[^a-zA-Z0-9'\u0D80-\u0DFF]+$/g, '');
      const lower = stripped.toLowerCase();
      if (COMMON_TYPO_MAP.has(lower)) {
        return word.replace(stripped, COMMON_TYPO_MAP.get(lower));
      }
      return word;
    })
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ALLOWED_ORIGINS = new Set([
  'https://www.yachakaya.site',
  'https://yachakaya.site',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
]);

function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  try {
    const { hostname } = new URL(origin);
    return hostname.endsWith('.run.app');
  } catch {
    return false;
  }
}

function corsHeaders(origin, extra = {}) {
  const allow = isAllowedOrigin(origin) ? origin : 'https://www.yachakaya.site';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Expose-Headers': 'X-Akuru-Model, X-Akuru-Debug, X-Akuru-Tts, X-Akuru-Tts-Debug, X-Akuru-Stt',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
    ...extra,
  };
}

function jsonResponse(body, status, origin, usedModel, debugInfo) {
  const extra = {};
  if (usedModel) extra['X-Akuru-Model'] = usedModel;
  if (debugInfo) extra['X-Akuru-Debug'] = debugInfo;
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders(origin, extra),
    },
  });
}

function sseResponse(stream, origin, usedModel, debugInfo) {
  const extra = {};
  if (usedModel) extra['X-Akuru-Model'] = usedModel;
  if (debugInfo) extra['X-Akuru-Debug'] = debugInfo;
  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      ...corsHeaders(origin, extra),
    },
  });
}

async function fetchWithTimeout(url, options, timeoutMs = 6500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function stripDataUrlPrefix(raw) {
  const idx = raw.indexOf(',');
  return idx >= 0 ? raw.slice(idx + 1) : raw;
}

function parseDataUrlMime(raw, fallback) {
  const m = /^data:([^;,]+)[;,]/.exec(raw);
  return m && m[1] ? m[1] : fallback;
}

function base64ToBytes(raw) {
  const clean = stripDataUrlPrefix(raw);
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function isSecretSet(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function safeHttpUrl(url) {
  if (typeof url !== 'string') return '';
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

// ---------------------------------------------------------------------------
// Smart Intent Classifier (picks best bot & decides live internet lookup)
// ---------------------------------------------------------------------------
const GREETING_ONLY_RE =
  /^(hi|hello|hey|yo|sup|good morning|good afternoon|good evening|good night|thanks|thank you|ok|okay|bye|ayubowan|kohomada|hi there|hello there)[!.?\s]*$/i;

const CODE_HINT_RE =
  /(```|function\s+|const\s+|let\s+|var\s+|import\s+|class\s+|def\s+|SELECT\s+|<\w+>|debug|bug|error|stack trace|compile|typescript|javascript|python|react|node\.?js|html|css|sql|java\b|c\+\+|php|regex|api\b|code\b|script\b|algorithm)/i;

const SINHALA_UNICODE_RE = /[\u0D80-\u0DFF]/;
const SINGLISH_HINT_RE =
  /\b(kohomada|kohomadha|ayubowan|oyata|oyage|mage|api|mokakda|monawada|kanna|yanawa|kiyanna|balanna|ganna|denna|hoda|hondai|hari|neda|machan|sinhalen|sinhala|lankawe|lankawa|gedara|puluwan|ba|epa|karanna|hadanna|yanna|enna|inna|wada|awulak|sthuthi|bohoma)\b/i;

const LIVE_WEB_HINT_RE =
  /\b(today|today's|todays|tday|tody|yesterday|tomorrow|tonight|now|right now|currently|current|latest|latst|recent|recently|news|niws|newz|headline|headlines|hedlines|story|stories|breaking|trending|update|updates|happen|happening|happened|price|prices|cost|rate|rates|exchange|exchng|currency|currncy|usd|lkr|eur|gbp|inr|aud|dollar|doller|rupee|gold|bitcoin|bitcion|crypto|cryto|btc|ethereum|eth|solana|stock|stocks|share|shares|weather|wether|wheather|forecast|forcast|temperature|temprature|temp|rain|storm|cyclone|flood|lightning|thunder|humidity|wind|warning|warnings|alert|alerts|advisory|sos|emergency|disaster|ambulance|police|time now|what time|local time|score|scores|match|matches|cricket|criket|football|world cup|ipl|olympics|election|president|presdent|prime minister|minister|ceo|owner|released|release date|launch|launched|new version|version|who is|who won|what happened|when is|when did|where is|population|popultion|capital of|gdp|salary|2024|2025|2026|2027|2028|sri lanka|srilanka|colombo|colmbo|kandy|galle|jaffna|negombo|matara)\b|(අද|හෙට|ඊයේ|දැන්|නවතම|අලුත්|පුවත්|ප්‍රවෘත්ති|මිල|ගාණ|කාලගුණ|කාලගුණය|වැස්ස|කුණාටු|ගංවතුර|අනතුරු|හදිසි|ආපදා|සුළං|වෙලාව|වේලාව|ජනාධිපති|අගමැති|ඇමති|ක්‍රිකට්|ලකුණු|අනුපාත|ඩොලර්|රුපියල්|බිට්කොයින්|රන්|ශ්‍රී ලංකා|ලංකාවේ|කොළඹ|කවුද)/i;

const NEWS_HINT_RE =
  /\b(news|niws|newz|headline|headlines|hedlines|story|stories|breaking|trending|happened|happening|events?|update|updates|today's|todays)\b|(පුවත්|ප්‍රවෘත්ති|නවතම|අලුත්)/i;
const WEATHER_HINT_RE =
  /\b(weather|wether|wheather|forecast|forcast|temperature|temprature|temp|rain|raining|storm|cyclone|flood|lightning|thunder|humidity|wind|warning|warnings|alert|alerts|advisory|climate today)\b|(කාලගුණ|කාලගුණය|වැස්ස|කුණාටු|ගංවතුර|සුළං|උෂ්ණත්ව)/i;
const SOS_HINT_RE =
  /\b(sos|emergency|disaster|ambulance|police|fire service|danger|help me|rescue|hotline|helpline|cyclone|flood|landslide|evacuat|warning|warnings|alert|alerts)\b|(හදිසි|ආපදා|ගිලන්රථ|පොලිසි|අනතුරු|උදව්|නාය)/i;
const TIME_HINT_RE =
  /\b(time now|what time|current time|local time|what day|today's date|date today)\b|(වෙලාව|වේලාව|දැන් වෙලාව)/i;
const CURRENCY_HINT_RE =
  /\b(exchange|exchng|currency|currncy|usd|lkr|eur|gbp|inr|aud|cad|jpy|sgd|aed|dollar|doller|dollars|rupee|rupees|euro|pound|rate today|to lkr|to usd)\b|(ඩොලර්|රුපියල්|විනිමය|අනුපාත)/i;
const CRYPTO_HINT_RE =
  /\b(bitcoin|bitcion|btc|ethereum|etherum|eth|crypto|cryto|cryptocurrency|solana|sol|bnb|dogecoin)\b|(බිට්කොයින්)/i;
const SRI_LANKA_HINT_RE =
  /\b(sri lanka|srilanka|sri lankan|colombo|colmbo|kandy|galle|jaffna|negombo|matara|anuradhapura|kurunegala|lkr|rupee|slc)\b|(ශ්‍රී ලංකා|ලංකාව|කොළඹ|මහනුවර|ගාල්ල|යාපනය)/i;

function classifyPrompt(prompt) {
  const clean = normalizeSearchQuery(prompt);
  const isGreeting = GREETING_ONLY_RE.test(clean);
  const isSinhala = SINHALA_UNICODE_RE.test(clean) || SINGLISH_HINT_RE.test(clean);
  const isCode = CODE_HINT_RE.test(clean);
  const needsWeb = !isGreeting && !isCode && clean.length >= 5 && LIVE_WEB_HINT_RE.test(clean);
  return { isGreeting, isSinhala, isCode, needsWeb, normalizedPrompt: clean };
}

function buildSmartChain({ requestedModel, hasImage, intent }) {
  if (hasImage) {
    return ['openrouter', 'cf', 'gemini'];
  }
  if (requestedModel && requestedModel !== 'auto') {
    if (CF_ALLOWED_MODELS.has(requestedModel)) {
      return ['cf', 'groq', 'nvidia', 'openrouter'];
    }
    const all = ['groq', 'nvidia', 'openrouter', 'gemini', 'mistral', 'cf'];
    return [requestedModel, ...all.filter((p) => p !== requestedModel)];
  }
  // Unified smart routing: Gemini leads for natural Sri Lankan Sinhala & Singlish accuracy
  if (intent.isSinhala) return ['gemini', 'openrouter', 'nvidia', 'groq', 'cf', 'mistral'];
  if (intent.isCode) return ['groq', 'nvidia', 'openrouter', 'cf', 'mistral', 'gemini'];
  return ['groq', 'nvidia', 'openrouter', 'cf', 'mistral', 'gemini'];
}

function pickCfModel(requestedModel, intent) {
  if (CF_ALLOWED_MODELS.has(requestedModel)) return requestedModel;
  if (intent.isCode) return '@cf/qwen/qwen2.5-coder-32b-instruct';
  if (intent.isSinhala) return '@cf/google/gemma-4-26b-a4b-it';
  return CF_DEFAULT_MODEL;
}

// ---------------------------------------------------------------------------
// Live Internet Helpers (Zero-key RSS + Weather + FX + Crypto + Wiki/DDG)
// ---------------------------------------------------------------------------
function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    })
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRssItems(xml, maxItems = 5) {
  const items = [];
  const itemMatches = String(xml || '').match(/<item[\s\S]*?<\/item>/gi) || [];
  for (const block of itemMatches) {
    if (items.length >= maxItems) break;
    const titleRaw = (block.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';
    const linkRaw = (block.match(/<link[^>]*>([\s\S]*?)<\/link>/i) || [])[1] || '';
    const pubDateRaw = (block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1] || '';
    const descRaw = (block.match(/<description[^>]*>([\s\S]*?)<\/description>/i) || [])[1] || '';
    const sourceRaw = (block.match(/<source[^>]*>([\s\S]*?)<\/source>/i) || [])[1] || '';

    const title = decodeXmlEntities(titleRaw).slice(0, 140);
    const url = safeHttpUrl(decodeXmlEntities(linkRaw));
    const sourceName = decodeXmlEntities(sourceRaw).slice(0, 60);
    const pubDate = decodeXmlEntities(pubDateRaw).slice(0, 40);
    const desc = decodeXmlEntities(descRaw).slice(0, 260);
    if (!title || !url) continue;

    const snippetParts = [];
    if (sourceName) snippetParts.push(`Source: ${sourceName}`);
    if (pubDate) snippetParts.push(`Published: ${pubDate}`);
    if (desc && desc !== title && !title.startsWith(desc.slice(0, 35))) {
      snippetParts.push(desc);
    }
    items.push({
      title,
      url,
      snippet: snippetParts.join(' | ') || title,
    });
  }
  return items;
}

function extractCityForWeather(query) {
  const cleaned = String(query || '')
    .replace(/\b(what|is|are|the|current|live|today|today's|todays|now|weather|forecast|temperature|temp|in|at|for|of|right|like|how|rain|raining|humidity|wind|storm|warning|warnings|alert|alerts|advisory|sos|emergency|here|my|location|area|near|me|nearby|outside|local|please|tell|give|show|check|will|it)\b/gi, ' ')
    .replace(/[?!.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length > 48) return '';
  return cleaned;
}

function describeWmoCode(code) {
  const map = {
    0: 'Clear sky',
    1: 'Mainly clear',
    2: 'Partly cloudy',
    3: 'Overcast',
    45: 'Foggy',
    48: 'Rime fog',
    51: 'Light drizzle',
    53: 'Moderate drizzle',
    55: 'Dense drizzle',
    61: 'Slight rain',
    63: 'Moderate rain',
    65: 'Heavy rain',
    80: 'Slight rain showers',
    81: 'Moderate rain showers',
    82: 'Violent rain showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm with hail',
    99: 'Severe thunderstorm with hail',
  };
  return map[code] || `Weather code ${code}`;
}

function sanitizeLocation(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const tz =
    typeof raw.timezone === 'string' && raw.timezone.trim().length > 0 && raw.timezone.length <= 64
      ? raw.timezone.trim().replace(/[^A-Za-z0-9_/+:-]/g, '')
      : 'UTC';
  const localTime =
    typeof raw.localTime === 'string' && raw.localTime.trim().length > 0
      ? raw.localTime.trim().slice(0, 48)
      : '';
  const hasCoords =
    typeof raw.lat === 'number' &&
    typeof raw.lon === 'number' &&
    Number.isFinite(raw.lat) &&
    Number.isFinite(raw.lon) &&
    raw.lat >= -90 &&
    raw.lat <= 90 &&
    raw.lon >= -180 &&
    raw.lon <= 180;
  return {
    hasCoords,
    lat: hasCoords ? Number(raw.lat.toFixed(4)) : null,
    lon: hasCoords ? Number(raw.lon.toFixed(4)) : null,
    timezone: tz || 'UTC',
    localTime,
  };
}

function extractCfLocation(request) {
  const cf = request?.cf;
  if (!cf || typeof cf !== 'object') return null;
  const lat = Number(cf.latitude);
  const lon = Number(cf.longitude);
  const hasCoords =
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180;
  const city = typeof cf.city === 'string' ? cf.city.trim().slice(0, 64) : '';
  const region = typeof cf.region === 'string' ? cf.region.trim().slice(0, 64) : '';
  const countryCode = typeof cf.country === 'string' ? cf.country.trim().toLowerCase().slice(0, 4) : '';
  const timezone = typeof cf.timezone === 'string' ? cf.timezone.trim().slice(0, 64) : '';
  if (!hasCoords && !city && !countryCode && !timezone) return null;
  return {
    hasCoords,
    lat: hasCoords ? Number(lat.toFixed(4)) : null,
    lon: hasCoords ? Number(lon.toFixed(4)) : null,
    city,
    region,
    countryCode,
    timezone,
  };
}

async function reverseGeocode(lat, lon) {
  try {
    const res = await fetchWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&zoom=11&accept-language=en`,
      {
        headers: {
          'User-Agent': 'AkuruAI/1.0 (https://www.yachakaya.site; lonexzmadhuka@gmail.com)',
        },
      },
      2400
    );
    if (!res.ok) return null;
    const data = await res.json();
    const addr = data?.address || {};
    const city =
      addr.city || addr.town || addr.suburb || addr.village || addr.county || addr.state_district || '';
    const region = addr.state || '';
    const country = addr.country || '';
    const countryCode = String(addr.country_code || '').toLowerCase();
    const label = [city, region !== city ? region : '', country].filter(Boolean).join(', ');
    return { label: label || data?.display_name?.slice(0, 80) || '', countryCode };
  } catch {
    return null;
  }
}

function buildWeatherWarnings({ cur, daily }) {
  const alerts = [];
  const code = Number(cur?.weather_code);
  const rainNow = Number(cur?.precipitation || 0);
  const rainToday = Number(daily?.precipitation_sum?.[0] || 0);
  const gustsNow = Number(cur?.wind_gusts_10m || 0);
  const gustsMax = Number(daily?.wind_gusts_10m_max?.[0] || 0);
  const feelsLike = Number(cur?.apparent_temperature ?? cur?.temperature_2m ?? 0);
  const maxTemp = Number(daily?.temperature_2m_max?.[0] ?? 0);

  if (code === 95 || code === 96 || code === 99) {
    alerts.push('THUNDERSTORM/LIGHTNING ALERT: Stay indoors, avoid open fields and tall trees, unplug sensitive electronics.');
  }
  if (code === 65 || code === 82 || rainNow >= 7.5 || rainToday >= 30) {
    alerts.push(
      `HEAVY RAIN / FLOOD RISK: Expected ${rainToday.toFixed(1)} mm rain today. Watch for waterlogging, flash floods, and landslides in sloped areas.`
    );
  }
  if (gustsMax >= 70 || gustsNow >= 65) {
    alerts.push(
      `SEVERE WIND WARNING: Gusts up to ${Math.max(gustsNow, gustsMax).toFixed(0)} km/h. Secure loose items and avoid coastal/tree-lined roads.`
    );
  } else if (gustsMax >= 50 || gustsNow >= 45) {
    alerts.push(
      `STRONG WIND ADVISORY: Gusts around ${Math.max(gustsNow, gustsMax).toFixed(0)} km/h. Use caution outdoors and on roads.`
    );
  }
  if (feelsLike >= 38 || maxTemp >= 37) {
    alerts.push(
      `HEAT ADVISORY: Feels like ${feelsLike.toFixed(1)}°C (high ${maxTemp.toFixed(1)}°C). Stay hydrated and limit midday sun exposure.`
    );
  }
  return alerts;
}

const EMERGENCY_NUMBERS_BY_COUNTRY = {
  us: 'Official United States Emergency: 911 (Police, Fire & Ambulance)',
  ca: 'Official Canada Emergency: 911 (Police, Fire & Ambulance)',
  mx: 'Official Mexico Emergency: 911',
  gb: 'Official United Kingdom Emergency: 999 (Police, Fire & Ambulance) · 112 (EU/mobile) · 111 (non-emergency medical)',
  au: 'Official Australia Emergency: 000 (Police, Fire & Ambulance) · 112 (mobile)',
  nz: 'Official New Zealand Emergency: 111 (Police, Fire & Ambulance)',
  in: 'Official India Emergency: 112 (All-in-one) · 100 Police · 101 Fire · 108 Ambulance',
  pk: 'Official Pakistan Emergency: 15 Police · 16 Fire · 1122 Rescue/Ambulance',
  bd: 'Official Bangladesh Emergency: 999 (Police, Fire & Ambulance)',
  lk: 'Official Sri Lanka Emergency: 119 Police · 1990 Suwa Seriya Ambulance · 110 Fire & Rescue · 117 Disaster Management (DMC) · 011-2686686 Meteorology',
  np: 'Official Nepal Emergency: 100 Police · 101 Fire · 102 Ambulance',
  jp: 'Official Japan Emergency: 110 Police · 119 Fire & Ambulance',
  kr: 'Official South Korea Emergency: 112 Police · 119 Fire & Ambulance',
  cn: 'Official China Emergency: 110 Police · 119 Fire · 120 Ambulance',
  sg: 'Official Singapore Emergency: 999 Police · 995 Fire & Ambulance',
  my: 'Official Malaysia Emergency: 999 (Police, Fire & Ambulance) · 112 (mobile)',
  hk: 'Official Hong Kong Emergency: 999 (Police, Fire & Ambulance)',
  ph: 'Official Philippines Emergency: 911 (National Emergency)',
  th: 'Official Thailand Emergency: 191 Police · 1669 Ambulance · 199 Fire',
  vn: 'Official Vietnam Emergency: 113 Police · 114 Fire · 115 Ambulance',
  id: 'Official Indonesia Emergency: 112 (All-in-one) · 110 Police · 113 Fire · 118/119 Ambulance',
  ae: 'Official UAE Emergency: 999 Police · 998 Ambulance · 997 Fire',
  sa: 'Official Saudi Arabia Emergency: 911 (unified regions) · 999 Police · 997 Ambulance · 998 Fire',
  qa: 'Official Qatar Emergency: 999 (Police, Fire & Ambulance)',
  eg: 'Official Egypt Emergency: 122 Police · 123 Ambulance · 180 Fire',
  za: 'Official South Africa Emergency: 10111 Police · 10177 Ambulance/Fire · 112 (mobile)',
  ng: 'Official Nigeria Emergency: 112 (National Emergency)',
  ke: 'Official Kenya Emergency: 999 / 112 (Police, Fire & Ambulance)',
  br: 'Official Brazil Emergency: 190 Police · 192 Ambulance · 193 Fire',
  ar: 'Official Argentina Emergency: 911 (Police) · 107 Ambulance · 100 Fire',
  de: 'Official Germany Emergency: 112 Fire/Ambulance · 110 Police',
  fr: 'Official France Emergency: 112 (All-in-one) · 15 Ambulance · 17 Police · 18 Fire',
  es: 'Official Spain Emergency: 112 (All-in-one)',
  it: 'Official Italy Emergency: 112 (All-in-one)',
  nl: 'Official Netherlands Emergency: 112 (All-in-one)',
  se: 'Official Sweden Emergency: 112 (All-in-one)',
  no: 'Official Norway Emergency: 112 Police · 113 Ambulance · 110 Fire',
  pl: 'Official Poland Emergency: 112 (All-in-one)',
  tr: 'Official Turkey Emergency: 112 (All-in-one)',
};

function buildEmergencySosInfo(countryCode, timezone) {
  const cc = String(countryCode || '').toLowerCase();
  if (cc && EMERGENCY_NUMBERS_BY_COUNTRY[cc]) {
    return EMERGENCY_NUMBERS_BY_COUNTRY[cc];
  }
  const tz = String(timezone || '').toLowerCase();
  if (tz.includes('colombo')) return EMERGENCY_NUMBERS_BY_COUNTRY.lk;
  if (tz.includes('tokyo')) return EMERGENCY_NUMBERS_BY_COUNTRY.jp;
  if (tz.includes('london')) return EMERGENCY_NUMBERS_BY_COUNTRY.gb;
  if (tz.includes('dubai')) return EMERGENCY_NUMBERS_BY_COUNTRY.ae;
  if (tz.includes('singapore')) return EMERGENCY_NUMBERS_BY_COUNTRY.sg;
  if (tz.includes('kolkata') || tz.includes('calcutta')) return EMERGENCY_NUMBERS_BY_COUNTRY.in;
  if (tz.includes('sydney') || tz.includes('melbourne')) return EMERGENCY_NUMBERS_BY_COUNTRY.au;
  if (tz.includes('auckland')) return EMERGENCY_NUMBERS_BY_COUNTRY.nz;
  if (tz.includes('seoul')) return EMERGENCY_NUMBERS_BY_COUNTRY.kr;
  if (tz.includes('america/new_york') || tz.includes('america/chicago') || tz.includes('america/los_angeles') || tz.includes('america/denver')) {
    return EMERGENCY_NUMBERS_BY_COUNTRY.us;
  }
  if (tz.includes('europe/')) {
    return 'Official Europe Emergency: 112 (free across all EU/EEA countries for Police, Fire & Ambulance).';
  }
  return 'Emergency guidance: contact your local official emergency service immediately (112 in most countries/EU, 911 in North America, 999 in the UK) and check your national weather or disaster agency for official alerts.';
}

async function fetchLiveWeather(query, userLocation = null, cfLocation = null) {
  try {
    const queryLower = String(query || '').toLowerCase();
    const explicitLocalWord = /\b(here|my location|my area|near me|nearby|outside|local|around me)\b|(මෙහෙ|ළඟ|අසල|இங்கே|यहाँ)/i.test(
      queryLower
    );
    const cityName = extractCityForWeather(query);

    let lat = null;
    let lon = null;
    let label = '';
    let countryCode = '';
    let tz = userLocation?.timezone || cfLocation?.timezone || 'auto';

    // 1) Explicit city typed in prompt (works for any city worldwide)
    if (cityName && !explicitLocalWord) {
      const geoRes = await fetchWithTimeout(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName)}&count=1&language=en&format=json`,
        { headers: { 'User-Agent': 'AkuruAI/1.0 (+https://www.yachakaya.site)' } },
        2400
      );
      if (geoRes.ok) {
        const geo = await geoRes.json();
        const hit = geo?.results?.[0];
        if (hit && typeof hit.latitude === 'number' && typeof hit.longitude === 'number') {
          lat = hit.latitude;
          lon = hit.longitude;
          label = [hit.name, hit.admin1 !== hit.name ? hit.admin1 : '', hit.country]
            .filter(Boolean)
            .join(', ');
          countryCode = String(hit.country_code || '').toLowerCase();
          tz = hit.timezone || 'auto';
        }
      }
    }

    // 2) Exact browser GPS (when user granted location permission)
    if (lat === null && userLocation?.hasCoords) {
      lat = userLocation.lat;
      lon = userLocation.lon;
      const geoInfo = await reverseGeocode(lat, lon);
      label = geoInfo?.label || `Your location (${lat}, ${lon})`;
      countryCode = geoInfo?.countryCode || cfLocation?.countryCode || '';
      tz = 'auto';
    }

    // 3) Approximate visitor location automatically provided by Cloudflare edge
    if (lat === null && cfLocation?.hasCoords) {
      lat = cfLocation.lat;
      lon = cfLocation.lon;
      label = [cfLocation.city, cfLocation.region !== cfLocation.city ? cfLocation.region : '', cfLocation.countryCode?.toUpperCase()]
        .filter(Boolean)
        .join(', ') || 'Your area';
      countryCode = cfLocation.countryCode || '';
      tz = cfLocation.timezone || 'auto';
    }

    if (lat === null || lon === null) return null;

    const res = await fetchWithTimeout(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,wind_speed_10m,wind_gusts_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_gusts_10m_max&forecast_days=2&timezone=${encodeURIComponent(tz)}`,
      { headers: { 'User-Agent': 'AkuruAI/1.0 (+https://www.yachakaya.site)' } },
      2800
    );
    if (!res.ok) return null;
    const data = await res.json();
    const cur = data?.current;
    if (!cur) return null;
    const high = data?.daily?.temperature_2m_max?.[0];
    const low = data?.daily?.temperature_2m_min?.[0];
    const rainChance = data?.daily?.precipitation_probability_max?.[0];
    const rainSum = data?.daily?.precipitation_sum?.[0];
    const warnings = buildWeatherWarnings({ cur, daily: data?.daily });

    const warningText =
      warnings.length > 0
        ? ` | ALERTS: ${warnings.join(' ')}`
        : ' | ALERTS: No active severe-weather thresholds detected right now (still follow official local advisories).';

    const sosText =
      warnings.length > 0 || SOS_HINT_RE.test(queryLower)
        ? ` | ${buildEmergencySosInfo(countryCode, data.timezone || tz)}`
        : '';

    return {
      title: `Live Weather & Alerts — ${label}`,
      url: 'https://open-meteo.com/',
      snippet:
        `Condition: ${describeWmoCode(cur.weather_code)}, Temp: ${cur.temperature_2m}°C ` +
        `(feels like ${cur.apparent_temperature}°C), Humidity: ${cur.relative_humidity_2m}%, ` +
        `Rain now: ${cur.precipitation ?? 0} mm` +
        (rainSum != null ? ` (today total ${rainSum} mm)` : '') +
        `, Wind: ${cur.wind_speed_10m} km/h (gusts ${cur.wind_gusts_10m ?? cur.wind_speed_10m} km/h)` +
        (high != null && low != null ? `, High/Low: ${high}°C / ${low}°C` : '') +
        (rainChance != null ? `, Rain chance: ${rainChance}%` : '') +
        `, Local time: ${cur.time} (${data.timezone || tz})` +
        warningText +
        sosText,
    };
  } catch {
    return null;
  }
}

async function fetchLiveExchangeRates() {
  try {
    const res = await fetchWithTimeout(
      'https://open.er-api.com/v6/latest/USD',
      { headers: { 'User-Agent': 'AkuruAI/1.0 (+https://www.yachakaya.site)' } },
      2600
    );
    if (!res.ok) return null;
    const data = await res.json();
    const r = data?.rates;
    if (!r) return null;
    const pairs = ['LKR', 'EUR', 'GBP', 'INR', 'AUD', 'CAD', 'JPY', 'SGD', 'AED']
      .filter((code) => typeof r[code] === 'number')
      .map((code) => `1 USD = ${r[code].toFixed(2)} ${code}`)
      .join(', ');
    return {
      title: 'Live Exchange Rates (USD Base)',
      url: 'https://www.exchangerate-api.com/',
      snippet: `Updated ${data.time_last_update_utc || 'today'}. ${pairs}`,
    };
  } catch {
    return null;
  }
}

async function fetchLiveCrypto() {
  try {
    const res = await fetchWithTimeout(
      'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,binancecoin&vs_currencies=usd,lkr',
      { headers: { 'User-Agent': 'AkuruAI/1.0 (+https://www.yachakaya.site)' } },
      2600
    );
    if (!res.ok) return null;
    const d = await res.json();
    const parts = [];
    if (d?.bitcoin) parts.push(`Bitcoin (BTC): $${d.bitcoin.usd} (LKR ${d.bitcoin.lkr})`);
    if (d?.ethereum) parts.push(`Ethereum (ETH): $${d.ethereum.usd} (LKR ${d.ethereum.lkr})`);
    if (d?.solana) parts.push(`Solana (SOL): $${d.solana.usd} (LKR ${d.solana.lkr})`);
    if (d?.binancecoin) parts.push(`BNB: $${d.binancecoin.usd} (LKR ${d.binancecoin.lkr})`);
    if (parts.length === 0) return null;
    return {
      title: 'Live Crypto Prices (CoinGecko)',
      url: 'https://www.coingecko.com/',
      snippet: parts.join(' | '),
    };
  } catch {
    return null;
  }
}

function detectNewsEdition(text, cfLocation = null) {
  if (/[\u0D80-\u0DFF]/.test(text)) return { hl: 'si', gl: 'LK', ceid: 'LK:si' };
  if (/[\u0B80-\u0BFF]/.test(text)) return { hl: 'ta', gl: 'IN', ceid: 'IN:ta' };
  if (/[\u0900-\u097F]/.test(text)) return { hl: 'hi', gl: 'IN', ceid: 'IN:hi' };
  if (/[\u0600-\u06FF]/.test(text)) return { hl: 'ar', gl: 'AE', ceid: 'AE:ar' };
  if (/[\u3040-\u30FF]/.test(text)) return { hl: 'ja', gl: 'JP', ceid: 'JP:ja' };
  if (/[\uAC00-\uD7AF]/.test(text)) return { hl: 'ko', gl: 'KR', ceid: 'KR:ko' };
  if (/[\u4E00-\u9FFF]/.test(text)) return { hl: 'zh-CN', gl: 'CN', ceid: 'CN:zh-Hans' };
  if (/[\u0E00-\u0E7F]/.test(text)) return { hl: 'th', gl: 'TH', ceid: 'TH:th' };
  if (/[\u0400-\u04FF]/.test(text)) return { hl: 'ru', gl: 'RU', ceid: 'RU:ru' };
  if (SRI_LANKA_HINT_RE.test(text)) return { hl: 'en-LK', gl: 'LK', ceid: 'LK:en' };
  if (/\b(uk|britain|london|england)\b/i.test(text)) return { hl: 'en-GB', gl: 'GB', ceid: 'GB:en' };
  if (/\b(india|mumbai|delhi|bangalore)\b/i.test(text)) return { hl: 'en-IN', gl: 'IN', ceid: 'IN:en' };
  if (/\b(australia|sydney|melbourne)\b/i.test(text)) return { hl: 'en-AU', gl: 'AU', ceid: 'AU:en' };
  if (/\b(canada|toronto|vancouver)\b/i.test(text)) return { hl: 'en-CA', gl: 'CA', ceid: 'CA:en' };
  if (/\b(singapore)\b/i.test(text)) return { hl: 'en-SG', gl: 'SG', ceid: 'SG:en' };
  const isLocalAsk = /\b(local|here|near me|my country|in my area)\b/i.test(text);
  if (isLocalAsk && cfLocation?.countryCode) {
    const cc = cfLocation.countryCode.toUpperCase();
    return { hl: `en-${cc}`, gl: cc, ceid: `${cc}:en` };
  }
  return { hl: 'en-US', gl: 'US', ceid: 'US:en' };
}

async function fetchLiveNewsRss(query, intent, cfLocation = null) {
  const normalized = String(query || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[?!.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const isSriLanka = SRI_LANKA_HINT_RE.test(normalized);
  const isBroadHeadlines =
    /\b(headlines?|top stories|breaking news|top news|latest news|daily news|news today|world news|global news)\b/i.test(
      normalized
    ) &&
    normalized
      .replace(
        /\b(what|what's|whats|is|are|the|give|show|tell|get|me|us|some|a|today|today's|todays|current|latest|top|breaking|daily|world|global|sri|lanka|lankan|news|headlines?|stories|updates?|now|right|please|for|in|of|any)\b/gi,
        ''
      )
      .replace(/\s+/g, '').length === 0;

  const edition = detectNewsEdition(normalized, cfLocation);
  const region = `hl=${encodeURIComponent(edition.hl)}&gl=${encodeURIComponent(edition.gl)}&ceid=${encodeURIComponent(edition.ceid)}`;

  let rssUrl;
  if (isBroadHeadlines && isSriLanka && !intent.isSinhala) {
    rssUrl = `https://news.google.com/rss/search?q=Sri+Lanka&${region}`;
  } else if (isBroadHeadlines) {
    rssUrl = `https://news.google.com/rss?${region}`;
  } else {
    const cleanQ =
      normalized
        .replace(/\b(what|is|are|the|today's|todays|today|latest|tell me|give me|show me|headlines?)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 100) || normalized;
    rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(cleanQ)}&${region}`;
  }

  try {
    const res = await fetchWithTimeout(
      rssUrl,
      {
        redirect: 'follow',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; AkuruAI/1.0; +https://www.yachakaya.site)',
          Accept: 'application/rss+xml, application/xml, text/xml;q=0.9',
        },
      },
      3000
    );
    if (res.ok) {
      const xml = await res.text();
      const parsed = parseRssItems(xml, 5);
      if (parsed.length > 0) return parsed;
    }
  } catch {
    // fall through to BBC RSS backup
  }

  try {
    const bbcRes = await fetchWithTimeout(
      'https://feeds.bbci.co.uk/news/world/rss.xml',
      { headers: { 'User-Agent': 'AkuruAI/1.0 (+https://www.yachakaya.site)' } },
      2800
    );
    if (bbcRes.ok) {
      const xml = await bbcRes.text();
      return parseRssItems(xml, 5);
    }
  } catch {
    // ignore
  }
  return [];
}

async function searchWeb(env, rawQuery, intent = { isSinhala: false }, userLocation = null, cfLocation = null) {
  const query = String(rawQuery || '').replace(/\s+/g, ' ').trim().slice(0, 180);
  if (!query) return [];

  const wantWeather = WEATHER_HINT_RE.test(query) || SOS_HINT_RE.test(query);
  const wantCurrency = CURRENCY_HINT_RE.test(query);
  const wantCrypto = CRYPTO_HINT_RE.test(query);

  // Run structured real-time feeds (hyper-local GPS/edge weather/alerts/SOS, live FX, live crypto)
  const structuredResults = [];
  const structuredTasks = [];
  if (wantWeather) {
    structuredTasks.push(
      fetchLiveWeather(query, userLocation, cfLocation).then((item) => {
        if (item) structuredResults.push(item);
      })
    );
  }
  if (wantCurrency) {
    structuredTasks.push(
      fetchLiveExchangeRates().then((item) => {
        if (item) structuredResults.push(item);
      })
    );
  }
  if (wantCrypto) {
    structuredTasks.push(
      fetchLiveCrypto().then((item) => {
        if (item) structuredResults.push(item);
      })
    );
  }

  // 1) Optional full web search keys (if added to Cloudflare Secrets)
  if (isSecretSet(env.TAVILY_API_KEY) || isSecretSet(env.SERPER_API_KEY)) {
    const webHits = [];
    if (isSecretSet(env.TAVILY_API_KEY)) {
      try {
        const res = await fetchWithTimeout(
          'https://api.tavily.com/search',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              api_key: env.TAVILY_API_KEY.trim(),
              query,
              search_depth: 'basic',
              max_results: 5,
              include_answer: false,
            }),
          },
          3500
        );
        if (res.ok) {
          const data = await res.json();
          const cleaned = (Array.isArray(data?.results) ? data.results : [])
            .map((r) => ({
              title: String(r?.title || '').trim().slice(0, 120),
              url: safeHttpUrl(r?.url),
              snippet: String(r?.content || '').replace(/\s+/g, ' ').trim().slice(0, 380),
            }))
            .filter((r) => r.url && r.title);
          if (cleaned.length > 0) webHits.push(...cleaned);
        }
      } catch {
        // fall through
      }
    }

    if (webHits.length === 0 && isSecretSet(env.SERPER_API_KEY)) {
      try {
        const res = await fetchWithTimeout(
          'https://google.serper.dev/search',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-API-KEY': env.SERPER_API_KEY.trim(),
            },
            body: JSON.stringify({ q: query, num: 5 }),
          },
          3500
        );
        if (res.ok) {
          const data = await res.json();
          if (data?.answerBox?.snippet && safeHttpUrl(data.answerBox.link)) {
            webHits.push({
              title: String(data.answerBox.title || query).slice(0, 120),
              url: safeHttpUrl(data.answerBox.link),
              snippet: String(data.answerBox.snippet).slice(0, 380),
            });
          }
          for (const r of (Array.isArray(data?.organic) ? data.organic : []).slice(0, 5)) {
            const url = safeHttpUrl(r?.link);
            const title = String(r?.title || '').trim().slice(0, 120);
            if (!url || !title) continue;
            webHits.push({
              title,
              url,
              snippet: String(r?.snippet || '').replace(/\s+/g, ' ').trim().slice(0, 380),
            });
          }
        }
      } catch {
        // fall through
      }
    }

    await Promise.all(structuredTasks);
    if (webHits.length > 0 || structuredResults.length > 0) {
      const combined = [...structuredResults, ...webHits];
      const seenCombined = new Set();
      return combined
        .filter((r) => {
          if (!r?.url || seenCombined.has(r.url)) return false;
          seenCombined.add(r.url);
          return true;
        })
        .slice(0, 6);
    }
  }

  // 2) Zero-key REAL LIVE internet lookups (run in parallel with short timeouts)
  const results = [...structuredResults];
  const tasks = [...structuredTasks];

  const wantTimeOnly = TIME_HINT_RE.test(query) && !wantWeather && !NEWS_HINT_RE.test(query);
  const wantNews =
    NEWS_HINT_RE.test(query) || (!wantWeather && !wantCurrency && !wantCrypto && !wantTimeOnly);

  // Structured weather/FX/crypto tasks were already started above.

  if (wantNews) {
    tasks.push(
      fetchLiveNewsRss(query, intent, cfLocation).then((items) => {
        results.push(...items);
      })
    );
  }

  // Also grab concise factual backup from DuckDuckGo + Wikipedia when not pure weather/fx/crypto
  if (!wantWeather && !wantCurrency && !wantCrypto) {
    tasks.push(
      (async () => {
        try {
          const res = await fetchWithTimeout(
            `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`,
            { headers: { 'User-Agent': 'AkuruAI/1.0 (+https://www.yachakaya.site)' } },
            2400
          );
          if (!res.ok) return;
          const data = await res.json();
          const absUrl = safeHttpUrl(data?.AbstractURL);
          if (data?.AbstractText && absUrl) {
            results.push({
              title: String(data.Heading || query).slice(0, 120),
              url: absUrl,
              snippet: String(data.AbstractText).replace(/\s+/g, ' ').trim().slice(0, 340),
            });
          }
        } catch {
          // ignore
        }
      })()
    );
    if (!NEWS_HINT_RE.test(query)) {
      tasks.push(
        (async () => {
          try {
            const res = await fetchWithTimeout(
              `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=2&utf8=1`,
              { headers: { 'User-Agent': 'AkuruAI/1.0 (+https://www.yachakaya.site)' } },
              2400
            );
            if (!res.ok) return;
            const data = await res.json();
            for (const item of Array.isArray(data?.query?.search) ? data.query.search : []) {
              const title = String(item?.title || '').trim();
              if (!title) continue;
              const url = `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/\s+/g, '_'))}`;
              const snippet = String(item?.snippet || '')
                .replace(/<[^>]+>/g, '')
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, 300);
              results.push({ title: `${title} — Wikipedia`, url, snippet });
            }
          } catch {
            // ignore
          }
        })()
      );
    }
  }

  await Promise.all(tasks);

  const seen = new Set();
  return results
    .filter((r) => {
      if (!r?.url || seen.has(r.url)) return false;
      seen.add(r.url);
      return true;
    })
    .slice(0, 5);
}

// ---------------------------------------------------------------------------
// Knowledge Base, Self-Learning D1 Cache & User Memory Helpers
// ---------------------------------------------------------------------------
let d1SchemaReady = false;

async function ensureD1Schema(env) {
  if (d1SchemaReady || !env?.AKURU_DB || typeof env.AKURU_DB.prepare !== 'function') return false;
  try {
    await env.AKURU_DB.prepare(
      'CREATE TABLE IF NOT EXISTS knowledge (id INTEGER PRIMARY KEY AUTOINCREMENT, topic TEXT UNIQUE, answer TEXT, source_url TEXT, score INTEGER DEFAULT 1, updated_at INTEGER)'
    ).run();
    await env.AKURU_DB.prepare(
      'CREATE TABLE IF NOT EXISTS style_examples (id INTEGER PRIMARY KEY AUTOINCREMENT, user_msg TEXT, bot_reply TEXT, tag TEXT, created_at INTEGER)'
    ).run();
    await env.AKURU_DB.prepare(
      'CREATE TABLE IF NOT EXISTS image_usage (user_key TEXT, day TEXT, count INTEGER DEFAULT 0, updated_at INTEGER, PRIMARY KEY (user_key, day))'
    ).run();
    d1SchemaReady = true;
    return true;
  } catch {
    return false;
  }
}

async function lookupStyleExamples(env) {
  const examples = [];

  // 1) Optional Cloudflare KV binding: AKURU_KB (key: "style_examples" JSON array of { user, assistant })
  if (env?.AKURU_KB && typeof env.AKURU_KB.get === 'function') {
    try {
      const kvRows = await env.AKURU_KB.get('style_examples', { type: 'json' });
      if (Array.isArray(kvRows)) {
        for (const row of kvRows.slice(0, 6)) {
          const u = typeof row?.user === 'string' ? row.user.trim().slice(0, 180) : '';
          const a = typeof row?.assistant === 'string' ? row.assistant.trim().slice(0, 260) : '';
          if (u && a) examples.push({ user: u, assistant: a });
        }
      }
    } catch {
      // Skip KV silently if unset
    }
  }

  // 2) Optional Cloudflare D1 table: style_examples (anonymized tone pairs)
  if (examples.length < 3 && env?.AKURU_DB && typeof env.AKURU_DB.prepare === 'function') {
    try {
      await ensureD1Schema(env);
      const res = await env.AKURU_DB.prepare(
        'SELECT user_msg, bot_reply FROM style_examples ORDER BY id DESC LIMIT 4'
      ).all();
      if (Array.isArray(res?.results)) {
        for (const row of res.results) {
          const u = typeof row?.user_msg === 'string' ? row.user_msg.trim().slice(0, 180) : '';
          const a = typeof row?.bot_reply === 'string' ? row.bot_reply.trim().slice(0, 260) : '';
          if (u && a) examples.push({ user: u, assistant: a });
        }
      }
    } catch {
      // Skip D1 silently if unavailable
    }
  }

  return examples.slice(0, 4);
}

async function saveLearnedKnowledge(env, query, searchResults) {
  if (!env?.AKURU_DB || !Array.isArray(searchResults) || searchResults.length === 0) return;
  try {
    const ready = await ensureD1Schema(env);
    if (!ready) return;
    const topic = String(query || '').trim().slice(0, 120);
    if (topic.length < 5) return;
    // Skip saving fast-changing live weather/crypto/FX values as permanent facts
    if (WEATHER_HINT_RE.test(topic) || CURRENCY_HINT_RE.test(topic) || CRYPTO_HINT_RE.test(topic)) {
      return;
    }
    const top = searchResults[0];
    const answer = `${top.title} — ${top.snippet}`.slice(0, 420);
    const sourceUrl = safeHttpUrl(top.url) || '';
    const now = Date.now();
    await env.AKURU_DB.prepare(
      `INSERT INTO knowledge (topic, answer, source_url, score, updated_at)
       VALUES (?, ?, ?, 1, ?)
       ON CONFLICT(topic) DO UPDATE SET answer = excluded.answer, source_url = excluded.source_url, updated_at = excluded.updated_at`
    )
      .bind(topic.toLowerCase(), answer, sourceUrl, now)
      .run();
  } catch {
    // Non-fatal background learning
  }
}

async function lookupKnowledge(env, rawQuery) {
  const lower = String(rawQuery || '').toLowerCase();
  const hits = [];

  // 1) Built-in verified facts
  for (const entry of AKURU_KB_ENTRIES) {
    if (entry.keywords.some((kw) => lower.includes(kw))) {
      hits.push(entry.fact);
    }
  }

  // 2) Optional Cloudflare KV namespace binding: AKURU_KB (key: "knowledge_facts" JSON array)
  if (env?.AKURU_KB && typeof env.AKURU_KB.get === 'function') {
    try {
      const kvRows = await env.AKURU_KB.get('knowledge_facts', { type: 'json' });
      if (Array.isArray(kvRows)) {
        for (const row of kvRows.slice(0, 40)) {
          const text = typeof row === 'string' ? row : row?.answer || row?.fact || '';
          const topic = typeof row === 'object' && row?.topic ? String(row.topic).toLowerCase() : '';
          if (text && (!topic || lower.includes(topic))) {
            hits.push(String(text).slice(0, 360));
          }
        }
      }
    } catch {
      // Skip KV silently if unset or empty
    }
  }

  // 3) Optional Cloudflare D1 SQLite self-learning database binding: AKURU_DB
  if (env?.AKURU_DB && typeof env.AKURU_DB.prepare === 'function') {
    try {
      await ensureD1Schema(env);
      const tokens = lower
        .replace(/[^a-z0-9\u0D80-\u0DFF\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3)
        .slice(0, 4);
      if (tokens.length > 0) {
        const where = tokens.map(() => '(LOWER(topic) LIKE ? OR LOWER(answer) LIKE ?)').join(' OR ');
        const params = tokens.flatMap((t) => [`%${t}%`, `%${t}%`]);
        const res = await env.AKURU_DB.prepare(
          `SELECT topic, answer FROM knowledge WHERE (${where}) AND score >= 0 ORDER BY score DESC, updated_at DESC LIMIT 4`
        )
          .bind(...params)
          .all();
        if (Array.isArray(res?.results)) {
          for (const row of res.results) {
            if (row?.answer) {
              hits.push(`${row.topic ? `${row.topic}: ` : ''}${String(row.answer).slice(0, 360)}`);
            }
          }
        }
      }
    } catch {
      // Skip D1 silently if unavailable
    }
  }

  return [...new Set(hits)].slice(0, 5);
}

function formatMemoryBlock(rawMemory) {
  if (!rawMemory || typeof rawMemory !== 'object') return '';
  const lines = [];
  const lang = rawMemory.preferredLanguage;
  if (lang === 'english') lines.push('- Preferred reply language: English.');
  else if (lang === 'sinhala') lines.push('- Preferred reply language: Sinhala Unicode (සිංහල).');
  else if (lang === 'singlish') lines.push('- Preferred reply language: Singlish (Sinhala written in English letters).');

  const style = rawMemory.answerStyle;
  if (style === 'concise') lines.push('- Preferred answer style: concise, brief, and to the point.');
  else if (style === 'detailed') lines.push('- Preferred answer style: detailed, clear, and step-by-step.');

  if (Array.isArray(rawMemory.notes)) {
    for (const item of rawMemory.notes.slice(0, 15)) {
      if (typeof item !== 'string') continue;
      const clean = item.replace(/\s+/g, ' ').trim().slice(0, 160);
      if (clean) lines.push(`- ${clean}`);
    }
  }

  if (lines.length === 0) return '';
  return `USER PREFERENCES & MEMORY (respect naturally when helpful, do not recite back robotically):\n${lines.join('\n')}`;
}

function buildSystemPrompt(
  searchResults,
  knowledgeFacts = [],
  memoryBlock = '',
  userLocation = null,
  isSosQuery = false,
  cfLocation = null,
  styleExamples = [],
  isDeepConversation = false
) {
  const today = new Date().toISOString().slice(0, 10);
  const timeLines = [`Today's date (UTC) is ${today}.`];
  const effectiveTz = userLocation?.timezone || cfLocation?.timezone || '';
  if (effectiveTz) {
    let liveLocal = userLocation?.localTime || '';
    try {
      liveLocal = new Intl.DateTimeFormat('en-CA', {
        timeZone: effectiveTz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
        timeZoneName: 'short',
      }).format(new Date());
    } catch {
      // keep client time string
    }
    if (liveLocal) {
      timeLines.push(`User's current local date & time: ${liveLocal} (timezone: ${effectiveTz}).`);
    }
  }
  if (userLocation?.hasCoords) {
    timeLines.push('User has shared browser location permission for accurate local weather, time, alerts, and SOS guidance.');
  } else if (cfLocation?.city || cfLocation?.countryCode) {
    const approx = [cfLocation.city, cfLocation.countryCode?.toUpperCase()].filter(Boolean).join(', ');
    timeLines.push(`Approximate visitor region: ${approx} (only use for local weather, time, or emergency queries).`);
  }

  const sections = [`${BASE_SYSTEM_PROMPT}\n${timeLines.join(' ')}`];

  sections.push(
    'SINHALA FLUENCY: When the user writes or speaks Sinhala or Singlish, reply in accurate, natural Sri Lankan Sinhala Unicode with correct spelling, pillam, hal kireema, and natural sentence structure (never stiff literal translation, broken conjuncts, or unrelated scripts). Use warm everyday spoken Sinhala for casual chats and voice calls (e.g., කොහොමද, පුළුවන්, හරි, ඔයාට). Only keep technical terms or brand names in English when Sri Lankans naturally use them.'
  );

  if (!isDeepConversation) {
    sections.push('SUGGESTION PACING: This is an early turn — skip <!--SUGGESTIONS:...--> completely unless the user asked a rich study, math, coding, or deep-dive question where 1–2 optional follow-ups genuinely help.');
  }

  if (Array.isArray(styleExamples) && styleExamples.length > 0) {
    sections.push(
      `CONVERSATION TONE EXAMPLES (match this warm, natural, human tone and phrasing — do NOT repeat the exact facts/answers verbatim):\n` +
        styleExamples
          .map((ex, i) => `Example ${i + 1}:\nUser: ${ex.user}\nAssistant: ${ex.assistant}`)
          .join('\n\n')
    );
  }

  if (isSosQuery) {
    sections.push(
      `SAFETY & EMERGENCY CONTEXT:\n${buildEmergencySosInfo(cfLocation?.countryCode, effectiveTz)}`
    );
  }

  if (memoryBlock) {
    sections.push(memoryBlock);
  }

  if (Array.isArray(knowledgeFacts) && knowledgeFacts.length > 0) {
    sections.push(
      `VERIFIED KNOWLEDGE BASE FACTS (use these accurately when relevant):\n` +
        knowledgeFacts.map((fact, i) => `• [${i + 1}] ${fact}`).join('\n')
    );
  }

  if (Array.isArray(searchResults) && searchResults.length > 0) {
    const formatted = searchResults
      .map((r, i) => `[${i + 1}] ${r.title}\nURL: ${r.url}\nSnippet: ${r.snippet}`)
      .join('\n\n');
    sections.push(
      `You HAVE live internet access via the LIVE WEB RESULTS fetched just now below. ` +
        `Answer the user directly and cleanly using these live results, include the exact numbers/dates/headlines/alerts, and cite source numbers like [1] (do NOT paste raw full URLs unless the user explicitly asked for links/URLs). ` +
        `DO NOT say you lack live internet access and DO NOT mention an old knowledge cutoff when live results are present. ` +
        `Never invent URLs or facts not supported by the snippets.\n\n` +
        `LIVE WEB RESULTS:\n${formatted}`
    );
  }

  return sections.join('\n\n');
}

// ---------------------------------------------------------------------------
// SSE Helpers
// ---------------------------------------------------------------------------
function normalizeSseStream(upstreamBody, parsePayload, sources) {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = '';

  const transformer = new TransformStream({
    start(controller) {
      if (Array.isArray(sources) && sources.length > 0) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ sources })}\n\n`));
      }
    },
    transform(chunk, controller) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const dataStr = trimmed.slice(5).trim();
        if (!dataStr || dataStr === '[DONE]') continue;
        try {
          const parsed = JSON.parse(dataStr);
          const delta = parsePayload(parsed);
          if (delta) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ response: delta })}\n\n`));
          }
        } catch {
          // ignore malformed SSE chunks
        }
      }
    },
    flush(controller) {
      if (buffer.trim().startsWith('data:')) {
        const dataStr = buffer.trim().slice(5).trim();
        if (dataStr && dataStr !== '[DONE]') {
          try {
            const parsed = JSON.parse(dataStr);
            const delta = parsePayload(parsed);
            if (delta) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ response: delta })}\n\n`));
            }
          } catch {
            // ignore
          }
        }
      }
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
    },
  });

  return upstreamBody.pipeThrough(transformer);
}

function prependSourcesToStream(upstreamBody, sources) {
  if (!Array.isArray(sources) || sources.length === 0) return upstreamBody;
  const encoder = new TextEncoder();
  const prefix = encoder.encode(`data: ${JSON.stringify({ sources })}\n\n`);
  const reader = upstreamBody.getReader();
  return new ReadableStream({
    start(controller) {
      controller.enqueue(prefix);
    },
    async pull(controller) {
      const { value, done } = await reader.read();
      if (done) {
        controller.close();
        return;
      }
      controller.enqueue(value);
    },
    cancel(reason) {
      reader.cancel(reason).catch(() => {});
    },
  });
}

function extractOpenAiDelta(obj) {
  const choice = obj?.choices?.[0];
  if (typeof choice?.delta?.content === 'string') return choice.delta.content;
  if (typeof choice?.message?.content === 'string') return choice.message.content;
  return '';
}

function extractGeminiText(obj) {
  const parts = obj?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  let out = '';
  for (const p of parts) {
    if (typeof p?.text === 'string' && !p?.thought) out += p.text;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Providers
// ---------------------------------------------------------------------------
async function callOpenAiCompatible({
  name,
  endpoint,
  apiKey,
  models,
  systemPrompt,
  messages,
  imageBase64,
  stream,
  sources,
  timeoutMs = 6500,
  maxTokens = 1280,
  extraHeaders = {},
}) {
  if (!isSecretSet(apiKey)) return null;

  const formattedMessages = [
    { role: 'system', content: systemPrompt },
    ...messages.map((m, idx) => {
      if (imageBase64 && idx === messages.length - 1 && m.role === 'user') {
        return {
          role: 'user',
          content: [
            { type: 'text', text: m.content },
            { type: 'image_url', image_url: { url: imageBase64 } },
          ],
        };
      }
      return m;
    }),
  ];

  let lastStatus = 'error';
  for (const model of models) {
    let res;
    try {
      res = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey.trim()}`,
            ...extraHeaders,
          },
          body: JSON.stringify({
            model,
            messages: formattedMessages,
            stream,
            temperature: 0.35,
            max_tokens: maxTokens,
          }),
        },
        timeoutMs
      );
    } catch (err) {
      lastStatus = err?.name === 'AbortError' ? 'timeout' : 'net';
      continue;
    }

    if (!res.ok) {
      lastStatus = String(res.status);
      if (res.status === 401 || res.status === 403 || res.status === 429) break;
      continue;
    }

    if (stream && res.body) {
      return {
        type: 'sse',
        model: name,
        stream: normalizeSseStream(res.body, extractOpenAiDelta, sources),
      };
    }

    const data = await res.json();
    const text = extractOpenAiDelta(data);
    if (text.trim()) {
      return { type: 'json', model: name, text };
    }
    lastStatus = 'empty';
  }

  throw new Error(lastStatus);
}

async function callGroq(env, opts) {
  const models = env.GROQ_MODEL?.trim()
    ? [env.GROQ_MODEL.trim()]
    : ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'];
  return callOpenAiCompatible({
    name: 'Groq',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    apiKey: env.GROQ_API_KEY,
    models,
    timeoutMs: 6500,
    ...opts,
  });
}

async function transcribeWithGroq(env, audioBase64, audioMimeType, language = '') {
  if (!isSecretSet(env.GROQ_API_KEY)) return '';
  try {
    const bytes = base64ToBytes(audioBase64);
    const mime = (String(audioMimeType || 'audio/mpeg').split(';')[0] || 'audio/mpeg').trim();
    const ext = mime.includes('wav')
      ? 'wav'
      : mime.includes('ogg')
        ? 'ogg'
        : mime.includes('webm')
          ? 'webm'
          : mime.includes('mp4') || mime.includes('m4a')
            ? 'm4a'
            : 'mp3';
    const form = new FormData();
    form.append('file', new Blob([bytes], { type: mime }), `audio.${ext}`);
    form.append('model', 'whisper-large-v3-turbo');
    form.append('temperature', '0');
    if (language) form.append('language', language);

    const res = await fetchWithTimeout(
      'https://api.groq.com/openai/v1/audio/transcriptions',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.GROQ_API_KEY.trim()}` },
        body: form,
      },
      7500
    );
    if (!res.ok) return '';
    const data = await res.json();
    return typeof data?.text === 'string' ? data.text.trim() : '';
  } catch {
    return '';
  }
}

async function transcribeWithDeepgram(env, audioBase64, audioMimeType, language = '') {
  if (!isSecretSet(env.DEEPGRAM_API_KEY)) return '';
  try {
    const bytes = base64ToBytes(audioBase64);
    const mime = (String(audioMimeType || 'audio/webm').split(';')[0] || 'audio/webm').trim();
    const params = new URLSearchParams({
      model: 'nova-3',
      smart_format: 'true',
      punctuate: 'true',
    });
    if (language) params.set('language', language);
    else params.set('detect_language', 'true');

    const res = await fetchWithTimeout(
      `https://api.deepgram.com/v1/listen?${params.toString()}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Token ${env.DEEPGRAM_API_KEY.trim()}`,
          'Content-Type': mime,
        },
        body: bytes,
      },
      6500
    );
    if (!res.ok) return '';
    const data = await res.json();
    const transcript =
      data?.results?.channels?.[0]?.alternatives?.[0]?.transcript || '';
    return typeof transcript === 'string' ? transcript.trim() : '';
  } catch {
    return '';
  }
}

async function transcribeWithGemini(env, audioBase64, audioMimeType, language = '') {
  const apiKey = env?.GEMINI_API_KEY?.trim();
  if (!apiKey) return '';
  const cleanB64 = stripDataUrlPrefix(audioBase64);
  const mime = (String(audioMimeType || 'audio/webm').split(';')[0] || 'audio/webm').trim();
  const prompt =
    language === 'si'
      ? 'Transcribe the exact spoken words verbatim in Sinhala Unicode (keep English words in English if spoken). Reply ONLY with the exact spoken words, nothing else.'
      : 'Transcribe the exact spoken words in this audio verbatim. Reply ONLY with the exact spoken words, nothing else.';
  try {
    const res = await fetchWithTimeout(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
          'User-Agent': 'aistudio-build',
        },
        body: JSON.stringify({
          model: 'gemini-3.5-transcribe',
          input: [
            { type: 'audio', data: cleanB64, mime_type: mime },
            { type: 'text', text: prompt },
          ],
          store: false,
        }),
      },
      8500
    );
    if (!res.ok) return '';
    const data = await res.json();
    let text = typeof data?.output_text === 'string' ? data.output_text.trim() : '';
    if (!text && Array.isArray(data?.steps)) {
      for (const step of data.steps) {
        if (step?.type !== 'model_output' || !Array.isArray(step.content)) continue;
        for (const block of step.content) {
          if (block?.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
            text = `${text} ${block.text.trim()}`.trim();
          }
        }
      }
    }
    return text.replace(/^["'`]+|["'`]+$/g, '').trim();
  } catch {
    return '';
  }
}

const blockedElevenLabsVoices = new Set();

async function synthesizeWithElevenLabs(env, text, voiceStyle = 'female', diag = null) {
  if (!isSecretSet(env.ELEVENLABS_API_KEY)) return null;
  const isMale = voiceStyle === 'male' || voiceStyle === 'clear';
  const defaultVoice = isMale ? 'JBFqnCBsd6RMkjVDRZzb' : 'EXAVITQu4vr4xnSDxMaL'; // George / Sarah (premade)
  const scopedId = isMale
    ? env?.ELEVENLABS_MALE_VOICE_ID?.trim()
    : env?.ELEVENLABS_FEMALE_VOICE_ID?.trim();
  const primaryVoice = scopedId || env?.ELEVENLABS_VOICE_ID?.trim() || defaultVoice;
  const candidates =
    primaryVoice === defaultVoice || blockedElevenLabsVoices.has(primaryVoice)
      ? [defaultVoice]
      : [primaryVoice, defaultVoice];

  for (let i = 0; i < candidates.length; i++) {
    const voiceId = candidates[i];
    try {
      const res = await fetchWithTimeout(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'xi-api-key': env.ELEVENLABS_API_KEY.trim(),
            Accept: 'audio/mpeg',
          },
          body: JSON.stringify({
            text,
            model_id: 'eleven_flash_v2_5',
            voice_settings: {
              stability: 0.45,
              similarity_boost: 0.78,
            },
          }),
        },
        6500
      );
      if (res.ok && res.body) {
        return { body: res.body, contentType: 'audio/mpeg', engine: 'elevenlabs' };
      }
      if (diag) diag.push(`el:${res.status}`);
      if (res.status === 401 || res.status === 429) return null;
      if (res.status === 402 || res.status === 404) {
        if (voiceId !== defaultVoice) blockedElevenLabsVoices.add(voiceId);
      } else if (res.status !== 400) {
        return null;
      }
    } catch {
      if (diag) diag.push('el:err');
      return null;
    }
  }
  return null;
}

async function synthesizeWithDeepgram(env, text, voiceStyle = 'female') {
  if (!isSecretSet(env.DEEPGRAM_API_KEY)) return null;
  const isMale = voiceStyle === 'male' || voiceStyle === 'clear';
  const model = isMale ? 'aura-2-apollo-en' : 'aura-2-asteria-en';
  try {
    const res = await fetchWithTimeout(
      `https://api.deepgram.com/v1/speak?model=${encodeURIComponent(model)}&encoding=mp3`,
      {
        method: 'POST',
        headers: {
          Authorization: `Token ${env.DEEPGRAM_API_KEY.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text }),
      },
      7500
    );
    if (!res.ok || !res.body) return null;
    return { body: res.body, contentType: 'audio/mpeg', engine: 'deepgram' };
  } catch {
    return null;
  }
}

async function synthesizeWithGroqOrpheus(env, text, voiceStyle = 'female') {
  if (!isSecretSet(env.GROQ_API_KEY)) return null;
  const isMale = voiceStyle === 'male' || voiceStyle === 'clear';
  const voice = isMale ? 'troy' : 'hannah';
  try {
    const res = await fetchWithTimeout(
      'https://api.groq.com/openai/v1/audio/speech',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.GROQ_API_KEY.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'canopylabs/orpheus-v1-english',
          voice,
          input: text.slice(0, 600),
          response_format: 'wav',
        }),
      },
      7500
    );
    if (!res.ok || !res.body) return null;
    return { body: res.body, contentType: 'audio/wav', engine: 'groq-orpheus' };
  } catch {
    return null;
  }
}

function extractAudioFromGeminiInteractions(data) {
  if (data?.output_audio?.data) {
    return {
      data: data.output_audio.data,
      mimeType: data.output_audio.mime_type || 'audio/wav',
    };
  }
  if (Array.isArray(data?.steps)) {
    for (const step of data.steps) {
      if (step?.type !== 'model_output' || !Array.isArray(step.content)) continue;
      for (const block of step.content) {
        if (block?.type === 'audio' && block.data) {
          return {
            data: block.data,
            mimeType: block.mime_type || 'audio/wav',
          };
        }
      }
    }
  }
  if (Array.isArray(data?.outputs)) {
    for (const out of data.outputs) {
      if (out?.type === 'audio' && out.data) {
        return {
          data: out.data,
          mimeType: out.mime_type || 'audio/wav',
        };
      }
    }
  }
  return null;
}

async function synthesizeWithGeminiTts(env, text, lang = 'en-US', voiceStyle = 'female', diag = null) {
  const apiKey = env?.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  const isMale = voiceStyle === 'male' || voiceStyle === 'clear';
  const voice = isMale ? 'Puck' : 'Kore';
  const isSi = lang === 'si-LK';
  const attempts = [
    {
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: text.slice(0, 900),
          annotations: [
            {
              type: 'speech_metadata',
              style: isSi
                ? 'Natural everyday Sri Lankan Sinhala speaker, warm and clear'
                : 'Warm, natural, friendly conversational tone',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [{ language: isSi ? 'si-LK' : 'en-US', voice }],
      },
      store: false,
    },
    {
      model: 'gemini-3.8-flash-lite-tts',
      input: text.slice(0, 900),
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [{ voice }],
      },
      store: false,
    },
  ];

  for (const payload of attempts) {
    try {
      const res = await fetchWithTimeout(
        'https://generativelanguage.googleapis.com/v1beta/interactions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
            'User-Agent': 'aistudio-build',
          },
          body: JSON.stringify(payload),
        },
        9500
      );
      if (!res.ok) {
        if (diag) diag.push(`gem:${res.status}`);
        if (res.status === 401 || res.status === 403 || res.status === 429) return null;
        continue;
      }
      const data = await res.json();
      const audioObj = extractAudioFromGeminiInteractions(data);
      if (audioObj?.data) {
        return {
          body: base64ToUint8Array(audioObj.data),
          contentType: audioObj.mimeType,
          engine: 'gemini-tts',
        };
      }
      if (diag) diag.push('gem:empty');
    } catch {
      if (diag) diag.push('gem:err');
    }
  }
  return null;
}

async function synthesizeWithCloudflareTts(env, text, isEnglish = true, voiceStyle = 'female') {
  if (!env?.AI || typeof env.AI.run !== 'function') return null;

  if (isEnglish) {
    try {
      const isMale = voiceStyle === 'male' || voiceStyle === 'clear';
      const speaker = isMale ? 'orion' : 'asteria';
      const auraRes = await env.AI.run('@cf/deepgram/aura-1', {
        text: text.slice(0, 700),
        speaker,
      });
      if (auraRes instanceof ReadableStream) {
        return { body: auraRes, contentType: 'audio/mpeg', engine: 'cf-aura' };
      }
      if (auraRes instanceof Uint8Array || auraRes instanceof ArrayBuffer) {
        return { body: auraRes, contentType: 'audio/mpeg', engine: 'cf-aura' };
      }
    } catch {
      // Fall through to MeloTTS
    }
  }

  try {
    const meloRes = await env.AI.run('@cf/myshell-ai/melotts', {
      prompt: text.slice(0, 700),
      lang: 'en',
    });
    if (meloRes instanceof ReadableStream) {
      return { body: meloRes, contentType: 'audio/mpeg', engine: 'cf-melo' };
    }
    if (typeof meloRes?.audio === 'string' && meloRes.audio.length > 100) {
      return {
        body: base64ToUint8Array(meloRes.audio),
        contentType: 'audio/mpeg',
        engine: 'cf-melo',
      };
    }
    if (meloRes instanceof Uint8Array || meloRes instanceof ArrayBuffer) {
      return { body: meloRes, contentType: 'audio/mpeg', engine: 'cf-melo' };
    }
  } catch {
    // ignore
  }
  return null;
}

async function callNvidia(env, opts) {
  const models = env.NVIDIA_MODEL?.trim()
    ? [env.NVIDIA_MODEL.trim()]
    : ['deepseek-ai/deepseek-v4.1-flash', 'nvidia/nemotron-3-ultra-550b-a55b'];
  return callOpenAiCompatible({
    name: 'NVIDIA NIM',
    endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions',
    apiKey: env.NVIDIA_API_KEY,
    models,
    timeoutMs: 6500,
    ...opts,
  });
}

async function callOpenRouter(env, opts) {
  const models = env.OPENROUTER_MODEL?.trim()
    ? [env.OPENROUTER_MODEL.trim()]
    : ['openrouter/free'];
  return callOpenAiCompatible({
    name: 'OpenRouter',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    apiKey: env.OPENROUTER_API_KEY,
    models,
    timeoutMs: 7500,
    extraHeaders: {
      'HTTP-Referer': 'https://www.yachakaya.site',
      'X-Title': 'Akuru AI',
    },
    ...opts,
  });
}

async function callMistral(env, opts) {
  const models = env.MISTRAL_MODEL?.trim()
    ? [env.MISTRAL_MODEL.trim()]
    : ['mistral-small-latest'];
  return callOpenAiCompatible({
    name: 'Mistral',
    endpoint: 'https://api.mistral.ai/v1/chat/completions',
    apiKey: env.MISTRAL_API_KEY,
    models,
    timeoutMs: 6500,
    ...opts,
  });
}

async function callGemini(
  env,
  { systemPrompt, messages, imageBase64, audioBase64, audioMimeType, stream, sources }
) {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const modelCandidates = env.GEMINI_MODEL?.trim()
    ? [env.GEMINI_MODEL.trim()]
    : ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-flash-latest'];

  const contents = messages.map((m, idx) => {
    const parts = [{ text: m.content }];
    const isLast = idx === messages.length - 1;
    if (isLast && m.role === 'user') {
      if (imageBase64) {
        parts.unshift({
          inline_data: {
            mime_type: parseDataUrlMime(imageBase64, 'image/jpeg'),
            data: stripDataUrlPrefix(imageBase64),
          },
        });
      }
      if (audioBase64) {
        const cleanAudioMime =
          (String(audioMimeType || 'audio/mpeg').split(';')[0] || 'audio/mpeg').trim();
        parts.unshift({
          inline_data: {
            mime_type: cleanAudioMime,
            data: stripDataUrlPrefix(audioBase64),
          },
        });
      }
    }
    return { role: m.role === 'assistant' ? 'model' : 'user', parts };
  });

  const payload = {
    system_instruction: { parts: [{ text: systemPrompt }] },
    contents,
    generationConfig: {
      temperature: 0.35,
      maxOutputTokens: 1536,
    },
  };

  let lastStatus = 'error';
  for (const model of modelCandidates) {
    const endpoint = stream
      ? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`
      : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    let res;
    try {
      res = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(payload),
        },
        5500
      );
    } catch (err) {
      lastStatus = err?.name === 'AbortError' ? 'timeout' : 'net';
      continue;
    }

    if (!res.ok) {
      lastStatus = String(res.status);
      if (res.status === 401 || res.status === 403 || res.status === 429) break;
      continue;
    }

    if (stream && res.body) {
      return {
        type: 'sse',
        model: 'Gemini',
        stream: normalizeSseStream(res.body, extractGeminiText, sources),
      };
    }

    const data = await res.json();
    const text = extractGeminiText(data);
    if (text.trim()) {
      return { type: 'json', model: 'Gemini', text };
    }
    lastStatus = 'empty';
  }

  throw new Error(lastStatus);
}

async function callCloudflareAi(
  env,
  { cfModel, systemPrompt, messages, imageBase64, audioBase64, stream, sources }
) {
  if (!env?.AI) return null;

  const model = CF_ALLOWED_MODELS.has(cfModel) ? cfModel : CF_DEFAULT_MODEL;
  const latestPrompt = messages[messages.length - 1].content;

  if (imageBase64) {
    const imageBytes = base64ToBytes(imageBase64);
    try {
      const visionResult = await env.AI.run(CF_VISION_MODEL, {
        prompt: latestPrompt || 'Describe what you see in this image clearly.',
        image: [...imageBytes],
        max_tokens: 768,
      });
      const text = visionResult?.response || visionResult?.description || '';
      return { type: 'json', model: 'Akuru AI', text: text || 'I could not read this image.' };
    } catch (visionErr) {
      const msg = String(visionErr?.message || visionErr || '');
      if (msg.toLowerCase().includes('agree')) {
        await env.AI.run(CF_VISION_MODEL, { prompt: 'agree' });
        const retry = await env.AI.run(CF_VISION_MODEL, {
          prompt: latestPrompt || 'Describe what you see in this image clearly.',
          image: [...imageBytes],
          max_tokens: 768,
        });
        return {
          type: 'json',
          model: 'Akuru AI',
          text: retry?.response || retry?.description || 'I could not read this image.',
        };
      }
      throw visionErr;
    }
  }

  if (audioBase64) {
    const audioBytes = base64ToBytes(audioBase64);
    let transcript = '';
    try {
      const res = await env.AI.run(CF_AUDIO_PRIMARY, { audio: stripDataUrlPrefix(audioBase64) });
      transcript = typeof res?.text === 'string' ? res.text.trim() : '';
    } catch {
      const fallback = await env.AI.run(CF_AUDIO_FALLBACK, { audio: [...audioBytes] });
      transcript = typeof fallback?.text === 'string' ? fallback.text.trim() : '';
    }

    if (!transcript) {
      return {
        type: 'json',
        model: 'Akuru AI',
        text: 'I couldn’t detect clear speech in that audio clip.',
      };
    }

    const answer = await env.AI.run(model, {
      messages: [
        { role: 'system', content: systemPrompt },
        ...messages.slice(0, -1),
        {
          role: 'user',
          content: `The user attached an audio recording. Transcript:\n\n"${transcript}"\n\nUser request: ${latestPrompt}`,
        },
      ],
      stream: false,
      max_tokens: 1024,
      temperature: 0.3,
    });
    const replyText = typeof answer?.response === 'string' ? answer.response.trim() : '';
    return {
      type: 'json',
      model: 'Akuru AI',
      text: `**Transcript:**\n> ${transcript}\n\n${replyText}`,
    };
  }

  const aiResult = await env.AI.run(model, {
    messages: [{ role: 'system', content: systemPrompt }, ...messages],
    stream,
    max_tokens: 1024,
    temperature: 0.3,
  });

  if (stream && aiResult instanceof ReadableStream) {
    return {
      type: 'sse',
      model: 'Akuru AI',
      stream: prependSourcesToStream(aiResult, sources),
    };
  }

  const cfText = typeof aiResult?.response === 'string' ? aiResult.response.trim() : '';
  if (!cfText) {
    throw new Error('empty');
  }
  return {
    type: 'json',
    model: 'Akuru AI',
    text: cfText,
  };
}

// ---------------------------------------------------------------------------
// Gemini Image Generation & Per-User Daily Quota Helpers
// ---------------------------------------------------------------------------
const IMAGE_ALLOWED_RATIOS = new Set(['1:1', '16:9', '9:16', '4:3', '3:4']);
const imageUsageFallbackMap = new Map();

function getImageDailyLimit(env) {
  const raw = Number(env?.IMAGE_DAILY_LIMIT);
  if (Number.isFinite(raw) && raw >= 1 && raw <= 50) {
    return Math.floor(raw);
  }
  return 5;
}

function getUtcDayKey() {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD
}

function getNextUtcResetIso() {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  return next.toISOString();
}

async function sha256Hex(text) {
  const data = new TextEncoder().encode(String(text || ''));
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

async function resolveImageUserKey(request, rawUserId, rawClientId) {
  const cleanUserId = typeof rawUserId === 'string' ? rawUserId.trim().slice(0, 128) : '';
  const cleanClientId = typeof rawClientId === 'string' ? rawClientId.trim().slice(0, 80) : '';
  const ip = (request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || '').trim();
  const seed = cleanUserId
    ? `u:${cleanUserId}`
    : cleanClientId
      ? `c:${cleanClientId}:${ip.split(',')[0].trim()}`
      : `ip:${ip.split(',')[0].trim() || 'anon'}`;
  const hash = await sha256Hex(seed);
  return hash.slice(0, 32);
}

async function getImageUsageCount(env, userKey, day) {
  if (env?.AKURU_DB && typeof env.AKURU_DB.prepare === 'function') {
    try {
      const ready = await ensureD1Schema(env);
      if (ready) {
        const row = await env.AKURU_DB.prepare(
          'SELECT count FROM image_usage WHERE user_key = ? AND day = ?'
        )
          .bind(userKey, day)
          .first();
        return { count: Number(row?.count || 0), tracking: 'db' };
      }
    } catch {
      // Fall back to in-memory counter below
    }
  }
  const mapKey = `${day}:${userKey}`;
  return { count: Number(imageUsageFallbackMap.get(mapKey) || 0), tracking: 'memory' };
}

async function incrementImageUsageCount(env, userKey, day) {
  const now = Date.now();
  if (env?.AKURU_DB && typeof env.AKURU_DB.prepare === 'function') {
    try {
      const ready = await ensureD1Schema(env);
      if (ready) {
        await env.AKURU_DB.prepare(
          `INSERT INTO image_usage (user_key, day, count, updated_at)
           VALUES (?, ?, 1, ?)
           ON CONFLICT(user_key, day) DO UPDATE SET count = count + 1, updated_at = excluded.updated_at`
        )
          .bind(userKey, day, now)
          .run();
        const row = await env.AKURU_DB.prepare(
          'SELECT count FROM image_usage WHERE user_key = ? AND day = ?'
        )
          .bind(userKey, day)
          .first();
        return Number(row?.count || 1);
      }
    } catch {
      // Fall back to in-memory counter below
    }
  }
  const mapKey = `${day}:${userKey}`;
  const next = Number(imageUsageFallbackMap.get(mapKey) || 0) + 1;
  imageUsageFallbackMap.set(mapKey, next);
  if (imageUsageFallbackMap.size > 2000) {
    const prefix = `${day}:`;
    for (const k of imageUsageFallbackMap.keys()) {
      if (!k.startsWith(prefix)) imageUsageFallbackMap.delete(k);
    }
  }
  return next;
}

function extractImageFromGeminiInteractions(data) {
  if (data?.output_image?.data) {
    return {
      data: data.output_image.data,
      mimeType: data.output_image.mime_type || 'image/png',
    };
  }
  if (Array.isArray(data?.steps)) {
    for (const step of data.steps) {
      if (step?.type !== 'model_output' || !Array.isArray(step.content)) continue;
      for (const block of step.content) {
        if (block?.type === 'image' && block.data) {
          return {
            data: block.data,
            mimeType: block.mime_type || 'image/png',
          };
        }
      }
    }
  }
  if (Array.isArray(data?.outputs)) {
    for (const out of data.outputs) {
      if (out?.type === 'image' && out.data) {
        return {
          data: out.data,
          mimeType: out.mime_type || 'image/png',
        };
      }
    }
  }
  return null;
}

function extractImageFromGenerateContent(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return null;
  for (const part of parts) {
    const inline = part?.inlineData || part?.inline_data;
    if (inline?.data) {
      return {
        data: inline.data,
        mimeType: inline.mimeType || inline.mime_type || 'image/png',
      };
    }
  }
  return null;
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function getCfImageDimensions(aspectRatio) {
  switch (aspectRatio) {
    case '16:9':
      return { width: 1024, height: 576 };
    case '9:16':
      return { width: 576, height: 1024 };
    case '4:3':
      return { width: 1024, height: 768 };
    case '3:4':
      return { width: 768, height: 1024 };
    default:
      return { width: 1024, height: 1024 };
  }
}

function parseImageDataUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(trimmed);
  if (!match) return null;
  // Cap payload at ~3.5 MB base64 (~2.6 MB binary) to stay fast on Workers
  if (match[2].length > 3_500_000) return null;
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  return { mimeType, base64: match[2] };
}

function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function readCfAiImageResponse(res) {
  if (!res) return null;
  if (res instanceof ReadableStream) {
    const buf = await new Response(res).arrayBuffer();
    if (buf.byteLength > 100) {
      return { data: bytesToBase64(new Uint8Array(buf)), mimeType: 'image/png' };
    }
  } else if (res instanceof Uint8Array || res instanceof ArrayBuffer) {
    const u8 = res instanceof Uint8Array ? res : new Uint8Array(res);
    if (u8.byteLength > 100) {
      return { data: bytesToBase64(u8), mimeType: 'image/png' };
    }
  } else if (typeof res?.image === 'string' && res.image.length > 100) {
    return { data: res.image, mimeType: 'image/png' };
  }
  return null;
}

async function generateImageWithCloudflareAi(
  env,
  { prompt, aspectRatio, quality, sourceImage, maskImage, mode }
) {
  if (!env?.AI || typeof env.AI.run !== 'function') {
    return { image: null, error: 'env.AI binding missing' };
  }

  const { width, height } = getCfImageDimensions(aspectRatio);
  const isHigh = quality === 'high';
  const styledPrompt = isHigh
    ? `${prompt}, highly detailed, sharp focus, studio quality lighting`
    : prompt;
  let lastError = '';

  // 0A) Resize with mask: true outpainting via SD v1.5 Inpainting (black=keep original, white=extend)
  if (sourceImage?.base64 && maskImage?.base64) {
    const imgBytes = Array.from(base64ToUint8Array(sourceImage.base64));
    const maskBytes = Array.from(base64ToUint8Array(maskImage.base64));
    const inpaintAttempts = [
      {
        prompt: `${styledPrompt}, seamless wide natural scenery continuation, sharp focus, matching lighting`,
        image: imgBytes,
        mask: maskBytes,
        strength: 0.98,
        num_steps: isHigh ? 20 : 16,
      },
      {
        prompt: `${styledPrompt}, seamless wide natural scenery continuation, sharp focus, matching lighting`,
        image_b64: sourceImage.base64,
        mask_b64: maskImage.base64,
        strength: 0.98,
        num_steps: isHigh ? 20 : 16,
      },
    ];
    for (const payload of inpaintAttempts) {
      try {
        const res = await env.AI.run('@cf/runwayml/stable-diffusion-v1-5-inpainting', payload);
        const parsed = await readCfAiImageResponse(res);
        if (parsed) return { image: parsed, error: '' };
      } catch (e) {
        lastError = `inpaint:${String(e?.message || e).slice(0, 140)}`;
      }
    }
  }

  // 0B) Source image preservation via SD v1.5 img2img (try image_b64 first, then byte array)
  if (sourceImage?.base64) {
    const imgBytes = Array.from(base64ToUint8Array(sourceImage.base64));
    const strength = mode === 'resize' ? 0.32 : mode === 'edit' ? 0.56 : 0.65;
    const img2imgAttempts = [
      {
        prompt: styledPrompt,
        image_b64: sourceImage.base64,
        strength,
        num_steps: isHigh ? 20 : 14,
      },
      {
        prompt: styledPrompt,
        image: imgBytes,
        strength,
        num_steps: isHigh ? 20 : 14,
      },
    ];
    for (const payload of img2imgAttempts) {
      try {
        const img2imgRes = await env.AI.run('@cf/runwayml/stable-diffusion-v1-5-img2img', payload);
        const parsed = await readCfAiImageResponse(img2imgRes);
        if (parsed) return { image: parsed, error: '' };
      } catch (e) {
        lastError = `img2img:${String(e?.message || e).slice(0, 140)}`;
      }
    }
    if (mode === 'resize' || mode === 'edit') {
      return { image: null, error: lastError || 'img2img returned empty' };
    }
  }

  const trySdxl = async () => {
    const sdModels = [
      '@cf/bytedance/stable-diffusion-xl-lightning',
      '@cf/stabilityai/stable-diffusion-xl-base-1.0',
    ];
    for (const model of sdModels) {
      try {
        const sdRes = await env.AI.run(model, {
          prompt: styledPrompt,
          width,
          height,
          num_steps: model.includes('lightning') ? (isHigh ? 8 : 4) : isHigh ? 20 : 12,
        });
        const parsed = await readCfAiImageResponse(sdRes);
        if (parsed) return { image: parsed, error: '' };
      } catch (e) {
        lastError = `sdxl:${String(e?.message || e).slice(0, 140)}`;
      }
    }
    return null;
  };

  const tryFlux = async () => {
    for (const payload of [
      { prompt: styledPrompt, steps: isHigh ? 8 : 4 },
      { prompt: styledPrompt },
    ]) {
      try {
        const fluxRes = await env.AI.run('@cf/black-forest-labs/flux-1-schnell', payload);
        if (typeof fluxRes?.image === 'string' && fluxRes.image.length > 100) {
          return { image: { data: fluxRes.image, mimeType: 'image/jpeg' }, error: '' };
        }
      } catch (e) {
        lastError = `flux:${String(e?.message || e).slice(0, 140)}`;
      }
    }
    return null;
  };

  // FLUX.1 Schnell always outputs 1024x1024 squares, so for non-square ratios run SDXL FIRST!
  if (aspectRatio !== '1:1') {
    const sdResult = await trySdxl();
    if (sdResult) return sdResult;
    const fluxResult = await tryFlux();
    if (fluxResult) return fluxResult;
  } else {
    const fluxResult = await tryFlux();
    if (fluxResult) return fluxResult;
    const sdResult = await trySdxl();
    if (sdResult) return sdResult;
  }

  return { image: null, error: lastError || 'all CF image models failed' };
}

async function generateImageWithGemini(
  env,
  { prompt, aspectRatio, quality, sourceImage, outpaintCanvas, maskImage, mode }
) {
  const apiKey = env?.GEMINI_API_KEY?.trim();
  const hasCfAi = Boolean(env?.AI && typeof env.AI.run === 'function');
  if (!apiKey && !hasCfAi) {
    throw new Error('IMAGE_NOT_CONFIGURED');
  }

  const ratio = IMAGE_ALLOWED_RATIOS.has(aspectRatio) ? aspectRatio : '1:1';
  const isHigh = quality === 'high';
  const hasSource = Boolean(sourceImage?.base64);
  let sawRateLimit = false;

  if (apiKey) {
    const promptPrefix = hasSource
      ? mode === 'resize'
        ? `Outpaint and originally reimagine the newly extended areas so this image naturally fills the entire ${ratio} frame. Keep the original subject, faces, text, perspective, and lighting faithful, while seamlessly generating brand-new sharp matching scenery, environment, textures, and background details extending outward. NEVER add blurred backgrounds, mirrored edges, duplicated image copies, letterboxing, borders, or solid-color bars. Scene description: `
        : mode === 'edit'
          ? 'Keep the main image faithful and apply only the requested edits: '
          : 'Re-imagine a fresh refined variation based on this reference image: '
      : isHigh
        ? 'Create a highly detailed, crisp, studio-quality image: '
        : 'Create a clean, well-composed image: ';

    const interactionModels = env?.GEMINI_IMAGE_MODEL?.trim()
      ? [env.GEMINI_IMAGE_MODEL.trim()]
      : isHigh
        ? ['gemini-nano-banana-3', 'gemini-3-pro-image', 'gemini-3.1-flash-lite-image']
        : ['gemini-3.1-flash-lite-image', 'gemini-nano-banana-3'];

    // 1) Primary: Gemini Interactions REST endpoint (native aspect_ratio outpainting with clean source image!)
    for (const model of interactionModels) {
      try {
        const responseFormat = {
          type: 'image',
          aspect_ratio: ratio,
          ...(isHigh && model !== 'gemini-3.1-flash-lite-image' ? { image_size: '2K' } : {}),
        };
        const inputPayload = hasSource
          ? [
              {
                type: 'image',
                data: sourceImage.base64,
                mime_type: sourceImage.mimeType,
              },
              {
                type: 'text',
                text: `${promptPrefix}${prompt}`,
              },
            ]
          : `${promptPrefix}${prompt}`;
        const res = await fetchWithTimeout(
          'https://generativelanguage.googleapis.com/v1beta/interactions',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
              'User-Agent': 'aistudio-build',
            },
            body: JSON.stringify({
              model,
              input: inputPayload,
              response_format: responseFormat,
              store: false,
            }),
          },
          25000
        );
        if (res.ok) {
          const json = await res.json();
          const img = extractImageFromGeminiInteractions(json);
          if (img?.data) return img;
        } else if (res.status === 429) {
          sawRateLimit = true;
        }
      } catch {
        // Try next image model / endpoint fallback
      }
    }

    // 2) Secondary fallback: Gemini generateContent multimodal editing/generation
    const contentModels = ['gemini-2.5-flash-image', 'gemini-2.0-flash-exp-image-generation'];
    for (const model of contentModels) {
      try {
        const parts = hasSource
          ? [
              {
                inlineData: {
                  mimeType: sourceImage.mimeType,
                  data: sourceImage.base64,
                },
              },
              { text: `${promptPrefix}${prompt}` },
            ]
          : [{ text: `${promptPrefix}${prompt}` }];
        const res = await fetchWithTimeout(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            body: JSON.stringify({
              contents: [{ role: 'user', parts }],
              generationConfig: {
                responseModalities: ['IMAGE', 'TEXT'],
                imageConfig: { aspectRatio: ratio },
              },
            }),
          },
          25000
        );
        if (res.ok) {
          const json = await res.json();
          const img = extractImageFromGenerateContent(json);
          if (img?.data) return img;
        } else if (res.status === 429) {
          sawRateLimit = true;
        }
      } catch {
        // Try next model fallback
      }
    }
  }

  // 3) Free Cloudflare Workers AI fallback (clean neutral outpaintCanvas + mask for resize)
  let cfError = '';
  if (hasCfAi) {
    const cfResult = await generateImageWithCloudflareAi(env, {
      prompt,
      aspectRatio: ratio,
      quality,
      sourceImage: mode === 'resize' && outpaintCanvas?.base64 ? outpaintCanvas : sourceImage,
      maskImage,
      mode,
    });
    if (cfResult?.image?.data) return cfResult.image;
    cfError = cfResult?.error || '';
  }

  if (sawRateLimit && !cfError) {
    throw new Error('UPSTREAM_RATE_LIMIT');
  }
  const err = new Error(sawRateLimit ? 'UPSTREAM_RATE_LIMIT' : 'IMAGE_GENERATION_FAILED');
  err.debug = `${sawRateLimit ? 'gemini:429;' : ''}${cfError}`.slice(0, 240);
  throw err;
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    // Per-user daily image quota check (GET /image-quota)
    if (request.method === 'GET' && url.pathname === '/image-quota') {
      if (origin && !isAllowedOrigin(origin)) {
        return jsonResponse({ error: 'Origin not allowed.' }, 403, origin);
      }
      const limit = getImageDailyLimit(env);
      const day = getUtcDayKey();
      const userKey = await resolveImageUserKey(
        request,
        url.searchParams.get('userId') || '',
        url.searchParams.get('clientId') || ''
      );
      const { count: used, tracking } = await getImageUsageCount(env, userKey, day);
      return jsonResponse(
        {
          limit,
          used,
          remaining: Math.max(0, limit - used),
          resetsAt: getNextUtcResetIso(),
          enabled: Boolean(isSecretSet(env?.GEMINI_API_KEY) || env?.AI),
          tracking,
        },
        200,
        origin
      );
    }

    // Friendly health check when opened directly in a browser or Cloudflare preview
    if (request.method === 'GET' || request.method === 'HEAD') {
      const configuredAiCount =
        [
          env?.GROQ_API_KEY,
          env?.NVIDIA_API_KEY,
          env?.OPENROUTER_API_KEY,
          env?.GEMINI_API_KEY,
          env?.MISTRAL_API_KEY,
        ].filter(isSecretSet).length + (env?.AI ? 1 : 0);
      const body = {
        status: 'ok',
        service: 'Akuru AI',
        liveWeb: true,
        enhancedSearch: Boolean(isSecretSet(env?.TAVILY_API_KEY) || isSecretSet(env?.SERPER_API_KEY)),
        configuredAiCount,
        selfLearningDb: Boolean(env?.AKURU_DB),
        imageGeneration: Boolean(isSecretSet(env?.GEMINI_API_KEY) || env?.AI),
        imageApiVersion: 3,
        imageEngines: {
          gemini: Boolean(isSecretSet(env?.GEMINI_API_KEY)),
          cloudflareAi: Boolean(env?.AI),
        },
        voiceEngines: {
          stt: {
            deepgram: Boolean(isSecretSet(env?.DEEPGRAM_API_KEY)),
            groq: Boolean(isSecretSet(env?.GROQ_API_KEY)),
            gemini: Boolean(isSecretSet(env?.GEMINI_API_KEY)),
            cloudflareAi: Boolean(env?.AI),
          },
          tts: {
            elevenlabs: Boolean(isSecretSet(env?.ELEVENLABS_API_KEY)),
            deepgram: Boolean(isSecretSet(env?.DEEPGRAM_API_KEY)),
            groqOrpheus: Boolean(isSecretSet(env?.GROQ_API_KEY)),
            gemini: Boolean(isSecretSet(env?.GEMINI_API_KEY)),
            cloudflareAi: Boolean(env?.AI),
          },
        },
        imageDailyLimit: getImageDailyLimit(env),
        message: 'Akuru AI Worker is live. Send chat messages via POST.',
      };
      if (request.method === 'HEAD') {
        return new Response(null, { status: 200, headers: corsHeaders(origin) });
      }
      return jsonResponse(body, 200, origin, 'Akuru AI');
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, origin);
    }

    if (origin && !isAllowedOrigin(origin)) {
      return jsonResponse({ error: 'Origin not allowed.' }, 403, origin);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON request body.' }, 400, origin);
    }

    // Gemini image generation endpoint with per-user daily limits (POST /generate-image)
    if (url.pathname === '/generate-image') {
      if (!isSecretSet(env?.GEMINI_API_KEY) && !env?.AI) {
        return jsonResponse(
          { error: 'Image generation is not configured yet on the server.' },
          503,
          origin
        );
      }

      const prompt = typeof body?.prompt === 'string' ? body.prompt.trim().slice(0, 1000) : '';
      if (prompt.length < 3) {
        return jsonResponse(
          { error: 'Please enter a short description of the image you want to create.' },
          400,
          origin
        );
      }

      const aspectRatio = IMAGE_ALLOWED_RATIOS.has(body?.aspectRatio) ? body.aspectRatio : '1:1';
      const quality = body?.quality === 'high' ? 'high' : 'standard';
      const mode =
        body?.mode === 'resize' || body?.mode === 'edit' || body?.mode === 'reimagine'
          ? body.mode
          : 'generate';
      const sourceImage = parseImageDataUrl(body?.sourceImageDataUrl);
      const outpaintCanvas = parseImageDataUrl(body?.outpaintCanvasDataUrl);
      const maskImage = parseImageDataUrl(body?.maskDataUrl);
      const limit = getImageDailyLimit(env);
      const day = getUtcDayKey();
      const resetsAt = getNextUtcResetIso();
      const userKey = await resolveImageUserKey(request, body?.userId, body?.clientId);

      const { count: currentUsed } = await getImageUsageCount(env, userKey, day);
      if (currentUsed >= limit) {
        return jsonResponse(
          {
            error: `You've hit your daily limit of ${limit} generated images. Your quota resets at 00:00 UTC.`,
            limitReached: true,
            used: currentUsed,
            limit,
            remaining: 0,
            resetsAt,
          },
          429,
          origin
        );
      }

      try {
        const image = await generateImageWithGemini(env, {
          prompt,
          aspectRatio,
          quality,
          sourceImage,
          outpaintCanvas,
          maskImage,
          mode,
        });
        const nextUsed = await incrementImageUsageCount(env, userKey, day);
        return jsonResponse(
          {
            imageDataUrl: `data:${image.mimeType};base64,${image.data}`,
            mimeType: image.mimeType,
            prompt,
            aspectRatio,
            quality,
            quota: {
              used: nextUsed,
              limit,
              remaining: Math.max(0, limit - nextUsed),
              resetsAt,
            },
          },
          200,
          origin,
          'Akuru AI'
        );
      } catch (err) {
        const debugInfo = typeof err?.debug === 'string' ? err.debug : '';
        if (err?.message === 'UPSTREAM_RATE_LIMIT') {
          return jsonResponse(
            {
              error: 'Image generation is busy right now. Please try again in a minute.',
              ...(debugInfo ? { debug: debugInfo } : {}),
            },
            429,
            origin
          );
        }
        return jsonResponse(
          {
            error:
              'Could not generate that image right now. Try adjusting the prompt or switching quality to Standard.',
            ...(debugInfo ? { debug: debugInfo } : {}),
          },
          502,
          origin
        );
      }
    }

    // Optional feedback endpoint to promote/demote learned D1 facts (POST /feedback)
    if (url.pathname === '/feedback') {
      if (!env?.AKURU_DB) {
        return jsonResponse({ ok: false, message: 'No D1 database bound yet.' }, 200, origin);
      }
      const topic = String(body?.topic || '').trim().toLowerCase().slice(0, 120);
      const delta = body?.rating === -1 ? -1 : 1;
      if (topic.length < 3) {
        return jsonResponse({ error: 'Missing topic.' }, 400, origin);
      }
      try {
        await ensureD1Schema(env);
        await env.AKURU_DB.prepare(
          'UPDATE knowledge SET score = MAX(-5, MIN(100, score + ?)), updated_at = ? WHERE topic = ?'
        )
          .bind(delta, Date.now(), topic)
          .run();
        return jsonResponse({ ok: true }, 200, origin);
      } catch {
        return jsonResponse({ ok: false }, 500, origin);
      }
    }

    // Natural neural text-to-speech endpoint (POST /tts)
    if (url.pathname === '/tts') {
      const rawText = typeof body?.text === 'string' ? body.text.trim().slice(0, 900) : '';
      if (!rawText) {
        return jsonResponse({ error: 'Missing text to speak.' }, 400, origin);
      }
      const lang = typeof body?.lang === 'string' ? body.lang.trim() : 'en-US';
      const rawVoice = String(body?.voice || '').trim().toLowerCase();
      const voiceStyle = rawVoice === 'male' || rawVoice === 'clear' ? 'male' : 'female';
      const isSinhala = lang.toLowerCase().startsWith('si') || /[\u0D80-\u0DFF]/.test(rawText);

      const diag = [];
      let audioResult = null;
      if (isSinhala) {
        audioResult =
          (await synthesizeWithGeminiTts(env, rawText, 'si-LK', voiceStyle, diag)) ||
          (await synthesizeWithElevenLabs(env, rawText, voiceStyle, diag));
      } else {
        audioResult =
          (await synthesizeWithElevenLabs(env, rawText, voiceStyle, diag)) ||
          (await synthesizeWithDeepgram(env, rawText, voiceStyle)) ||
          (await synthesizeWithGroqOrpheus(env, rawText, voiceStyle)) ||
          (await synthesizeWithCloudflareTts(env, rawText, true, voiceStyle)) ||
          (await synthesizeWithGeminiTts(env, rawText, 'en-US', voiceStyle, diag));
      }

      if (!audioResult) {
        return jsonResponse(
          { error: 'No neural TTS voice available.', diag: diag.join(',') || 'none' },
          503,
          origin
        );
      }

      const extraHeaders = { 'X-Akuru-Tts': audioResult.engine };
      if (diag.length) extraHeaders['X-Akuru-Tts-Debug'] = diag.join(',');

      return new Response(audioResult.body, {
        status: 200,
        headers: {
          'Content-Type': audioResult.contentType,
          'Cache-Control': 'no-store',
          ...corsHeaders(origin, extraHeaders),
        },
      });
    }

    // Fast multi-provider speech-to-text endpoint (POST /transcribe)
    if (url.pathname === '/transcribe') {
      const rawAudio = typeof body?.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      const audioMimeType =
        typeof body?.audioMimeType === 'string' && body.audioMimeType.trim()
          ? (body.audioMimeType.split(';')[0] || 'audio/webm').trim()
          : 'audio/webm';
      const langHint =
        typeof body?.language === 'string' && body.language.trim()
          ? body.language.trim().slice(0, 10)
          : '';
      if (!rawAudio) {
        return jsonResponse({ error: 'Missing audio data.' }, 400, origin);
      }
      if (base64ToBytes(rawAudio).length > 4_500_000) {
        return jsonResponse({ error: 'Audio clip is too large (max ~4.5 MB).' }, 413, origin);
      }

      let text = '';
      let engine = '';

      // 1) Deepgram Nova-3 (sub-300ms accuracy if configured)
      if (!text && langHint !== 'si' && isSecretSet(env.DEEPGRAM_API_KEY)) {
        text = await transcribeWithDeepgram(env, rawAudio, audioMimeType, langHint);
        if (text) engine = 'deepgram-nova3';
      }

      // 2) For Sinhala, try Gemini 3.5 Transcribe first (far better accuracy than Whisper)
      if (!text && langHint === 'si' && isSecretSet(env.GEMINI_API_KEY)) {
        text = await transcribeWithGemini(env, rawAudio, audioMimeType, 'si');
        if (text) engine = 'gemini-transcribe';
      }

      // 3) Groq Whisper Large v3 Turbo (ultra-fast LPU transcription)
      if (!text && isSecretSet(env.GROQ_API_KEY)) {
        text = await transcribeWithGroq(env, rawAudio, audioMimeType, langHint);
        if (text) engine = 'groq-whisper';
      }

      // 4) Gemini 3.5 Transcribe backup for any language
      if (!text && isSecretSet(env.GEMINI_API_KEY)) {
        text = await transcribeWithGemini(env, rawAudio, audioMimeType, langHint);
        if (text) engine = 'gemini-transcribe';
      }

      // 5) Cloudflare Workers AI Whisper fallback
      if (!text && env?.AI) {
        const cleanedB64 = stripDataUrlPrefix(rawAudio);
        const bytes = base64ToBytes(cleanedB64);
        try {
          const cfRes = await env.AI.run(CF_AUDIO_PRIMARY, {
            audio: cleanedB64,
            ...(langHint ? { language: langHint } : {}),
          });
          if (typeof cfRes?.text === 'string' && cfRes.text.trim()) {
            text = cfRes.text.trim();
            engine = 'cf-whisper';
          }
        } catch {
          try {
            const fbRes = await env.AI.run(CF_AUDIO_FALLBACK, { audio: [...bytes] });
            if (typeof fbRes?.text === 'string' && fbRes.text.trim()) {
              text = fbRes.text.trim();
              engine = 'cf-whisper';
            }
          } catch {
            // Fall through
          }
        }
      }

      if (!text) {
        return jsonResponse({ error: 'Could not transcribe audio clearly.' }, 502, origin);
      }
      return jsonResponse({ text, engine }, 200, origin, 'Akuru AI');
    }

    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
    const cleaned = [];
    for (const msg of rawMessages.slice(-16)) {
      if (!msg || (msg.role !== 'user' && msg.role !== 'assistant')) continue;
      if (typeof msg.content !== 'string') continue;
      const content = msg.content.trim().slice(0, 28000);
      if (!content) continue;
      cleaned.push({ role: msg.role, content });
    }

    if (cleaned.length === 0 || cleaned[cleaned.length - 1].role !== 'user') {
      return jsonResponse({ error: 'Please send a non-empty user message.' }, 400, origin);
    }

    const imageBase64 =
      typeof body?.imageBase64 === 'string' && body.imageBase64.length > 0 ? body.imageBase64 : undefined;
    const audioBase64 =
      typeof body?.audioBase64 === 'string' && body.audioBase64.length > 0 ? body.audioBase64 : undefined;
    const audioMimeType =
      typeof body?.audioMimeType === 'string' && body.audioMimeType.length > 0
        ? body.audioMimeType
        : undefined;

    try {
      if (imageBase64 && base64ToBytes(imageBase64).length > 2_000_000) {
        return jsonResponse({ error: 'Image is too large (max ~2 MB).' }, 413, origin);
      }
      if (audioBase64 && base64ToBytes(audioBase64).length > 4_500_000) {
        return jsonResponse({ error: 'Audio file is too large (max 4 MB).' }, 413, origin);
      }
    } catch {
      return jsonResponse({ error: 'Invalid attachment encoding.' }, 400, origin);
    }

    const requestedModel = typeof body?.model === 'string' ? body.model : 'auto';
    const latestPrompt = cleaned[cleaned.length - 1].content;
    const intent = classifyPrompt(latestPrompt);
    const searchQuery = intent.normalizedPrompt || latestPrompt;
    const memoryBlock = formatMemoryBlock(body?.memory);
    const userLocation = sanitizeLocation(body?.location);
    const cfLocation = extractCfLocation(request);
    const isSosQuery = SOS_HINT_RE.test(searchQuery);

    const isVoiceMode = body?.voiceMode === true;
    const isUrgentLiveFact =
      WEATHER_HINT_RE.test(searchQuery) ||
      NEWS_HINT_RE.test(searchQuery) ||
      TIME_HINT_RE.test(searchQuery) ||
      CURRENCY_HINT_RE.test(searchQuery) ||
      CRYPTO_HINT_RE.test(searchQuery) ||
      isSosQuery;

    // Run knowledge base lookup & live internet search in parallel (keep voice calls ultra-fast)
    const shouldSearch =
      !imageBase64 &&
      (body?.webSearch === true ||
        (body?.webSearch !== false &&
          (isVoiceMode ? isUrgentLiveFact : intent.needsWeb || isSosQuery)));
    const [knowledgeFacts, styleExamples, searchResults] = await Promise.all([
      lookupKnowledge(env, searchQuery),
      isVoiceMode ? Promise.resolve([]) : lookupStyleExamples(env),
      shouldSearch ? searchWeb(env, searchQuery, intent, userLocation, cfLocation) : Promise.resolve([]),
    ]);
    // Save fresh factual live lookups into D1 in the background (zero latency impact)
    if (shouldSearch && searchResults.length > 0 && env?.AKURU_DB && ctx?.waitUntil) {
      ctx.waitUntil(saveLearnedKnowledge(env, searchQuery, searchResults));
    }
    const sources = searchResults.map(({ title, url }) => ({ title, url }));
    const isDeepConversation = cleaned.filter((m) => m.role === 'user').length >= 3;
    const systemPrompt = buildSystemPrompt(
      searchResults,
      knowledgeFacts,
      memoryBlock,
      userLocation,
      isSosQuery,
      cfLocation,
      styleExamples,
      isDeepConversation
    );

    // Audio attachments: Groq Whisper (fastest) -> answer with fastest chat model
    if (audioBase64) {
      const groqTranscript = await transcribeWithGroq(env, audioBase64, audioMimeType);
      if (groqTranscript) {
        const audioMessages = [
          ...cleaned.slice(0, -1),
          {
            role: 'user',
            content: `The user attached an audio recording. Transcript:\n\n"${groqTranscript}"\n\nUser request: ${latestPrompt}`,
          },
        ];
        for (const provider of ['groq', 'nvidia', 'openrouter', 'cf']) {
          try {
            let answer = null;
            if (provider === 'groq') {
              answer = await callGroq(env, { systemPrompt, messages: audioMessages, stream: false });
            } else if (provider === 'nvidia') {
              answer = await callNvidia(env, { systemPrompt, messages: audioMessages, stream: false });
            } else if (provider === 'openrouter') {
              answer = await callOpenRouter(env, { systemPrompt, messages: audioMessages, stream: false });
            } else {
              answer = await callCloudflareAi(env, {
                cfModel: pickCfModel(requestedModel, intent),
                systemPrompt,
                messages: audioMessages,
                stream: false,
              });
            }
            if (answer?.text) {
              return jsonResponse(
                {
                  response: `**Transcript:**\n> ${groqTranscript}\n\n${answer.text.trim()}`,
                  model: 'Akuru AI',
                  ...(sources.length > 0 ? { sources } : {}),
                },
                200,
                origin,
                'Akuru AI'
              );
            }
          } catch {
            // try next provider
          }
        }
      }

      for (const provider of ['cf', 'gemini']) {
        try {
          const result =
            provider === 'gemini'
              ? await callGemini(env, {
                  systemPrompt,
                  messages: cleaned,
                  audioBase64,
                  audioMimeType,
                  stream: false,
                })
              : await callCloudflareAi(env, {
                  cfModel: pickCfModel(requestedModel, intent),
                  systemPrompt,
                  messages: cleaned,
                  audioBase64,
                  stream: false,
                });
          if (result?.text) {
            return jsonResponse(
              {
                response: result.text,
                model: 'Akuru AI',
                ...(sources.length > 0 ? { sources } : {}),
              },
              200,
              origin,
              'Akuru AI'
            );
          }
        } catch {
          // try next
        }
      }
      return jsonResponse({ error: 'Could not transcribe that audio clip right now.' }, 502, origin);
    }

    const wantStream = !isVoiceMode && body?.stream !== false && !imageBase64;
    const maxTokens = isVoiceMode ? 900 : intent.isCode ? 2048 : 1280;
    const voiceSystemPrompt = isVoiceMode
      ? `${systemPrompt}\n\nVOICE CALL MODE: You are speaking live out loud with the user. Reply warmly and naturally like a real human friend in 1 to 2 short complete spoken sentences. Never output Markdown, headings, bullet lists, code blocks, links, emojis, or hidden <!--SUGGESTIONS:...--> tags.`
      : systemPrompt;
    const chain = isVoiceMode
      ? intent.isSinhala
        ? ['gemini', 'openrouter', 'nvidia', 'groq', 'cf']
        : ['groq', 'gemini', 'nvidia', 'openrouter', 'cf']
      : buildSmartChain({ requestedModel, hasImage: Boolean(imageBase64), intent });
    const cfModel = pickCfModel(requestedModel, intent);

    const errors = [];
    for (const provider of chain) {
      try {
        let result = null;
        if (provider === 'groq') {
          result = await callGroq(env, {
            systemPrompt: voiceSystemPrompt,
            messages: cleaned,
            stream: wantStream,
            sources,
            maxTokens,
          });
        } else if (provider === 'nvidia') {
          result = await callNvidia(env, {
            systemPrompt: voiceSystemPrompt,
            messages: cleaned,
            stream: wantStream,
            sources,
            maxTokens,
          });
        } else if (provider === 'openrouter') {
          result = await callOpenRouter(env, {
            systemPrompt: voiceSystemPrompt,
            messages: cleaned,
            imageBase64,
            stream: wantStream,
            sources,
            maxTokens,
          });
        } else if (provider === 'gemini') {
          result = await callGemini(env, {
            systemPrompt: voiceSystemPrompt,
            messages: cleaned,
            imageBase64,
            stream: wantStream,
            sources,
          });
        } else if (provider === 'mistral') {
          result = await callMistral(env, {
            systemPrompt: voiceSystemPrompt,
            messages: cleaned,
            stream: wantStream,
            sources,
            maxTokens,
          });
        } else if (provider === 'cf') {
          result = await callCloudflareAi(env, {
            cfModel,
            systemPrompt: voiceSystemPrompt,
            messages: cleaned,
            imageBase64,
            stream: wantStream,
            sources,
          });
        }

        if (!result) continue;

        const debugInfo = errors.length > 0 ? errors.join(',') : undefined;
        if (result.type === 'sse') {
          return sseResponse(result.stream, origin, 'Akuru AI', debugInfo);
        }
        return jsonResponse(
          {
            response: result.text,
            model: 'Akuru AI',
            ...(sources.length > 0 ? { sources } : {}),
          },
          200,
          origin,
          'Akuru AI',
          debugInfo
        );
      } catch (err) {
        const reason = String(err?.message || 'err').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'err';
        errors.push(`${provider}:${reason}`);
        console.error(`Provider ${provider} failed:`, reason);
      }
    }

    if (errors.length === 0) {
      return jsonResponse(
        { error: 'No AI provider is configured yet in Cloudflare Workers.' },
        500,
        origin
      );
    }

    return jsonResponse(
      {
        error:
          'Akuru AI is temporarily busy right now. Please wait a moment and try again.',
      },
      502,
      origin,
      undefined,
      errors.join(',')
    );
  },
};
