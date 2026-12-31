import React, { useState } from 'react';
import {
  ChevronDown,
  HardDrive,
  Keyboard,
  Mail,
  MapPin,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from 'lucide-react';

interface FAQItem {
  q: string;
  a: string;
}

const QUICK_EXAMPLES: { singlish: string; sinhala: string; meaning: string }[] = [
  { singlish: 'ayubowan', sinhala: 'ආයුබෝවන්', meaning: 'Hello / Greetings' },
  { singlish: 'suba udeasanak', sinhala: 'සුබ උදෑසනක්', meaning: 'Good morning' },
  { singlish: 'shrii lankawa', sinhala: 'ශ්‍රී ලංකාව', meaning: 'Sri Lanka' },
  { singlish: 'samaawenna', sinhala: 'සමාවෙන්න', meaning: 'Excuse me / Sorry' },
  { singlish: 'bohoma sthuthiyi', sinhala: 'බොහෝම ස්තුතියි', meaning: 'Thank you very much' },
  { singlish: 'subha nawa wasarak', sinhala: 'සුභ නව වසරක්', meaning: 'Happy New Year' },
];

const FEATURES = [
  {
    icon: WifiOff,
    title: 'Offline Singlish Engine',
    text: 'Type Sinhala phonetically with zero internet required. Singlish text is converted directly inside your browser and never leaves your device.',
  },
  {
    icon: Sparkles,
    title: 'Live Word Suggestions',
    text: 'Smart Sri Lankan Singlish suggestions appear as you type so you can complete common greetings, formal words, and tricky spellings with one tap or Tab.',
  },
  {
    icon: Keyboard,
    title: 'Hal, Kombu & Emoji Kit',
    text: 'Quickly copy or insert hard Sinhala letters, usable rakaransaya/yansaya forms like ශ්‍රා and ප්‍රා, plus a searchable offline-cached emoji keyboard.',
  },
  {
    icon: HardDrive,
    title: 'Saved Drafts & JSON Backup',
    text: 'Keep multiple conversations organized locally, adjust output font size from 16px to 34px, download UTF-8 .txt notes, or back up everything as JSON.',
  },
];

const FAQ_ITEMS: FAQItem[] = [
  {
    q: 'What is the difference between Singlish mode and English mode?',
    a: 'Singlish mode converts phonetic typing (for example, "kohomada" → "කොහොමද") completely offline using built-in rules. English mode translates regular English words and sentences into Sinhala using an expanded offline starter dictionary and, when online, neural machine translation (Google Translate with MyMemory fallback).',
  },
  {
    q: 'Where can I use the copied Sinhala Unicode text?',
    a: 'Output from Akuru is standard Sinhala Unicode, so you can paste it directly into WhatsApp, Facebook, YouTube titles and comments, Instagram captions, Google Docs, Microsoft Word, email, and modern web browsers on Android, iOS, Windows, and macOS.',
  },
  {
    q: 'How do I type hard Sinhala letters like ශ්‍රී, ක්‍ෂ, ඥ, or ළු?',
    a: 'Use the typing guide shortcuts (for example "shrii" for ශ්‍රී, "ksha" for ක්‍ෂ, "gna" for ඥ, "Lu" for ළු), or simply open the Hard Words tab above and tap any letter or Hal & Kombu combination to copy or insert it immediately.',
  },
  {
    q: 'Does Akuru save my typed drafts on a server?',
    a: 'No. Saved drafts, font size, theme, and emoji preferences are stored only in your browser localStorage on your own device. Clearing browser data deletes them, so we recommend downloading a JSON backup for important notes.',
  },
  {
    q: 'Can I install Akuru like an app on my phone?',
    a: 'Yes. Akuru is an installable Progressive Web App (PWA). On Chrome or Edge tap the Install button in the header/sidebar, or on Safari (iPhone/iPad) tap Share and choose "Add to Home Screen" for quick offline access.',
  },
];

interface AboutGuideSectionProps {
  onOpenPrivacyModal: () => void;
}

export const AboutGuideSection: React.FC<AboutGuideSectionProps> = React.memo(({ onOpenPrivacyModal }) => {
  const [openFaq, setOpenFaq] = useState<number>(0);

  return (
    <section
      id="about"
      aria-label="About Akuru, Typing Guide, and FAQ"
      className="akuru-cv-section flex flex-col gap-5 pt-2 pb-4"
    >
      {/* How to Use & Examples */}
      <div className="akuru-card rounded-xl p-5 sm:p-6">
        <div className="flex flex-col gap-1.5 mb-5">
          <h2 className="font-brand text-[20px] sm:text-[22px] font-semibold text-[var(--text)] leading-tight">
            How to Convert Singlish &amp; English to Sinhala Unicode
          </h2>
          <p className="text-[13.5px] sm:text-[14px] text-[var(--text-muted)] leading-relaxed max-w-[74ch]">
            Akuru is a free, lightweight Sinhala Unicode converter built for Sri Lankan students,
            writers, designers, and everyday messaging. Type naturally using an English keyboard and
            get clean Unicode Sinhala ready to paste anywhere — no software installation required.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pb-5 mb-5 border-b border-[var(--border)]">
          {[
            {
              step: '1.',
              title: 'Pick your mode',
              desc: 'Use Singlish mode for fast offline phonetic typing, or switch to English mode to translate everyday words and short phrases into Sinhala.',
            },
            {
              step: '2.',
              title: 'Type & refine',
              desc: 'Watch live Sinhala Unicode appear instantly as you type. Tap a suggestion (or press Tab) and use Hard Words or Hal & Kombu for tricky conjuncts.',
            },
            {
              step: '3.',
              title: 'Copy, share, or save',
              desc: 'Adjust the output size slider for comfortable reading, copy clean Unicode in one tap, or export drafts as UTF-8 .txt and .json backups.',
            },
          ].map((item) => (
            <div key={item.step} className="flex flex-col gap-1">
              <h3 className="text-[14.5px] font-semibold text-[var(--text)]">
                <span className="text-[var(--accent)] mr-1.5">{item.step}</span>
                {item.title}
              </h3>
              <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>

        {/* Common Examples Table */}
        <div>
          <div className="flex items-center justify-between gap-2 flex-wrap mb-2.5">
            <h3 className="text-[13.5px] font-semibold text-[var(--text)]">
              Common Singlish to Sinhala Examples
            </h3>
            <span className="text-[12px] text-[var(--text-muted)]">
              Double vowels extend sound (e.g. a → අ, aa → ආ)
            </span>
          </div>
          <div className="rounded-lg border border-[var(--border)] overflow-hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-[var(--border)]">
            {QUICK_EXAMPLES.map((ex) => (
              <div
                key={ex.singlish}
                className="bg-[var(--surface-soft)] px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-mono-tabular text-[12.5px] font-medium text-[var(--text)] truncate">
                    {ex.singlish}
                  </div>
                  <div className="text-[11.5px] text-[var(--text-muted)] truncate">
                    {ex.meaning}
                  </div>
                </div>
                <div className="font-si text-[15px] font-semibold text-[var(--accent)] shrink-0">
                  {ex.sinhala}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Why Akuru Features */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {FEATURES.map((feat) => {
          const Icon = feat.icon;
          return (
            <div
              key={feat.title}
              className="akuru-card rounded-xl p-4 sm:p-5 flex items-start gap-3.5"
            >
              <div className="w-9 h-9 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                <Icon className="w-[18px] h-[18px]" />
              </div>
              <div className="min-w-0 flex flex-col gap-1">
                <h3 className="text-[14.5px] font-semibold text-[var(--text)]">{feat.title}</h3>
                <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">{feat.text}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* FAQ + Creator / Contact Split */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.45fr_1fr] gap-4">
        {/* FAQ Accordion */}
        <div className="akuru-card rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-baseline justify-between gap-3 mb-3 flex-wrap">
            <h2 className="font-brand text-[19px] sm:text-[20px] font-semibold text-[var(--text)]">
              Frequently Asked Questions
            </h2>
            <a
              href="/faq.html"
              className="text-[12.5px] font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
            >
              See all 12 guides &rarr;
            </a>
          </div>

          <div className="divide-y divide-[var(--border)] border-t border-b border-[var(--border)]">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="w-full py-3.5 text-left flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <span className="text-[13.5px] font-medium text-[var(--text)] leading-snug">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
                        isOpen ? 'rotate-180 text-[var(--accent)]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="pb-3.5 text-[13px] text-[var(--text-muted)] leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* About the Creator & Contact */}
        <div className="akuru-card rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-col gap-4">
            <h2 className="font-brand text-[19px] sm:text-[20px] font-semibold text-[var(--text)]">
              About &amp; Contact
            </h2>

            <div className="flex items-center gap-3.5">
              <img
                src="/assets/aistudio/WhatsApp_Image_2026-12-30_at_11.51.50_PM_0510d58b.jpeg"
                alt="Madhuka Premathilaka, creator of Akuru"
                loading="lazy"
                decoding="async"
                className="w-14 h-14 rounded-full object-cover object-center border border-[var(--border)] shrink-0"
              />
              <div className="min-w-0">
                <h3 className="text-[15px] font-semibold text-[var(--text)] leading-tight truncate">
                  Madhuka Premathilaka
                </h3>
                <p className="text-[12.5px] text-[var(--text-muted)] flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span>Sri Lanka · Artify Entertainment</span>
                </p>
              </div>
            </div>

            <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">
              I created Akuru to give Sinhala speakers a clean, distraction-free Singlish and
              English converter that works fast on both phones and desktops — even without an
              internet connection. Feedback, bug reports, and feature ideas are always welcome.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 pt-3 border-t border-[var(--border)]">
            <a
              href="https://mail.google.com/mail/?view=cm&fs=1&to=lonexzmadhuka%40gmail.com&su=Akuru%20Feedback%20%2F%20Inquiry"
              target="_blank"
              rel="noopener noreferrer"
              title="Open Gmail to email Madhuka Premathilaka"
              className="inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium bg-[var(--accent)] text-[var(--orange-text)] hover:bg-[var(--orange-hover)] transition-colors duration-100"
            >
              <Mail className="w-4 h-4 shrink-0" />
              <span className="truncate">lonexzmadhuka@gmail.com</span>
            </a>

            <div className="flex items-center gap-2 flex-wrap">
              <a
                href="/about.html"
                className="flex-1 inline-flex items-center justify-center rounded-full px-3 py-1.5 text-[12.5px] font-medium border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] hover:bg-[var(--btn-neutral-hover)] transition-colors duration-100 whitespace-nowrap"
              >
                About
              </a>
              <button
                type="button"
                onClick={onOpenPrivacyModal}
                className="inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-medium border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer transition-colors duration-100 whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Legal</span>
              </button>
              <a
                href="/privacy.html"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center rounded-full px-3 py-1.5 text-[12.5px] font-medium border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors duration-100 whitespace-nowrap"
              >
                Privacy
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
});
AboutGuideSection.displayName = 'AboutGuideSection';
