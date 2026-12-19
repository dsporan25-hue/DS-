export type ActiveView =
  | 'dashboard'
  | 'stories'
  | 'editor'
  | 'characters'
  | 'structure'
  | 'translation'
  | 'voice'
  | 'export'
  | 'cloud'
  | 'settings';

export interface LanguageOption {
  code: string; // e.g. 'bn'
  bcp47: string; // e.g. 'bn-BD'
  name: string; // English display name & folder name
  nativeName: string; // Native Unicode script name
  folderName: string;
  dir: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'bn', bcp47: 'bn-BD', name: 'Bengali', nativeName: 'বাংলা', folderName: 'Bengali', dir: 'ltr' },
  { code: 'en', bcp47: 'en-US', name: 'English', nativeName: 'English', folderName: 'English', dir: 'ltr' },
  { code: 'hi', bcp47: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी', folderName: 'Hindi', dir: 'ltr' },
  { code: 'ja', bcp47: 'ja-JP', name: 'Japanese', nativeName: '日本語', folderName: 'Japanese', dir: 'ltr' },
  { code: 'zh-CN', bcp47: 'zh-CN', name: 'Simplified Chinese', nativeName: '简体中文', folderName: 'Simplified_Chinese', dir: 'ltr' },
  { code: 'zh-TW', bcp47: 'zh-TW', name: 'Traditional Chinese', nativeName: '繁體中文', folderName: 'Traditional_Chinese', dir: 'ltr' },
  { code: 'ko', bcp47: 'ko-KR', name: 'Korean', nativeName: '한국어', folderName: 'Korean', dir: 'ltr' },
  { code: 'ar', bcp47: 'ar-SA', name: 'Arabic', nativeName: 'العربية', folderName: 'Arabic', dir: 'rtl' },
  { code: 'fr', bcp47: 'fr-FR', name: 'French', nativeName: 'Français', folderName: 'French', dir: 'ltr' },
  { code: 'es', bcp47: 'es-ES', name: 'Spanish', nativeName: 'Español', folderName: 'Spanish', dir: 'ltr' },
  { code: 'de', bcp47: 'de-DE', name: 'German', nativeName: 'Deutsch', folderName: 'German', dir: 'ltr' },
  { code: 'pt', bcp47: 'pt-BR', name: 'Portuguese', nativeName: 'Português', folderName: 'Portuguese', dir: 'ltr' },
  { code: 'ru', bcp47: 'ru-RU', name: 'Russian', nativeName: 'Русский', folderName: 'Russian', dir: 'ltr' },
];

export const AI_VOICES = [
  { id: 'Charon', label: 'Charon', tone: 'Deep dramatic manga narrator' },
  { id: 'Kore', label: 'Kore', tone: 'Clear expressive lead voice' },
  { id: 'Fenrir', label: 'Fenrir', tone: 'Bold action & battle tone' },
  { id: 'Zephyr', label: 'Zephyr', tone: 'Calm atmospheric storyteller' },
  { id: 'Puck', label: 'Puck', tone: 'Energetic youthful dialogue' },
] as const;

export interface Project {
  id: string;
  title: string;
  genre: string;
  primaryLanguage: string; // e.g. 'Bengali'
  authorName?: string;
  authorPhone?: string;
  authorEmail?: string;
  synopsis: string;
  worldSetting: string;
  coverImage?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Character {
  id: string;
  projectId: string;
  name: string;
  altNames: string;
  role: string;
  age: string;
  gender: string;
  appearance: string;
  personality: string;
  powers: string;
  background: string;
  relationships: string;
  image?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Season {
  id: string;
  projectId: string;
  title: string;
  order: number;
  synopsis: string;
  createdAt: number;
  updatedAt: number;
}

export interface Episode {
  id: string;
  projectId: string;
  seasonId: string;
  title: string;
  order: number;
  summary: string;
  createdAt: number;
  updatedAt: number;
}

export interface PageImage {
  id: string;
  dataUrl: string;
  caption: string;
  order: number;
  createdAt: number;
}

export interface PageVersion {
  id: string;
  content: string;
  savedAt: number;
  note: string;
}

export interface StoryPage {
  id: string;
  projectId: string;
  seasonId: string;
  episodeId: string;
  pageNumber: number;
  title: string;
  content: string;
  images: PageImage[];
  versions: PageVersion[];
  createdAt: number;
  updatedAt: number;
}

export interface PageTranslation {
  id: string; // `${pageId}__${language}`
  pageId: string;
  projectId: string;
  seasonId: string;
  episodeId: string;
  language: string; // matches LanguageOption.name
  translatedContent: string;
  sourceUpdatedAt: number;
  updatedAt: number;
}

export interface AudioNarration {
  id: string; // `${pageId}__${language}__${voice}`
  projectId: string;
  episodeId: string;
  pageId: string;
  language: string;
  voice: string;
  mimeType: string;
  audioBase64: string;
  durationSec?: number;
  createdAt: number;
}

export interface ExportRecord {
  id: string;
  projectId: string;
  projectTitle: string;
  format: 'TXT' | 'PDF' | 'DOCX' | 'ZIP' | 'JSON' | 'ANDROID';
  scope: string;
  languages: string[];
  fileName: string;
  sizeBytes: number;
  createdAt: number;
}

export interface StudioSettings {
  id: 'default';
  theme: 'dark' | 'light';
  uiLanguage: string;
  editorFontSize: number;
  autoSave: boolean;
  defaultStoryLanguage: string;
  defaultNarrationLanguage: string;
  defaultVoiceEngine: 'online' | 'offline';
  defaultAiVoice: string;
  offlineMode: boolean;
  skipSplash: boolean;
  firebaseAutoSync?: boolean;
  lastCloudSyncAt?: number;
  lastActiveProjectId?: string;
  lastActivePageId?: string;
}

export const DEFAULT_SETTINGS: StudioSettings = {
  id: 'default',
  theme: 'dark',
  uiLanguage: 'English',
  editorFontSize: 16,
  autoSave: true,
  defaultStoryLanguage: 'Bengali',
  defaultNarrationLanguage: 'Bengali',
  defaultVoiceEngine: 'online',
  defaultAiVoice: 'Charon',
  offlineMode: false,
  skipSplash: false,
};

export function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function getLanguageMeta(nameOrCode: string): LanguageOption {
  return (
    SUPPORTED_LANGUAGES.find(
      (l) => l.name === nameOrCode || l.code === nameOrCode || l.bcp47 === nameOrCode
    ) || SUPPORTED_LANGUAGES[0]
  );
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatRelativeDate(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
