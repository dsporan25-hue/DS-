import React, { useState } from 'react';
import { Check, Languages, Loader2, Save, Trash2 } from 'lucide-react';
import {
  Character,
  Episode,
  PageTranslation,
  Project,
  SUPPORTED_LANGUAGES,
  Season,
  StoryPage,
  getLanguageMeta,
} from '../types';
import { callAiTranslate } from '../lib/api';

interface TranslationStudioViewProps {
  project: Project | null;
  seasons: Season[];
  episodes: Episode[];
  pages: StoryPage[];
  characters: Character[];
  translations: PageTranslation[];
  isOffline: boolean;
  uiLanguage: string;
  onSaveTranslation: (t: PageTranslation) => void;
  onDeleteTranslation: (id: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'error' | 'success') => void;
}

type Scope = 'page' | 'episode' | 'season' | 'project';

export const TranslationStudioView: React.FC<TranslationStudioViewProps> = ({
  project,
  seasons,
  episodes,
  pages,
  characters,
  translations,
  isOffline,
  uiLanguage,
  onSaveTranslation,
  onDeleteTranslation,
  onNotify,
}) => {
  const isBn = uiLanguage === 'Bengali';
  const tr = (en: string, bn: string) => (isBn ? bn : en);
  const projSeasons = project ? seasons.filter((s) => s.projectId === project.id) : [];
  const projEpisodes = project ? episodes.filter((e) => e.projectId === project.id) : [];
  const projPages = project ? pages.filter((p) => p.projectId === project.id) : [];
  const projChars = project ? characters.filter((c) => c.projectId === project.id) : [];

  const [scope, setScope] = useState<Scope>('page');
  const [selectedSeasonId, setSelectedSeasonId] = useState(projSeasons[0]?.id || '');
  const [selectedEpisodeId, setSelectedEpisodeId] = useState(projEpisodes[0]?.id || '');
  const [selectedPageId, setSelectedPageId] = useState(projPages[0]?.id || '');
  const [targetLanguages, setTargetLanguages] = useState<string[]>(['English', 'Japanese']);
  const [previewLang, setPreviewLang] = useState('English');
  const [translating, setTranslating] = useState(false);
  const [progress, setProgress] = useState('');
  const [manualEdits, setManualEdits] = useState<Record<string, string>>({});

  if (!project) {
    return (
      <div className="font-story mx-auto max-w-4xl py-16 text-center text-sm text-neutral-500">
        {tr(
          'Select or create a story project first to use the Translation Studio.',
          'অনুবাদ স্টুডিও ব্যবহার করতে প্রথমে একটি গল্প তৈরি বা নির্বাচন করুন।'
        )}
      </div>
    );
  }

  const activeSeasonId = selectedSeasonId || projSeasons[0]?.id || '';
  const activeEpisodeId = selectedEpisodeId || projEpisodes[0]?.id || '';
  const activePage = projPages.find((p) => p.id === selectedPageId) || projPages[0];

  const toggleTarget = (langName: string) => {
    setTargetLanguages((prev) =>
      prev.includes(langName) ? prev.filter((l) => l !== langName) : [...prev, langName]
    );
    setPreviewLang(langName);
  };

  const getTargetPages = (): StoryPage[] => {
    if (scope === 'page') return activePage ? [activePage] : [];
    if (scope === 'episode')
      return projPages.filter((p) => p.episodeId === activeEpisodeId && p.content.trim());
    if (scope === 'season')
      return projPages.filter((p) => p.seasonId === activeSeasonId && p.content.trim());
    return projPages.filter((p) => p.content.trim());
  };

  const handleTranslate = async () => {
    if (isOffline) {
      onNotify('Gemini translation requires an internet connection.', 'error');
      return;
    }
    if (!targetLanguages.length) {
      onNotify('Select at least one target language.', 'error');
      return;
    }
    const targetPages = getTargetPages();
    if (!targetPages.length) {
      onNotify('Selected scope has no written text to translate.', 'error');
      return;
    }

    setTranslating(true);
    let completed = 0;
    const total = targetPages.length * targetLanguages.length;

    try {
      for (const lang of targetLanguages) {
        if (lang === project.primaryLanguage) continue;
        for (const page of targetPages) {
          setProgress(`Translating Page ${page.pageNumber} → ${lang} (${completed + 1}/${total})`);
          const translated = await callAiTranslate({
            text: page.content,
            sourceLanguage: project.primaryLanguage,
            targetLanguage: lang,
            characters: projChars,
            contextSummary: project.worldSetting || project.synopsis,
          });
          const record: PageTranslation = {
            id: `${page.id}__${lang}`,
            pageId: page.id,
            projectId: project.id,
            seasonId: page.seasonId,
            episodeId: page.episodeId,
            language: lang,
            translatedContent: translated,
            sourceUpdatedAt: page.updatedAt,
            updatedAt: Date.now(),
          };
          onSaveTranslation(record);
          completed++;
        }
      }
      onNotify(
        `Saved ${completed} translation${completed === 1 ? '' : 's'} separately. Original ${project.primaryLanguage} text is untouched.`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Translation failed.', 'error');
    } finally {
      setTranslating(false);
      setProgress('');
    }
  };

  const activeTranslation = activePage
    ? translations.find((t) => t.pageId === activePage.id && t.language === previewLang)
    : undefined;
  const draftKey = activePage ? `${activePage.id}__${previewLang}` : '';
  const displayedTranslation =
    draftKey in manualEdits ? manualEdits[draftKey] : activeTranslation?.translatedContent || '';
  const previewMeta = getLanguageMeta(previewLang);
  const origMeta = getLanguageMeta(project.primaryLanguage);

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <div>
        <p className="text-xs font-medium text-[#FF2D46]">{project.title}</p>
        <h1 className="font-display font-story text-3xl sm:text-4xl font-bold text-neutral-900 dark:text-white">
          {tr('Multilingual Translation Studio', 'বহুভাষিক অনুবাদ স্টুডিও')}
        </h1>
        <p className="font-story mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          {tr(
            `Every language is saved independently. Your original ${project.primaryLanguage} manuscript is never overwritten, and ${projChars.length} character names stay locked.`,
            `প্রতিটি ভাষার অনুবাদ আলাদাভাবে সংরক্ষিত হয়। আপনার মূল ${project.primaryLanguage} লেখা কখনো বদলে যায় না এবং ${projChars.length}টি চরিত্রের নাম স্থির থাকে।`
          )}
        </p>
      </div>

      {/* Scope & Target Languages */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-5 dark:border-[#26262D] dark:bg-[#121215]">
        <div className="grid gap-4 md:grid-cols-12 items-end">
          <div className="md:col-span-5">
            <label className="font-story mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {tr('Translation Scope', 'অনুবাদের পরিধি')}
            </label>
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-neutral-100 p-1 dark:bg-[#0A0A0B]">
              {(['page', 'episode', 'season', 'project'] as Scope[]).map((sc) => (
                <button
                  key={sc}
                  onClick={() => setScope(sc)}
                  className={`font-story min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    scope === sc
                      ? 'bg-white text-neutral-900 shadow-sm dark:bg-[#1A1A1F] dark:text-white'
                      : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400'
                  }`}
                >
                  {sc === 'page'
                    ? tr('Page', 'পৃষ্ঠা')
                    : sc === 'episode'
                    ? tr('Episode', 'পর্ব')
                    : sc === 'season'
                    ? tr('Season', 'সিজন')
                    : tr('Project', 'পুরো গল্প')}
                </button>
              ))}
            </div>
          </div>

          {scope === 'season' && (
            <div className="md:col-span-4">
              <label className="mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Season
              </label>
              <select
                value={activeSeasonId}
                onChange={(e) => setSelectedSeasonId(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-sm dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
              >
                {projSeasons.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {scope === 'episode' && (
            <div className="md:col-span-4">
              <label className="mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Episode
              </label>
              <select
                value={activeEpisodeId}
                onChange={(e) => setSelectedEpisodeId(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-sm dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
              >
                {projEpisodes.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {scope === 'page' && (
            <div className="md:col-span-4">
              <label className="mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Page
              </label>
              <select
                value={activePage?.id || ''}
                onChange={(e) => setSelectedPageId(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-sm dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
              >
                {projPages.map((p) => {
                  const ep = projEpisodes.find((e) => e.id === p.episodeId);
                  return (
                    <option key={p.id} value={p.id}>
                      {ep?.title || 'Ep'} — Page {String(p.pageNumber).padStart(2, '0')}
                      {p.title ? `: ${p.title}` : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          <div className="md:col-span-3 flex justify-end">
            <button
              onClick={handleTranslate}
              disabled={translating || targetLanguages.length === 0}
              className="inline-flex min-h-[44px] w-full md:w-auto items-center justify-center gap-2 rounded-xl bg-[#FF2D46] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E0243C] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              {translating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Languages className="h-4 w-4" />
              )}
              {translating
                ? tr('Translating...', 'অনুবাদ হচ্ছে...')
                : `${tr('Translate', 'অনুবাদ করুন')} (${targetLanguages.length})`}
            </button>
          </div>
        </div>

        {progress && (
          <div className="text-xs font-medium text-[#FF2D46]">{progress}</div>
        )}

        <div>
          <div className="font-story mb-2 text-xs font-semibold text-neutral-700 dark:text-neutral-300">
            {tr('Target Languages (select one or multiple)', 'যে ভাষায় অনুবাদ করবেন (এক বা একাধিক বাছাই করুন)')}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {SUPPORTED_LANGUAGES.filter((l) => l.name !== project.primaryLanguage).map((lang) => {
              const selected = targetLanguages.includes(lang.name);
              return (
                <button
                  key={lang.code}
                  onClick={() => toggleTarget(lang.name)}
                  className={`flex min-h-[42px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#FF2D46] bg-[#FF2D46]/10 text-neutral-900 dark:text-white'
                      : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-neutral-300'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{lang.name}</div>
                    <div className="font-story truncate text-[11px] opacity-75">{lang.nativeName}</div>
                  </div>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#FF2D46]" />}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Side-by-Side Original vs Editable Translation */}
      {activePage && (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden dark:border-[#26262D] dark:bg-[#121215]">
            <div className="flex items-center justify-between border-b border-neutral-200 bg-neutral-50 px-4 py-3 dark:border-[#26262D] dark:bg-[#16161B]">
              <span className="font-story text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                {tr('Original', 'মূল')} · {origMeta.name} ({origMeta.nativeName}) — {tr('Read-only', 'শুধু পড়া')}
              </span>
              <span className="font-mono text-xs text-neutral-500">
                Page {String(activePage.pageNumber).padStart(2, '0')}
              </span>
            </div>
            <div
              dir={origMeta.dir}
              className="font-story min-h-[280px] whitespace-pre-wrap p-5 text-sm leading-[1.85] text-neutral-800 dark:text-neutral-200"
            >
              {activePage.content || tr('(Empty original page)', '(মূল পৃষ্ঠাটি খালি)')}
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden dark:border-[#26262D] dark:bg-[#121215]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 bg-neutral-50 px-4 py-2.5 dark:border-[#26262D] dark:bg-[#16161B]">
              <div className="flex items-center gap-2">
                <span className="font-story text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                  {tr('Translation:', 'অনুবাদ:')}
                </span>
                <select
                  value={previewLang}
                  onChange={(e) => setPreviewLang(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs font-medium dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
                >
                  {SUPPORTED_LANGUAGES.filter((l) => l.name !== project.primaryLanguage).map((l) => (
                    <option key={l.code} value={l.name}>
                      {l.name} ({l.nativeName})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    onSaveTranslation({
                      id: `${activePage.id}__${previewLang}`,
                      pageId: activePage.id,
                      projectId: project.id,
                      seasonId: activePage.seasonId,
                      episodeId: activePage.episodeId,
                      language: previewLang,
                      translatedContent: displayedTranslation,
                      sourceUpdatedAt: activePage.updatedAt,
                      updatedAt: Date.now(),
                    });
                    onNotify(`Saved ${previewLang} translation.`, 'success');
                  }}
                  className="font-story inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#FF2D46] px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                >
                  <Save className="h-3 w-3" />
                  {tr('Save Edit', 'সংরক্ষণ করুন')}
                </button>
                {activeTranslation && (
                  <button
                    onClick={() => {
                      onDeleteTranslation(activeTranslation.id);
                      setManualEdits((prev) => {
                        const copy = { ...prev };
                        delete copy[draftKey];
                        return copy;
                      });
                    }}
                    title="Delete translation"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-red-500/10 hover:text-[#FF2D46] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <textarea
              dir={previewMeta.dir}
              value={displayedTranslation}
              onChange={(e) =>
                setManualEdits((prev) => ({ ...prev, [draftKey]: e.target.value }))
              }
              placeholder={`No ${previewLang} translation saved yet. Click Translate above or type your own translation manually.`}
              className="font-story min-h-[280px] w-full resize-y bg-transparent p-5 text-sm leading-[1.85] text-neutral-900 outline-none placeholder:text-neutral-400 dark:text-white"
            />
          </div>
        </section>
      )}
    </div>
  );
};
