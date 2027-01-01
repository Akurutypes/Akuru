# Akuru AI — Cloudflare Worker Setup (Keys Stay Hidden)

Your Worker is live at `https://yachakaya.lonexzmadhuka.workers.dev`.

**Important:** Never put API keys in GitHub, in your website code, or in chat.
Add them only as **Secret** variables inside Cloudflare — they stay encrypted and invisible to visitors.

## 1. Update the Worker code
1. Open [dash.cloudflare.com](https://dash.cloudflare.com/) → **Workers & Pages → `yachakaya`**.
2. Click **Edit code**, select all (`Ctrl + A`), delete it, paste the full contents of `cloudflare/worker.js`, and click **Deploy**.

## 2. AI Secrets (encrypted in Cloudflare)
Go to **Settings → Variables and Secrets → Add** (**Type: `Secret`**):
- `GROQ_API_KEY` — fastest text chat, coding + **Whisper audio transcription**
- `NVIDIA_API_KEY` — strong Sinhala & reasoning
- `OPENROUTER_API_KEY` — free auto-router chat + **free vision for images**
- `GEMINI_API_KEY` — multimodal backup (text, image, audio)
- `MISTRAL_API_KEY` — optional backup

## 3. Automatic Live Internet Access (works with ZERO search keys!)
Akuru AI automatically detects current/news/weather/currency/crypto/factual questions (English or Sinhala) and fetches live data directly inside the Worker — no Search button needed:
- **Zero-key live sources (active right now):** Google News RSS (+ BBC World RSS backup), Open-Meteo live weather, ExchangeRate-API (`USD/LKR` & global rates), CoinGecko live crypto prices, DuckDuckGo Instant Answer, and Wikipedia.
- **Optional full web search keys** (for even broader Google/AI web snippets):
  - `TAVILY_API_KEY` — [tavily.com](https://tavily.com/) *(1,000 free AI searches/month, no card — recommended)*
  - `SERPER_API_KEY` — [serper.dev](https://serper.dev/) *(2,500 free Google searches, no card)*

## 4. Automatic smart routing (one unified `Akuru AI` interface)
- **General:** Groq → NVIDIA NIM → OpenRouter → Cloudflare Workers AI → Mistral → Gemini
- **Coding:** Groq → NVIDIA NIM → OpenRouter → Cloudflare Qwen 2.5 Coder → Mistral → Gemini
- **Sinhala:** Groq → NVIDIA NIM → OpenRouter → Cloudflare Gemma 4 → Gemini → Mistral
- **Images:** OpenRouter Free Vision → Cloudflare Llama 3.2 Vision → Gemini
- **Audio:** Groq Whisper (ultra-fast) → Cloudflare Whisper / Gemini

## 5. Knowledge Base, Auto-Correction & Self-Learning Database
- **GET health check:** Opening the Worker URL directly in a browser returns `200 OK` JSON (`{ "status": "ok", "service": "Akuru AI" }`) instead of `"Method not allowed."`.
- **Auto-correction:** Automatically fixes misspelled queries (e.g., `wether in colmbo`, `bitcion`, `niws`) before live search and answering.
- **Follow-up suggestions:** Returns 3 clickable follow-ups under the latest answer.
- **Conversational Memory (no buttons):** Users simply say things like *"remember that I prefer simple examples"*, *"call me Madhuka"*, *"always reply in Sinhala"*, or *"forget everything"* right inside chat.
- **Optional location permission (weather, time, alerts & SOS):** Available inside the **`+`** menu (and gently suggested on local weather/time/SOS questions). Uses OpenStreetMap Nominatim + Open-Meteo to deliver exact local conditions, wind/rain/storm/heat alerts, local time, and official SOS numbers (`119`, `1990`, `110`, `117` in Sri Lanka).
- **Free Self-Learning Cloud Database (Cloudflare D1 — optional, auto-creates table):**
  1. In Cloudflare Dashboard, go to **Storage & Databases → D1 SQL Database → Create** (free tier). Use a lowercase name with hyphens like **`akuru-db`** *(Cloudflare does not allow uppercase or underscores in database names)*.
  2. Open Worker **`yachakaya` → Settings → Bindings → Add → D1 Database**, set **Variable name** to **`AKURU_DB`**, pick **`akuru-db`**, and click **Deploy**.
  3. On first live query, `worker.js` automatically creates its `knowledge` table, saves verified live-search findings in the background, and ranks matches by `score DESC` so Akuru AI grows faster and more accurate over time!


