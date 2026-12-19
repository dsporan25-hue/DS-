import React from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Download,
  Languages,
  PenLine,
  Plus,
  Users,
  Volume2,
} from 'lucide-react';
import {
  ActiveView,
  Character,
  Episode,
  PageTranslation,
  Project,
  Season,
  StoryPage,
  countWords,
  formatRelativeDate,
} from '../types';
import { UiStrings } from '../lib/i18n';
import { StudioImage } from './StudioImage';
import { STUDIO_IMAGES } from '../lib/db';

interface DashboardViewProps {
  projects: Project[];
  activeProject: Project | null;
  characters: Character[];
  seasons: Season[];
  episodes: Episode[];
  pages: StoryPage[];
  translations: PageTranslation[];
  t: UiStrings;
  uiLanguage?: string;
  onNavigate: (view: ActiveView) => void;
  onOpenCreateStory: () => void;
  onSelectProjectAndOpen: (projectId: string, pageId?: string) => void;
  onListenPage: (page: StoryPage) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  projects,
  activeProject,
  characters,
  seasons,
  episodes,
  pages,
  translations,
  t,
  uiLanguage,
  onNavigate,
  onOpenCreateStory,
  onSelectProjectAndOpen,
  onListenPage,
}) => {
  const isBn = uiLanguage === 'Bengali';
  const totalWords = pages.reduce((sum, p) => sum + countWords(p.content), 0);
  const projectPages = activeProject ? pages.filter((p) => p.projectId === activeProject.id) : [];
  const latestPage = [...projectPages].sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const recentPages = [...pages].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5);
  const uniqueLangs = new Set<string>([
    ...projects.map((p) => p.primaryLanguage),
    ...translations.map((tr) => tr.language),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-10 pb-10">
      {/* Redesigned Full-Bleed Cinematic Hero */}
      {activeProject ? (
        <section className="relative overflow-hidden rounded-3xl border border-neutral-200/80 bg-[#0D0E13] dark:border-[#252734]">
          <div className="absolute inset-0">
            <StudioImage
              src={activeProject.coverImage}
              alt={`${activeProject.title} key visual`}
              fallbackTitle={activeProject.title}
              className="h-full w-full object-cover object-center opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#07070A] via-[#07070A]/85 to-[#07070A]/30" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#07070A] via-transparent to-transparent" />
          </div>

          <div className="relative z-10 flex flex-col justify-between gap-8 p-7 sm:p-10 lg:min-h-[300px] lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <div className="text-xs font-semibold tracking-wide text-[#FF6B7D]">
                {t.activeProjectLabel} · {activeProject.primaryLanguage} · {activeProject.genre}
                {activeProject.authorName
                  ? ` · ${isBn ? 'লেখক' : 'By'} ${activeProject.authorName}`
                  : ''}
              </div>
              <h1 className="mt-2 font-display text-5xl sm:text-6xl font-bold leading-[0.96] tracking-tight text-white">
                {activeProject.title}
              </h1>
              <p className="font-story mt-3 max-w-xl text-sm sm:text-base leading-relaxed text-neutral-300">
                {activeProject.synopsis ||
                  (isBn
                    ? 'আপনার পরবর্তী মাঙ্গা পর্ব লেখা শুরু করতে এডিটর খুলুন।'
                    : 'Open the editor to start writing your next manga episode.')}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  onClick={() => onSelectProjectAndOpen(activeProject.id, latestPage?.id)}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#FF2D46] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#E0243C] whitespace-nowrap cursor-pointer"
                >
                  <PenLine className="h-4 w-4" />
                  {t.continueWriting}
                </button>
                <button
                  onClick={onOpenCreateStory}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/12 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  {t.newStory}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-x-7 gap-y-3 border-t border-white/10 pt-4 text-white lg:border-t-0 lg:border-l lg:pl-7 lg:pt-0 lg:flex-col lg:gap-3">
              <div>
                <div className="font-mono text-2xl font-semibold tabular-nums leading-none">
                  {projectPages.length}
                </div>
                <div className="mt-1 text-[11px] text-neutral-400">{t.pagesStat}</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-semibold tabular-nums leading-none">
                  {uniqueLangs.size}
                </div>
                <div className="mt-1 text-[11px] text-neutral-400">{t.languageLabel}</div>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="flex flex-col sm:flex-row sm:items-center gap-6 rounded-3xl border border-neutral-200 bg-white p-8 sm:p-10 dark:border-[#252734] dark:bg-[#13141B]">
          <img
            src={STUDIO_IMAGES.logo}
            alt="PORAN STORY AI"
            className="h-20 w-20 sm:h-24 sm:w-24 rounded-2xl border border-neutral-200 dark:border-[#252734] object-cover shrink-0 shadow-lg shadow-[#FF2D46]/10"
          />
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-neutral-900 dark:text-white">
              {isBn ? 'আপনার প্রথম গল্প শুরু করুন' : 'Start Your First Story'}
            </h1>
            <p className="font-story mt-2 max-w-xl text-sm text-neutral-500 dark:text-neutral-400">
              {isBn
                ? 'বাংলা অথবা ইংরেজিতে মাঙ্গা, অ্যানিমে ও উপন্যাস লিখুন, অনুবাদ করুন এবং কণ্ঠে শুনুন।'
                : 'Write, translate, and listen to manga, anime, and novel stories in Bengali or English.'}
            </p>
            <button
              onClick={onOpenCreateStory}
              className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#FF2D46] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E0243C] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {t.newStory}
            </button>
          </div>
        </section>
      )}

      {/* Open Hairline Stats Strip */}
      <section className="grid grid-cols-2 gap-y-6 gap-x-8 border-y border-neutral-200 py-6 sm:grid-cols-3 lg:grid-cols-5 dark:border-[#252734]">
        {[
          { label: t.projectsStat, value: projects.length },
          { label: t.seasonsStat, value: seasons.length },
          { label: t.episodesStat, value: episodes.length },
          { label: t.pagesStat, value: pages.length },
          { label: t.wordsStat, value: totalWords.toLocaleString() },
        ].map((stat) => (
          <div key={stat.label}>
            <div className="font-mono text-3xl font-semibold tabular-nums text-neutral-900 dark:text-white">
              {stat.value}
            </div>
            <div className="mt-1 text-xs font-medium text-neutral-500 dark:text-neutral-400">
              {stat.label}
            </div>
          </div>
        ))}
      </section>

      {/* Editorial Numbered Workspaces */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white">
            {t.studioWorkspaces}
          </h2>
          <span className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
            {characters.length} {t.navCharacters} · {uniqueLangs.size} {t.languageLabel}
          </span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { num: '01', title: t.navCharacters, desc: t.charCardDesc, icon: Users, view: 'characters' as ActiveView },
            { num: '02', title: t.navTranslation, desc: t.transCardDesc, icon: Languages, view: 'translation' as ActiveView },
            { num: '03', title: t.navVoice, desc: t.voiceCardDesc, icon: Volume2, view: 'voice' as ActiveView },
            { num: '04', title: t.navExport, desc: t.exportCardDesc, icon: Download, view: 'export' as ActiveView },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.num}
                onClick={() => onNavigate(item.view)}
                className="group flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-5 text-left transition-colors hover:border-[#FF2D46]/70 dark:border-[#252734] dark:bg-[#13141B] cursor-pointer"
              >
                <div className="flex items-start justify-between">
                  <span className="font-mono text-xs font-semibold text-[#FF2D46] tabular-nums">
                    {item.num}.
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-neutral-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#FF2D46]" />
                </div>
                <div className="mt-6">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-neutral-500 group-hover:text-[#FF2D46]" />
                    <span className="text-sm font-semibold text-neutral-900 dark:text-white">
                      {item.title}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                    {item.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Pages & My Stories Split */}
      <div className="grid gap-8 lg:grid-cols-12">
        <section className="lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white">
              {t.recentPages}
            </h2>
            <button
              onClick={() => onNavigate('structure')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF2D46] hover:underline cursor-pointer"
            >
              {t.manageAll}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-[#252734] dark:border-[#252734]">
            {recentPages.length === 0 ? (
              <div className="py-6 text-sm text-neutral-500">—</div>
            ) : (
              recentPages.map((p) => {
                const proj = projects.find((pr) => pr.id === p.projectId);
                const ep = episodes.find((e) => e.id === p.episodeId);
                const transCount = translations.filter((tr) => tr.pageId === p.id).length;
                return (
                  <div
                    key={p.id}
                    className="group flex w-full items-center justify-between gap-3 py-3.5 transition-colors hover:bg-neutral-100/60 dark:hover:bg-[#13141B]/70 px-2 rounded-xl"
                  >
                    <button
                      onClick={() => onSelectProjectAndOpen(p.projectId, p.id)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="font-story truncate text-sm font-semibold text-neutral-900 group-hover:text-[#FF2D46] dark:text-white">
                        {isBn ? 'পৃষ্ঠা' : 'Page'} {String(p.pageNumber).padStart(2, '0')}
                        {p.title ? ` — ${p.title}` : ''}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-neutral-500 dark:text-neutral-400">
                        {proj?.title || (isBn ? 'প্রজেক্ট' : 'Project')} · {ep?.title || (isBn ? 'পর্ব' : 'Episode')} · {formatRelativeDate(p.updatedAt)}
                        {transCount > 0 ? ` · ${transCount + 1} ${t.languageLabel}` : ''}
                      </div>
                    </button>
                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="hidden sm:inline font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
                        {countWords(p.content)} {t.wordsUnit}
                      </span>
                      <button
                        onClick={() => onListenPage(p)}
                        title={t.listenBtn}
                        aria-label={`${t.listenBtn} Page ${p.pageNumber}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-neutral-300 px-3 text-xs font-semibold text-neutral-800 hover:border-[#FF2D46] hover:text-[#FF2D46] dark:border-[#252734] dark:text-neutral-200 cursor-pointer"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span className="font-story">{t.listenBtn}</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white">
              {t.myStoriesTitle}
            </h2>
            <button
              onClick={() => onNavigate('stories')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF2D46] hover:underline cursor-pointer"
            >
              {t.viewLibrary}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-3">
            {projects.slice(0, 3).map((proj) => {
              const pCount = pages.filter((p) => p.projectId === proj.id).length;
              const wCount = pages
                .filter((p) => p.projectId === proj.id)
                .reduce((s, p) => s + countWords(p.content), 0);
              return (
                <button
                  key={proj.id}
                  onClick={() => onSelectProjectAndOpen(proj.id)}
                  className="flex w-full items-center gap-3.5 rounded-2xl border border-neutral-200 bg-white p-3 text-left transition-colors hover:border-[#FF2D46]/60 dark:border-[#252734] dark:bg-[#13141B] cursor-pointer"
                >
                  <div className="h-14 w-20 shrink-0 overflow-hidden rounded-xl">
                    <StudioImage
                      src={proj.coverImage}
                      alt={proj.title}
                      fallbackTitle={proj.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-neutral-900 dark:text-white">
                      {proj.title}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-neutral-500 dark:text-neutral-400">
                      {proj.primaryLanguage} · <span className="tabular-nums">{pCount} {t.pagesStat} · {wCount} {t.wordsUnit}</span>
                    </div>
                  </div>
                  <BookOpen className="h-4 w-4 shrink-0 text-neutral-400" />
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
