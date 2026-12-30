export type Theme = 'light' | 'dark';
export type ConverterMode = 'singlish' | 'english';
export type TapAction = 'copy' | 'add';
export type WordCategory = 'letters' | 'halKombu' | 'words' | 'phrases';
export type TabName = 'words' | 'emoji' | 'guide';

export interface Conversation {
  id: string;
  title: string;
  customTitle: boolean;
  mode: ConverterMode;
  input: string;
  output: string;
  updatedAt: number;
}

export interface HalKombuGroup {
  title: string;
  hint: string;
  items: [string, string][];
}

export interface EmojiItem {
  emoji: string;
  name: string;
  slug?: string;
  skin_tone_support?: boolean;
}

export type EmojiGroupMap = Record<string, EmojiItem[]>;

export interface SkinToneOption {
  label: string;
  mod: string;
  dot: string;
}

export interface SelectionRange {
  start: number;
  end: number;
}
