import React, { useEffect, useRef, useState } from 'react';
import {
  Bold,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  History,
  ImagePlus,
  Languages,
  Loader2,
  Mic,
  MicOff,
  PenLine,
  Plus,
  Save,
  Share2,
  Sparkles,
  Trash2,
  Users,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import {
  Character,
  Episode,
  PageImage,
  PageTranslation,
  Project,
  Season,
  StoryPage,
  countWords,
  formatDateTime,
  getLanguageMeta,
} from '../types';
import { AiWriteAction, callAiTranslate, callAiWriter } from '../lib/api';
import { exportPageTxt, shareText } from '../lib/exporters';
import { uid } from '../lib/db';
import { UiStrings } from '../lib/i18n';
import { LanguageSwitcher } from './LanguageSwitcher';
import { StudioImage } from './StudioImage';
import {
  CharacterInsertStyle,
  PreviewDesignStyle,
  autoBoldCharacterNames,
  formatCharacterInsert,
  parseFormattedSegments,
} from '../lib/storyFormat';

interface PageEditorViewProps {
  project: Project | null;
  seasons: Season[];
  episodes: Episode[];
  pages: StoryPage[];
  characters: Character[];
  translations: PageTranslation[];
  activePageId?: string;
  editorFontSize: number;
  autoSave: boolean;
  isOffline: boolean;
  uiLanguage?: string;
  t: UiStrings;
  onSelectPage: (pageId: string) => void;
  onUpdatePage: (page: StoryPage, createVersionSnapshot?: boolean, note?: string) => void;
  onSaveTranslation: (tr: PageTranslation) => void;
  onAddPage: (seasonId: string, episodeId: string, title: string) => void;
  onOpenCharacters?: () => void;
  onListenPage: (page: StoryPage, language: string, currentDraftText: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'error' | 'success') => void;
}

type SpeechRecInstance = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export const PageEditorView: React.FC<PageEditorViewProps> = ({
  project,
  seasons,
  episodes,
  pages,
  characters,
  translations,
  activePageId,
  editorFontSize,
  autoSave,
  isOffline,
  uiLanguage = 'Bengali',
  t,
  onSelectPage,
  onUpdatePage,
  onSaveTranslation,
  onAddPage,
  onOpenCharacters,
  onListenPage,
  onNotify,
}) => {
  const isBn = uiLanguage === 'Bengali';
  const tr = (en: string, bn: string) => (isBn ? bn : en);
  const projectPages = project ? pages.filter((p) => p.projectId === project.id) : [];
  const currentPage =
    projectPages.find((p) => p.id === activePageId) || projectPages[0] || null;
  const currentEpisode = currentPage
    ? episodes.find((e) => e.id === currentPage.episodeId)
    : undefined;
  const currentSeason = currentPage
    ? seasons.find((s) => s.id === currentPage.seasonId)
    : undefined;

  const epPages = currentPage
    ? projectPages
        .filter((p) => p.episodeId === currentPage.episodeId)
        .sort((a, b) => a.pageNumber - b.pageNumber)
    : [];
  const currentIdx = epPages.findIndex((p) => p.id === currentPage?.id);
  const prevPage = currentIdx > 0 ? epPages[currentIdx - 1] : null;
  const nextPage = currentIdx >= 0 && currentIdx < epPages.length - 1 ? epPages[currentIdx + 1] : null;

  // Per-page active language (Original OR any of the 13+ supported languages!)
  const [pageLanguage, setPageLanguage] = useState<string>(project?.primaryLanguage || 'Bengali');
  const isOriginalLang = !project || pageLanguage === project.primaryLanguage;

  const existingTranslation =
    currentPage && !isOriginalLang
      ? translations.find((tr) => tr.pageId === currentPage.id && tr.language === pageLanguage)
      : undefined;

  const [titleDraft, setTitleDraft] = useState(currentPage?.title || '');
  const [contentDraft, setContentDraft] = useState(currentPage?.content || '');
  const [dirty, setDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<number>(currentPage?.updatedAt || Date.now());
  const [drawerTab, setDrawerTab] = useState<'ai' | 'images' | 'history'>('ai');
  const [translatingPage, setTranslatingPage] = useState(false);

  // AI suggestion state — NEVER overwrites original without user click
  const [aiDirection, setAiDirection] = useState('');
  const [aiLoading, setAiLoading] = useState<AiWriteAction | null>(null);
  const [aiResult, setAiResult] = useState<{ action: AiWriteAction; text: string } | null>(null);

  // Speech-to-text dictation
  const [recording, setRecording] = useState(false);
  const [transcriptDraft, setTranscriptDraft] = useState('');
  const recognitionRef = useRef<SpeechRecInstance | null>(null);

  // Manga panel images
  const imageInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [lightboxImage, setLightboxImage] = useState<PageImage | null>(null);

  // Character name styling & preview
  const [insertStyle, setInsertStyle] = useState<CharacterInsertStyle>('dialogue');
  const [editorMode, setEditorMode] = useState<'write' | 'preview'>('write');
  const [previewDesign, setPreviewDesign] = useState<PreviewDesignStyle>('manga');

  // Reset language to primary only when switching project
  useEffect(() => {
    if (project) setPageLanguage(project.primaryLanguage);
  }, [project?.id]);

  // Sync editor content whenever page or selected page language changes
  useEffect(() => {
    if (!currentPage || !project) return;
    setTitleDraft(currentPage.title || '');
    if (pageLanguage === project.primaryLanguage) {
      setContentDraft(currentPage.content || '');
      setLastSavedAt(currentPage.updatedAt);
    } else {
      const tr = translations.find(
        (item) => item.pageId === currentPage.id && item.language === pageLanguage
      );
      setContentDraft(tr?.translatedContent || '');
      setLastSavedAt(tr?.updatedAt || currentPage.updatedAt);
    }
    setDirty(false);
    setAiResult(null);
  }, [currentPage?.id, pageLanguage]);

  // Debounced auto-save for original or active translation independently
  useEffect(() => {
    if (!autoSave || !dirty || !currentPage || !project) return;
    const timer = setTimeout(() => {
      if (isOriginalLang) {
        const updated: StoryPage = {
          ...currentPage,
          title: titleDraft,
          content: contentDraft,
          updatedAt: Date.now(),
        };
        onUpdatePage(updated, false);
        setLastSavedAt(updated.updatedAt);
      } else {
        const now = Date.now();
        onSaveTranslation({
          id: `${currentPage.id}__${pageLanguage}`,
          pageId: currentPage.id,
          projectId: project.id,
          seasonId: currentPage.seasonId,
          episodeId: currentPage.episodeId,
          language: pageLanguage,
          translatedContent: contentDraft,
          sourceUpdatedAt: currentPage.updatedAt,
          updatedAt: now,
        });
        setLastSavedAt(now);
      }
      setDirty(false);
    }, 1200);
    return () => clearTimeout(timer);
  }, [autoSave, dirty, titleDraft, contentDraft, currentPage, project, isOriginalLang, pageLanguage, onUpdatePage, onSaveTranslation]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  if (!project || !currentPage) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-neutral-200 bg-white p-10 text-center dark:border-[#252734] dark:bg-[#13141B]">
        <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white">
          No Page Selected
        </h2>
      </div>
    );
  }

  const activeLangMeta = getLanguageMeta(pageLanguage);
  const origLangMeta = getLanguageMeta(project.primaryLanguage);
  const projChars = characters.filter((c) => c.projectId === project.id);

  const savedLangsForPage = translations
    .filter((tr) => tr.pageId === currentPage.id)
    .map((tr) => tr.language);
  const quickLanguages = Array.from(new Set([project.primaryLanguage, ...savedLangsForPage]));

  const handleManualSave = () => {
    if (isOriginalLang) {
      const updated: StoryPage = {
        ...currentPage,
        title: titleDraft,
        content: contentDraft,
        updatedAt: Date.now(),
      };
      onUpdatePage(updated, true, 'Manual snapshot');
      setLastSavedAt(updated.updatedAt);
      onNotify(`${t.savedLabel} (${origLangMeta.nativeName})`, 'success');
    } else {
      const now = Date.now();
      onSaveTranslation({
        id: `${currentPage.id}__${pageLanguage}`,
        pageId: currentPage.id,
        projectId: project.id,
        seasonId: currentPage.seasonId,
        episodeId: currentPage.episodeId,
        language: pageLanguage,
        translatedContent: contentDraft,
        sourceUpdatedAt: currentPage.updatedAt,
        updatedAt: now,
      });
      setLastSavedAt(now);
      onNotify(`${t.saveTranslationBtn} (${activeLangMeta.nativeName})`, 'success');
    }
    setDirty(false);
  };

  const handleInlineTranslate = async () => {
    if (isOffline) {
      onNotify('Translation requires an internet connection.', 'error');
      return;
    }
    if (isOriginalLang) return;
    if (!currentPage.content.trim()) {
      onNotify('Write the original page text first before translating.', 'error');
      return;
    }
    setTranslatingPage(true);
    try {
      const translated = await callAiTranslate({
        text: currentPage.content,
        sourceLanguage: project.primaryLanguage,
        targetLanguage: pageLanguage,
        characters: projChars,
        contextSummary: project.worldSetting || project.synopsis,
      });
      const now = Date.now();
      onSaveTranslation({
        id: `${currentPage.id}__${pageLanguage}`,
        pageId: currentPage.id,
        projectId: project.id,
        seasonId: currentPage.seasonId,
        episodeId: currentPage.episodeId,
        language: pageLanguage,
        translatedContent: translated,
        sourceUpdatedAt: currentPage.updatedAt,
        updatedAt: now,
      });
      setContentDraft(translated);
      setLastSavedAt(now);
      setDirty(false);
      onNotify(`Translated Page ${currentPage.pageNumber} → ${activeLangMeta.nativeName}. Original untouched.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Translation failed.', 'error');
    } finally {
      setTranslatingPage(false);
    }
  };

  const buildPreviousContext = (): string => {
    return epPages
      .filter((p) => p.pageNumber < currentPage.pageNumber)
      .slice(-3)
      .map((p) => `[Page ${p.pageNumber}${p.title ? `: ${p.title}` : ''}]\n${p.content.slice(-800)}`)
      .join('\n\n');
  };

  const handleAiAction = async (action: AiWriteAction) => {
    if (isOffline) {
      onNotify('Gemini AI assistance requires an internet connection.', 'error');
      return;
    }
    setAiLoading(action);
    try {
      const result = await callAiWriter({
        action,
        language: pageLanguage,
        projectTitle: project.title,
        genre: project.genre,
        worldSetting: project.worldSetting,
        synopsis: project.synopsis,
        seasonTitle: currentSeason?.title,
        episodeTitle: currentEpisode?.title,
        pageNumber: currentPage.pageNumber,
        currentText: contentDraft,
        previousPagesContext: buildPreviousContext(),
        characters: projChars,
        userInstruction: aiDirection,
      });
      setAiResult({ action, text: result });
      setDrawerTab('ai');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'AI request failed.', 'error');
    } finally {
      setAiLoading(null);
    }
  };

  const applyAiReplace = () => {
    if (!aiResult) return;
    if (isOriginalLang) {
      onUpdatePage(
        { ...currentPage, title: titleDraft, content: contentDraft, updatedAt: Date.now() },
        true,
        'Before AI replacement'
      );
    }
    setContentDraft(aiResult.text);
    setDirty(true);
    setAiResult(null);
    onNotify('Replaced text with your approval (original snapshot kept in History).', 'success');
  };

  const applyAiAppend = () => {
    if (!aiResult) return;
    setContentDraft((prev) => (prev.trim() ? `${prev.trim()}\n\n${aiResult.text}` : aiResult.text));
    setDirty(true);
    setAiResult(null);
    onNotify('Appended AI text below your writing.', 'success');
  };

  const toggleRecording = () => {
    if (recording && recognitionRef.current) {
      recognitionRef.current.stop();
      setRecording(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecInstance;
      webkitSpeechRecognition?: new () => SpeechRecInstance;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      onNotify('Speech recognition is not supported in this browser.', 'error');
      return;
    }
    const rec = new SR();
    rec.lang = activeLangMeta.bcp47;
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (event) => {
      let chunk = '';
      for (let i = 0; i < event.results.length; i++) {
        chunk += event.results[i][0].transcript + ' ';
      }
      setTranscriptDraft(chunk.trim());
    };
    rec.onerror = (ev) => {
      setRecording(false);
      onNotify(`Microphone error: ${ev.error}`, 'error');
    };
    rec.onend = () => setRecording(false);
    recognitionRef.current = rec;
    try {
      rec.start();
      setRecording(true);
    } catch {
      onNotify('Could not start microphone.', 'error');
    }
  };

  const insertTranscript = () => {
    if (!transcriptDraft.trim()) return;
    setContentDraft((prev) =>
      prev.trim() ? `${prev.trim()}\n\n${transcriptDraft.trim()}` : transcriptDraft.trim()
    );
    setDirty(true);
    setTranscriptDraft('');
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.forEach((file) => {
      if (file.size > 5 * 1024 * 1024) {
        onNotify(`${file.name} exceeds 5 MB limit.`, 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') return;
        const newImg: PageImage = {
          id: uid('img'),
          dataUrl: reader.result,
          caption: file.name.replace(/\.[^.]+$/, ''),
          order: currentPage.images.length + 1,
          createdAt: Date.now(),
        };
        onUpdatePage({
          ...currentPage,
          title: isOriginalLang ? titleDraft : currentPage.title,
          content: isOriginalLang ? contentDraft : currentPage.content,
          images: [...currentPage.images, newImg],
          updatedAt: Date.now(),
        });
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
    setDrawerTab('images');
  };

  const insertTextAtCursor = (snippet: string, ensureNewLineBefore = false) => {
    const el = editorRef.current;
    if (!el || editorMode === 'preview') {
      setEditorMode('write');
      setContentDraft((prev) => {
        const prefix = ensureNewLineBefore && prev.trim() && !prev.endsWith('\n') ? '\n\n' : '';
        return `${prev}${prefix}${snippet}`;
      });
      setDirty(true);
      return;
    }

    const start = el.selectionStart ?? contentDraft.length;
    const end = el.selectionEnd ?? contentDraft.length;
    const before = contentDraft.slice(0, start);
    const after = contentDraft.slice(end);
    const needBreak =
      ensureNewLineBefore && before.length > 0 && !before.endsWith('\n');
    const insertion = `${needBreak ? '\n' : ''}${snippet}`;
    const nextValue = `${before}${insertion}${after}`;
    setContentDraft(nextValue);
    setDirty(true);

    requestAnimationFrame(() => {
      el.focus();
      const cursor = before.length + insertion.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleInsertCharacter = (char: Character) => {
    const snippet = formatCharacterInsert(char.name, insertStyle);
    insertTextAtCursor(snippet, insertStyle === 'dialogue');
    onNotify(
      tr(`Inserted bold name: ${char.name}`, `মোটা নাম বসানো হয়েছে: ${char.name}`),
      'success'
    );
  };

  const handleBoldSelection = () => {
    const el = editorRef.current;
    if (!el) return;
    if (editorMode === 'preview') setEditorMode('write');
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const selected = contentDraft.slice(start, end);
    const wrapped = selected ? `**${selected.replace(/^\*\*|\*\*$/g, '')}**` : `**${tr('Name', 'নাম')}**`;
    const nextValue = `${contentDraft.slice(0, start)}${wrapped}${contentDraft.slice(end)}`;
    setContentDraft(nextValue);
    setDirty(true);
    requestAnimationFrame(() => {
      el.focus();
      if (selected) {
        const pos = start + wrapped.length;
        el.setSelectionRange(pos, pos);
      } else {
        el.setSelectionRange(start + 2, start + wrapped.length - 2);
      }
    });
  };

  const handleAutoBoldCharacters = () => {
    if (!projChars.length) {
      onNotify(
        tr('Add characters first in the Characters tab.', 'আগে চরিত্রসমূহ মেনু থেকে ক্যারেক্টার তৈরি করুন।'),
        'info'
      );
      return;
    }
    const updated = autoBoldCharacterNames(
      contentDraft,
      projChars.map((c) => c.name)
    );
    if (updated === contentDraft) {
      onNotify(
        tr('All character names are already styled or not found yet.', 'সব ক্যারেক্টারের নাম আগেই মোটা করা আছে বা লেখায় পাওয়া যায়নি।'),
        'info'
      );
      return;
    }
    setContentDraft(updated);
    setDirty(true);
    onNotify(
      tr('Bolded all character names in this page!', 'এই পৃষ্ঠার সব ক্যারেক্টারের নাম মোটা করা হয়েছে!'),
      'success'
    );
  };

  const words = countWords(contentDraft);
  const chars = contentDraft.length;
  const charNamesList = projChars.map((c) => c.name);

  return (
    <div className="mx-auto max-w-[1400px] space-y-4 pb-10">
      {/* Top Breadcrumb + Page Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white/95 px-4 py-3 dark:border-[#252734] dark:bg-[#13141B]/95">
        <div className="min-w-0">
          <div className="truncate text-xs text-neutral-500 dark:text-neutral-400">
            {project.title} / {currentSeason?.title || 'Season'} / {currentEpisode?.title || 'Episode'}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono font-semibold text-[#FF2D46] tabular-nums">
              Page {String(currentPage.pageNumber).padStart(2, '0')} / {epPages.length}
            </span>
            <span aria-hidden="true" className="text-neutral-400">·</span>
            <span className="text-neutral-600 dark:text-neutral-300">
              {dirty ? t.unsavedEdits : `${t.savedLabel} ${formatDateTime(lastSavedAt)}`}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => prevPage && onSelectPage(prevPage.id)}
            disabled={!prevPage}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-neutral-300 px-3 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-35 dark:border-[#252734] dark:text-neutral-300 dark:hover:bg-[#1A1C26] cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            {t.prevPage}
          </button>
          <button
            onClick={() => nextPage && onSelectPage(nextPage.id)}
            disabled={!nextPage}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-neutral-300 px-3 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-35 dark:border-[#252734] dark:text-neutral-300 dark:hover:bg-[#1A1C26] cursor-pointer"
          >
            {t.nextPage}
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() =>
              currentSeason && currentEpisode && onAddPage(currentSeason.id, currentEpisode.id, '')
            }
            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-neutral-300 px-3 text-xs font-medium text-neutral-700 hover:border-[#FF2D46] dark:border-[#252734] dark:text-neutral-300 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.newPage}
          </button>
          <button
            onClick={handleManualSave}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#FF2D46] px-4 text-xs font-semibold text-white hover:bg-[#E0243C] cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            {isOriginalLang ? t.saveBtn : t.saveTranslationBtn}
          </button>
        </div>
      </div>

      {/* Per-Page Language Switcher Bar (Available directly on EVERY story page!) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white/95 px-4 py-2.5 dark:border-[#252734] dark:bg-[#13141B]/95">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
            {t.pageLanguageLabel}:
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {quickLanguages.map((langName) => {
              const meta = getLanguageMeta(langName);
              const isOrig = langName === project.primaryLanguage;
              const active = langName === pageLanguage;
              return (
                <button
                  key={langName}
                  onClick={() => setPageLanguage(langName)}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#FF2D46] text-white'
                      : 'border border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-[#FF2D46]/60 dark:border-[#252734] dark:bg-[#1A1C26] dark:text-neutral-200'
                  }`}
                >
                  <span className="font-story">{meta.nativeName}</span>
                  {isOrig && (
                    <span className={`text-[10px] ${active ? 'text-white/85' : 'text-neutral-500'}`}>
                      ({t.originalText})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <LanguageSwitcher
            value={pageLanguage}
            onChange={(lang) => setPageLanguage(lang)}
            label={t.pageLanguageLabel}
            compact
            align="left"
          />
        </div>

        {!isOriginalLang && (
          <button
            onClick={handleInlineTranslate}
            disabled={translatingPage}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#FF2D46]/60 bg-[#FF2D46]/10 px-3.5 text-xs font-semibold text-[#FF2D46] hover:bg-[#FF2D46] hover:text-white disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            {translatingPage ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Languages className="h-3.5 w-3.5" />
            )}
            {translatingPage ? t.translating : `${t.translatePageBtn} → ${activeLangMeta.nativeName}`}
          </button>
        )}
      </div>

      {/* Main Editor + Assistant Split */}
      <div className="grid gap-5 lg:grid-cols-12 items-start">
        <section className="lg:col-span-7 xl:col-span-8 flex flex-col overflow-hidden rounded-3xl border border-neutral-200 bg-white dark:border-[#252734] dark:bg-[#13141B]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-5 py-3.5 dark:border-[#252734]">
            <input
              type="text"
              value={titleDraft}
              onChange={(e) => {
                setTitleDraft(e.target.value);
                setDirty(true);
              }}
              placeholder={t.pageTitlePlaceholder}
              className="font-story min-w-[180px] flex-1 bg-transparent text-base font-semibold text-neutral-900 outline-none placeholder:text-neutral-400 dark:text-white"
            />
            <div className="flex items-center gap-1">
              <button
                onClick={() => onListenPage(currentPage, pageLanguage, contentDraft)}
                title={t.listenBtn}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#FF2D46]/12 px-3 text-xs font-semibold text-[#FF2D46] hover:bg-[#FF2D46] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span className="font-story">{t.listenBtn}</span>
              </button>
              <button
                onClick={toggleRecording}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  recording
                    ? 'bg-[#FF2D46] text-white'
                    : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-[#1A1C26]'
                }`}
              >
                {recording ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                {recording ? t.stopBtn : t.dictateBtn}
              </button>
              <button
                onClick={async () => {
                  await navigator.clipboard.writeText(contentDraft);
                  onNotify(`${t.copyBtn} ✓`, 'success');
                }}
                title={t.copyBtn}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 dark:hover:bg-[#1A1C26] cursor-pointer"
              >
                <Copy className="h-4 w-4" />
              </button>
              <button
                onClick={async () => {
                  const res = await shareText(
                    `${project.title} — Page ${currentPage.pageNumber} (${pageLanguage})`,
                    contentDraft
                  );
                  onNotify(res === 'shared' ? 'Shared.' : 'Copied for sharing.', 'success');
                }}
                title="Share"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 dark:hover:bg-[#1A1C26] cursor-pointer"
              >
                <Share2 className="h-4 w-4" />
              </button>
              <button
                onClick={() => {
                  exportPageTxt(project, currentEpisode, currentPage, pageLanguage, contentDraft);
                  onNotify(`Downloaded TXT (${pageLanguage}).`, 'success');
                }}
                title="Download TXT"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 dark:hover:bg-[#1A1C26] cursor-pointer"
              >
                <Download className="h-4 w-4" />
              </button>
            </div>
          </div>

          {!isOriginalLang && !existingTranslation && !contentDraft && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 bg-neutral-50 px-5 py-3 text-xs dark:border-[#252734] dark:bg-[#181A24]">
              <span className="text-neutral-600 dark:text-neutral-300">
                No {activeLangMeta.name} ({activeLangMeta.nativeName}) version yet for this page. Original {origLangMeta.nativeName} stays safe.
              </span>
              <button
                onClick={handleInlineTranslate}
                disabled={translatingPage}
                className="rounded-lg bg-[#FF2D46] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                {translatingPage ? t.translating : t.translatePageBtn}
              </button>
            </div>
          )}

          {(recording || transcriptDraft) && (
            <div className="border-b border-neutral-200 bg-neutral-50 px-5 py-3 dark:border-[#252734] dark:bg-[#181A24]">
              <div className="flex items-center justify-between text-xs font-medium text-neutral-700 dark:text-neutral-200">
                <span>
                  {recording ? `Listening (${activeLangMeta.nativeName})...` : 'Review dictation:'}
                </span>
                {transcriptDraft && (
                  <button
                    onClick={() => setTranscriptDraft('')}
                    className="text-neutral-400 hover:text-[#FF2D46] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <textarea
                rows={2}
                value={transcriptDraft}
                onChange={(e) => setTranscriptDraft(e.target.value)}
                className="font-story mt-2 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 outline-none dark:border-[#252734] dark:bg-[#0D0E13] dark:text-white"
              />
              <div className="mt-2 flex justify-end">
                <button
                  onClick={insertTranscript}
                  disabled={!transcriptDraft.trim()}
                  className="rounded-lg bg-[#FF2D46] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                >
                  Insert
                </button>
              </div>
            </div>
          )}

          {/* Character Quick-Insert & Bold Styling Toolbar */}
          <div className="border-b border-neutral-200 bg-neutral-50/90 px-4 py-2.5 space-y-2.5 dark:border-[#252734] dark:bg-[#0D0E13]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditorMode('write')}
                  className={`font-story inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    editorMode === 'write'
                      ? 'bg-[#FF2D46] text-white'
                      : 'border border-neutral-200 bg-white text-neutral-700 hover:border-[#FF2D46] dark:border-[#252734] dark:bg-[#13141B] dark:text-neutral-300'
                  }`}
                >
                  <PenLine className="h-3.5 w-3.5" />
                  {tr('Write', 'লিখুন')}
                </button>
                <button
                  type="button"
                  onClick={() => setEditorMode('preview')}
                  className={`font-story inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    editorMode === 'preview'
                      ? 'bg-[#FF2D46] text-white'
                      : 'border border-neutral-200 bg-white text-neutral-700 hover:border-[#FF2D46] dark:border-[#252734] dark:bg-[#13141B] dark:text-neutral-300'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  {tr('Styled View', 'ডিজাইন প্রিভিউ')}
                </button>

                <button
                  type="button"
                  onClick={handleBoldSelection}
                  title={tr('Make selected text bold', 'সিলেক্ট করা লেখা মোটা করুন')}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-bold text-neutral-800 hover:border-[#FF2D46] hover:text-[#FF2D46] dark:border-[#252734] dark:bg-[#13141B] dark:text-white cursor-pointer"
                >
                  <Bold className="h-3.5 w-3.5" />
                  <span className="font-story">{tr('Bold', 'মোটা')}</span>
                </button>

                {projChars.length > 0 && (
                  <button
                    type="button"
                    onClick={handleAutoBoldCharacters}
                    className="font-story inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#FF2D46]/40 bg-[#FF2D46]/10 px-2.5 text-xs font-semibold text-[#FF2D46] hover:bg-[#FF2D46] hover:text-white transition-colors cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" />
                    {tr('Auto-Bold Names', 'সব নাম মোটা')}
                  </button>
                )}
              </div>

              {editorMode === 'write' ? (
                <div className="flex items-center gap-1 rounded-lg border border-neutral-200 bg-white p-0.5 dark:border-[#252734] dark:bg-[#13141B]">
                  {(
                    [
                      { id: 'bold', label: tr('Bold', 'মোটা') },
                      { id: 'dialogue', label: tr('Name:', 'নাম:') },
                      { id: 'badge', label: tr('【Box】', '【বক্স】') },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setInsertStyle(st.id)}
                      className={`font-story rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        insertStyle === st.id
                          ? 'bg-[#FF2D46] text-white'
                          : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-1 rounded-lg border border-neutral-200 bg-white p-0.5 dark:border-[#252734] dark:bg-[#13141B]">
                  {(
                    [
                      { id: 'classic', label: tr('Classic', 'ক্লাসিক') },
                      { id: 'manga', label: tr('Manga', 'মাঙ্গা') },
                      { id: 'glow', label: tr('Card', 'কার্ড') },
                    ] as const
                  ).map((ds) => (
                    <button
                      key={ds.id}
                      type="button"
                      onClick={() => setPreviewDesign(ds.id)}
                      className={`font-story rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        previewDesign === ds.id
                          ? 'bg-[#FF2D46] text-white'
                          : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                      }`}
                    >
                      {ds.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Tappable Character Name Chips */}
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              <span className="font-story inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 shrink-0">
                <Users className="h-3.5 w-3.5 text-[#FF2D46]" />
                {tr('Characters:', 'ক্যারেক্টার:')}
              </span>

              {projChars.length === 0 ? (
                <button
                  type="button"
                  onClick={() => onOpenCharacters?.()}
                  className="font-story inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-dashed border-[#FF2D46]/50 bg-[#FF2D46]/8 px-2.5 text-[11px] font-semibold text-[#FF2D46] hover:bg-[#FF2D46]/15 cursor-pointer shrink-0"
                >
                  <Plus className="h-3 w-3" />
                  {tr('Add characters to insert bold names', 'মোটা নাম বসাতে আগে ক্যারেক্টার যোগ করুন')}
                </button>
              ) : (
                projChars.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => handleInsertCharacter(ch)}
                    title={tr(`Insert bold name: ${ch.name}`, `মোটা নাম বসান: ${ch.name}`)}
                    className="font-story inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-neutral-200 bg-white pl-1 pr-2.5 py-0.5 text-xs font-extrabold text-neutral-900 hover:border-[#FF2D46] hover:text-[#FF2D46] active:scale-95 transition-all dark:border-[#252734] dark:bg-[#13141B] dark:text-white shrink-0 cursor-pointer"
                  >
                    {ch.image ? (
                      <img
                        src={ch.image}
                        alt={ch.name}
                        className="h-5 w-5 rounded-md object-cover shrink-0"
                      />
                    ) : (
                      <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#FF2D46]/15 text-[10px] font-bold text-[#FF2D46] shrink-0">
                        {ch.name.trim()[0] || '?'}
                      </span>
                    )}
                    <span className="font-extrabold tracking-tight">{ch.name}</span>
                  </button>
                ))
              )}
            </div>
          </div>

          {editorMode === 'write' ? (
            <textarea
              ref={editorRef}
              dir={activeLangMeta.dir}
              value={contentDraft}
              onChange={(e) => {
                setContentDraft(e.target.value);
                setDirty(true);
              }}
              style={{ fontSize: `${editorFontSize}px` }}
              placeholder={
                isOriginalLang
                  ? tr(
                      `Write in ${origLangMeta.nativeName}... Tap a character above to insert a bold styled name.`,
                      `${origLangMeta.nativeName}-এ লিখুন... উপরের ক্যারেক্টার ট্যাপ করলেই মোটা ও ডিজাইন করা নাম বসে যাবে।`
                    )
                  : `Write or translate into ${activeLangMeta.nativeName} (${activeLangMeta.name})...`
              }
              className="font-story min-h-[470px] w-full flex-1 resize-y bg-transparent p-6 sm:p-8 leading-[1.9] text-neutral-900 outline-none placeholder:text-neutral-400 dark:text-[#F4F5F8]"
            />
          ) : (
            <div
              dir={activeLangMeta.dir}
              style={{ fontSize: `${editorFontSize}px` }}
              className="font-story min-h-[470px] flex-1 space-y-4 p-6 sm:p-8 leading-[1.95] text-neutral-900 dark:text-[#F4F5F8]"
            >
              {!contentDraft.trim() ? (
                <p className="text-sm text-neutral-400">
                  {tr('Nothing to preview yet. Write your story first.', 'প্রিভিউ দেখার জন্য আগে কিছু লিখুন।')}
                </p>
              ) : (
                contentDraft.split(/\n+/).map((para, pIdx) => {
                  const segments = parseFormattedSegments(para, charNamesList);
                  const startsWithSpeaker =
                    segments.length > 0 &&
                    (segments[0].kind === 'speaker' || segments[0].kind === 'badge');
                  return (
                    <div
                      key={pIdx}
                      className={
                        previewDesign === 'glow' && startsWithSpeaker
                          ? 'rounded-2xl border border-[#FF2D46]/25 bg-[#FF2D46]/6 px-4 py-3'
                          : previewDesign === 'manga' && startsWithSpeaker
                          ? 'border-l-4 border-[#FF2D46] pl-4 py-1'
                          : ''
                      }
                    >
                      {segments.map((seg, sIdx) => {
                        if (seg.kind === 'badge') {
                          return (
                            <span
                              key={sIdx}
                              className="mr-2 inline-flex items-center rounded-md border border-[#FF2D46]/40 bg-[#FF2D46]/15 px-2.5 py-0.5 text-[0.95em] font-extrabold tracking-wide text-[#FF2D46]"
                            >
                              {seg.text}
                            </span>
                          );
                        }
                        if (seg.kind === 'speaker') {
                          return (
                            <strong
                              key={sIdx}
                              className={
                                previewDesign === 'manga'
                                  ? 'mr-2 inline-block rounded bg-[#FF2D46] px-2 py-0.5 text-[0.92em] font-extrabold text-white tracking-wide'
                                  : previewDesign === 'glow'
                                  ? 'mr-2 font-extrabold text-[1.06em] text-[#FF2D46]'
                                  : 'mr-1.5 font-extrabold text-[1.05em] text-neutral-950 underline decoration-[#FF2D46]/60 decoration-2 underline-offset-4 dark:text-white'
                              }
                            >
                              {seg.text}
                            </strong>
                          );
                        }
                        if (seg.kind === 'bold') {
                          return (
                            <strong
                              key={sIdx}
                              className={
                                previewDesign === 'classic'
                                  ? 'font-extrabold text-[1.03em] text-neutral-950 dark:text-white'
                                  : 'font-extrabold text-[1.04em] text-[#D61F3C] dark:text-[#FF5C72]'
                              }
                            >
                              {seg.text}
                            </strong>
                          );
                        }
                        return <span key={sIdx}>{seg.text}</span>;
                      })}
                    </div>
                  );
                })
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 px-6 py-3 text-xs tabular-nums text-neutral-500 dark:border-[#252734] dark:text-neutral-400">
            <div className="flex items-center gap-3 font-mono">
              <span>{words.toLocaleString()} {t.wordsUnit}</span>
              <span aria-hidden="true">·</span>
              <span>{chars.toLocaleString()} {t.charsUnit}</span>
              <span aria-hidden="true">·</span>
              <span className="font-story">{activeLangMeta.nativeName}</span>
            </div>
            <div>
              {formatDateTime(lastSavedAt)}
            </div>
          </div>
        </section>

        {/* Right Side Studio Drawer */}
        <aside className="lg:col-span-5 xl:col-span-4 overflow-hidden rounded-3xl border border-neutral-200 bg-white dark:border-[#252734] dark:bg-[#13141B]">
          <div className="grid grid-cols-3 border-b border-neutral-200 bg-neutral-50 p-1.5 dark:border-[#252734] dark:bg-[#0D0E13]">
            {[
              { id: 'ai' as const, label: t.aiWriterTab, icon: Wand2 },
              { id: 'images' as const, label: `${t.panelsTab} (${currentPage.images.length})`, icon: ImagePlus },
              { id: 'history' as const, label: `${t.historyTab} (${currentPage.versions.length})`, icon: History },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = drawerTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setDrawerTab(tab.id)}
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white text-neutral-900 shadow-sm dark:bg-[#1A1C26] dark:text-white'
                      : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="p-5 space-y-4">
            {drawerTab === 'ai' && (
              <>
                <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                  <span>{projChars.length} {t.navCharacters}</span>
                  <span className="font-story font-semibold text-[#FF2D46]">{activeLangMeta.nativeName}</span>
                </div>

                <textarea
                  rows={2}
                  value={aiDirection}
                  onChange={(e) => setAiDirection(e.target.value)}
                  placeholder="Direction / prompt..."
                  className="font-story w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3.5 py-2.5 text-xs text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#252734] dark:bg-[#0D0E13] dark:text-white"
                />

                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { action: 'improve', label: t.improveWriting },
                      { action: 'continue', label: t.continueStory },
                      { action: 'dialogue', label: t.generateDialogue },
                      { action: 'scene', label: t.createScene },
                      { action: 'ideas', label: t.suggestIdeas },
                      { action: 'titles', label: t.suggestTitles },
                    ] as const
                  ).map((btn) => (
                    <button
                      key={btn.action}
                      onClick={() => handleAiAction(btn.action)}
                      disabled={aiLoading !== null}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-neutral-50 px-2.5 py-2 text-xs font-semibold text-neutral-800 transition-colors hover:border-[#FF2D46] hover:text-[#FF2D46] disabled:opacity-50 dark:border-[#252734] dark:bg-[#1A1C26] dark:text-neutral-100 cursor-pointer"
                    >
                      {aiLoading === btn.action ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FF2D46]" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 text-[#FF2D46]" />
                      )}
                      {btn.label}
                    </button>
                  ))}
                </div>

                {aiResult && (
                  <div className="rounded-2xl border border-[#FF2D46]/40 bg-[#FF2D46]/6 p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#FF2D46]">
                      <span>AI · {aiResult.action}</span>
                      <button
                        onClick={() => setAiResult(null)}
                        className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div
                      dir={activeLangMeta.dir}
                      className="font-story max-h-64 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-neutral-800 dark:text-neutral-200"
                    >
                      {aiResult.text}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={applyAiAppend}
                        className="rounded-lg bg-[#FF2D46] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        {t.appendBelow}
                      </button>
                      <button
                        onClick={applyAiReplace}
                        className="rounded-lg border border-[#FF2D46]/60 px-3 py-1.5 text-xs font-semibold text-[#FF2D46] cursor-pointer"
                      >
                        {t.replaceOriginal}
                      </button>
                      <button
                        onClick={async () => {
                          await navigator.clipboard.writeText(aiResult.text);
                          onNotify(`${t.copyBtn} ✓`, 'success');
                        }}
                        className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs text-neutral-700 dark:border-[#252734] dark:text-neutral-300 cursor-pointer"
                      >
                        {t.copyBtn}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {drawerTab === 'images' && (
              <div className="space-y-3">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleImageUpload}
                  className="hidden"
                />
                <button
                  onClick={() => imageInputRef.current?.click()}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-neutral-400 px-4 py-3 text-xs font-semibold text-neutral-700 hover:border-[#FF2D46] hover:text-[#FF2D46] dark:border-[#3A3D4E] dark:text-neutral-300 cursor-pointer"
                >
                  <ImagePlus className="h-4 w-4" />
                  Attach Manga Panels
                </button>
                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {currentPage.images.map((img) => (
                    <div
                      key={img.id}
                      className="overflow-hidden rounded-xl border border-neutral-200 dark:border-[#252734]"
                    >
                      <button onClick={() => setLightboxImage(img)} className="block w-full cursor-zoom-in">
                        <StudioImage src={img.dataUrl} alt={img.caption} className="h-40 w-full object-cover" />
                      </button>
                      <div className="flex items-center gap-2 p-2">
                        <input
                          value={img.caption}
                          onChange={(e) =>
                            onUpdatePage({
                              ...currentPage,
                              images: currentPage.images.map((im) =>
                                im.id === img.id ? { ...im, caption: e.target.value } : im
                              ),
                              updatedAt: Date.now(),
                            })
                          }
                          className="flex-1 bg-transparent text-xs text-neutral-800 outline-none dark:text-neutral-200"
                        />
                        <button
                          onClick={() =>
                            onUpdatePage({
                              ...currentPage,
                              images: currentPage.images.filter((im) => im.id !== img.id),
                              updatedAt: Date.now(),
                            })
                          }
                          className="flex h-7 w-7 items-center justify-center rounded text-neutral-500 hover:text-[#FF2D46] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {drawerTab === 'history' && (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
                {[...currentPage.versions]
                  .sort((a, b) => b.savedAt - a.savedAt)
                  .map((ver) => (
                    <div
                      key={ver.id}
                      className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-[#252734] dark:bg-[#0D0E13]"
                    >
                      <div className="flex items-center justify-between text-[11px] text-neutral-500">
                        <span>{ver.note}</span>
                        <span className="tabular-nums">{formatDateTime(ver.savedAt)}</span>
                      </div>
                      <p className="font-story mt-1.5 line-clamp-2 text-xs text-neutral-700 dark:text-neutral-300">
                        {ver.content || '(empty)'}
                      </p>
                      <button
                        onClick={() => {
                          setPageLanguage(project.primaryLanguage);
                          setContentDraft(ver.content);
                          setDirty(true);
                          onNotify('Restored into editor.', 'info');
                        }}
                        className="mt-2 text-xs font-semibold text-[#FF2D46] hover:underline cursor-pointer"
                      >
                        Restore
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightboxImage(null)}
        >
          <button
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white cursor-pointer"
            onClick={() => setLightboxImage(null)}
          >
            <X className="h-5 w-5" />
          </button>
          <div className="max-h-[90vh] max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <StudioImage
              src={lightboxImage.dataUrl}
              alt={lightboxImage.caption}
              className="max-h-[82vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};
