export type LegalTab = 'privacy' | 'cookies' | 'terms' | 'credits';

export interface LegalSection {
  heading: string;
  body: string;
}

export interface LegalDoc {
  id: LegalTab;
  label: string;
  title: string;
  updated: string;
  sections: LegalSection[];
}

export const LEGAL_DOCS: LegalDoc[] = [
  {
    id: 'privacy',
    label: 'Privacy Policy',
    title: 'Privacy Policy — Akuru',
    updated: 'Last updated: December 2026',
    sections: [
      {
        heading: '1. Local-First Data Storage',
        body: 'Akuru stores your saved drafts, font size, theme preference, emoji skin tone, recent emojis, and consent choice locally inside your browser using localStorage. We do not operate a user account server or upload your saved drafts.',
      },
      {
        heading: '2. Singlish Transliteration (Offline)',
        body: 'Converting Singlish to Sinhala Unicode happens 100% locally on your device. Text typed in Singlish mode is never transmitted to any external server.',
      },
      {
        heading: '3. Online English Translation (Optional)',
        body: 'When you switch to English mode and type phrases not covered by the built-in offline dictionary, Akuru sends that query over HTTPS to online translation services (Google Translate, with MyMemory as a fallback) to return an accurate Sinhala translation. Please avoid entering sensitive passwords, banking details, or private personal identifiers in English mode.',
      },
      {
        heading: '4. Emoji & Font Assets',
        body: 'When online, Akuru fetches the Unicode emoji list from jsDelivr CDN (unicode-emoji-json) and caches it locally on your device for offline use. Google Fonts may be loaded and cached to display Sinhala script clearly.',
      },
      {
        heading: '5. Analytics & Optional Feedback Mailer',
        body: 'Akuru uses Google Analytics (G-JGB1QD7TVG) to understand basic site visits and traffic patterns; it does not receive the Sinhala text you type. When you voluntarily send a rating, idea, or feedback message through Akuru Tusker, it is delivered over HTTPS via Web3Forms (api.web3forms.com) solely to reach lonexzmadhuka@gmail.com.',
      },
      {
        heading: '6. Advertising & Google AdSense',
        body: 'Third-party vendors, including Google, use cookies to serve ads based on a user’s prior visits to www.yachakaya.site or other websites. Google’s use of advertising cookies enables Google and its partners to serve ads based on your visits to this site and/or other sites. You may opt out of personalized ads via Google Ads Settings (adssettings.google.com) or www.aboutads.info/choices/.',
      },
      {
        heading: '7. Your Controls & Deletion',
        body: 'You can export all drafts to UTF-8 .txt, back up or restore your data as .json, or erase every saved conversation at any time using "Clear all" in the sidebar or by clearing your browser site data.',
      },
      {
        heading: '8. Contact Us',
        body: 'For privacy questions or support regarding Akuru, contact lonexzmadhuka@gmail.com or visit www.yachakaya.site.',
      },
    ],
  },
  {
    id: 'cookies',
    label: 'Cookies & Storage',
    title: 'Cookie & Local Storage Policy',
    updated: 'Last updated: December 2026',
    sections: [
      {
        heading: '1. Essential Local Storage',
        body: 'Akuru uses browser localStorage (similar to essential cookies) to remember your saved drafts, theme choice (dark/light), Sinhala output font size, sidebar state, and cookie preference. These are required for core app features to persist between visits.',
      },
      {
        heading: '2. Offline Caching (Service Worker)',
        body: 'As an installable Progressive Web App (PWA), Akuru caches application files, Sinhala fonts, and emoji data in browser Cache Storage so the converter works smoothly offline and launches quickly.',
      },
      {
        heading: '3. Advertising & Third-Party Cookies',
        body: 'Akuru includes Google Analytics (G-JGB1QD7TVG) and may display ads via Google AdSense. Third-party vendors, including Google, may use cookies or web beacons to serve ads based on prior visits to this site or other sites. You can opt out of personalized ads at adssettings.google.com or www.aboutads.info/choices/.',
      },
      {
        heading: '4. Managing Preferences',
        body: 'You can accept all storage features (including offline emoji caching) or keep essential storage only. You can revisit this panel or view the full policy page at any time.',
      },
    ],
  },
  {
    id: 'terms',
    label: 'Terms of Use',
    title: 'Terms of Use',
    updated: 'Last updated: December 2026',
    sections: [
      {
        heading: '1. Free Utility License',
        body: 'Akuru is provided as a free Singlish & English to Sinhala Unicode converter for personal, educational, and everyday publishing use.',
      },
      {
        heading: '2. Translation Accuracy',
        body: 'Automated transliteration and machine translation may occasionally produce spelling variations or phrasing errors. Always review important legal, medical, academic, or official Sinhala text before publishing.',
      },
      {
        heading: '3. Availability & External Services',
        body: 'Online English translation depends on third-party service availability and rate limits (Google Translate and MyMemory fallback). Offline Singlish conversion remains available independently without an internet connection.',
      },
      {
        heading: '4. Backups & Responsibility',
        body: 'Because drafts are saved locally in your browser or device storage, clearing browser storage or uninstalling the app may remove unsaved drafts. We recommend using Backup / Restore JSON for important collections.',
      },
    ],
  },
  {
    id: 'credits',
    label: 'Credits',
    title: 'Open Source & Credits',
    updated: 'Akuru · Madhuka Premathilaka · Sri Lanka',
    sections: [
      {
        heading: '1. Creator',
        body: 'Akuru — Simple Singlish & English to Sinhala Unicode converter created by Madhuka Premathilaka (Sri Lanka · Artify Entertainment). Contact: lonexzmadhuka@gmail.com.',
      },
      {
        heading: '2. Typography & Emoji Data',
        body: 'Sinhala rendering powered by Noto Sans Sinhala and system Sinhala fonts. Emoji dataset metadata provided by unicode-emoji-json via jsDelivr.',
      },
      {
        heading: '3. Icons & UI Framework',
        body: 'Built with React, Vite, Tailwind CSS, and Lucide icons. Offline support powered by vite-plugin-pwa and Workbox.',
      },
      {
        heading: '4. Development & Technical Assistance',
        body: 'Special thanks to our AI development assistant for helping design, optimize, debug, and polish Akuru alongside Madhuka Premathilaka.',
      },
    ],
  },
];

export function formatLegalDocAsText(doc: LegalDoc): string {
  const lines = [doc.title, doc.updated, ''];
  for (const s of doc.sections) {
    lines.push(s.heading);
    lines.push(s.body);
    lines.push('');
  }
  return lines.join('\n').trim();
}
