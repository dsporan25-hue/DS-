import React, { useState } from 'react';
import { Copy, Edit3, FolderOpen, Plus, Search, Trash2 } from 'lucide-react';
import { Episode, Project, Season, StoryPage, countWords, formatRelativeDate } from '../types';
import { StudioImage } from './StudioImage';

interface StoriesViewProps {
  projects: Project[];
  seasons: Season[];
  episodes: Episode[];
  pages: StoryPage[];
  activeProjectId?: string;
  uiLanguage: string;
  onOpenProject: (projectId: string) => void;
  onCreateNew: () => void;
  onEditProject: (project: Project) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
}

export const StoriesView: React.FC<StoriesViewProps> = ({
  projects,
  seasons,
  episodes,
  pages,
  activeProjectId,
  uiLanguage,
  onOpenProject,
  onCreateNew,
  onEditProject,
  onDuplicateProject,
  onDeleteProject,
}) => {
  const isBn = uiLanguage === 'Bengali';
  const tr = (en: string, bn: string) => (isBn ? bn : en);
  const [query, setQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = projects.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.genre.toLowerCase().includes(q) ||
      p.primaryLanguage.toLowerCase().includes(q) ||
      (p.authorName || '').toLowerCase().includes(q) ||
      p.synopsis.toLowerCase().includes(q)
    );
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-story text-3xl sm:text-4xl font-bold text-neutral-900 dark:text-white">
            {tr('My Stories', 'আমার গল্পসমূহ')}
          </h1>
          <p className="font-story mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            {tr(
              'Manage unlimited manga, anime novel, and multilingual story projects.',
              'যত খুশি মাঙ্গা, অ্যানিমে উপন্যাস এবং বহুভাষিক গল্পের প্রজেক্ট পরিচালনা করুন।'
            )}
          </p>
        </div>
        <button
          onClick={onCreateNew}
          className="font-story inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#FF2D46] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E0243C] whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {tr('Create New Story', 'নতুন গল্প তৈরি করুন')}
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tr(
            'Search stories by title, genre, or language...',
            'নাম, ধরন বা ভাষা দিয়ে গল্প খুঁজুন...'
          )}
          className="font-story w-full rounded-xl border border-neutral-300 bg-white py-2.5 pl-10 pr-4 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#121215] dark:text-white"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center dark:border-[#26262D] dark:bg-[#121215]">
          <p className="font-story text-sm text-neutral-500 dark:text-neutral-400">
            {query
              ? tr('No stories match your search.', 'আপনার খোঁজের সাথে কোনো গল্প মেলেনি।')
              : tr(
                  'Your library is empty. Create your first manga project.',
                  'আপনার লাইব্রেরি এখনো খালি। প্রথম গল্পটি তৈরি করুন।'
                )}
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((proj) => {
            const sCount = seasons.filter((s) => s.projectId === proj.id).length;
            const eCount = episodes.filter((e) => e.projectId === proj.id).length;
            const pList = pages.filter((p) => p.projectId === proj.id);
            const wCount = pList.reduce((acc, p) => acc + countWords(p.content), 0);
            const isActive = proj.id === activeProjectId;

            return (
              <article
                key={proj.id}
                className={`flex flex-col overflow-hidden rounded-2xl border bg-white transition-colors dark:bg-[#121215] ${
                  isActive
                    ? 'border-[#FF2D46]/70'
                    : 'border-neutral-200 dark:border-[#26262D]'
                }`}
              >
                <div className="relative h-40 w-full overflow-hidden">
                  <StudioImage
                    src={proj.coverImage}
                    alt={proj.title}
                    fallbackTitle={proj.title}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4">
                    <div className="text-xs font-medium text-white/80">
                      {proj.primaryLanguage} · {proj.genre}
                    </div>
                    <h3 className="truncate font-display text-2xl font-bold text-white">
                      {proj.title}
                    </h3>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    {proj.authorName && (
                      <div className="font-story mb-1.5 text-xs font-semibold text-[#FF2D46]">
                        {tr('Author:', 'লেখক:')} {proj.authorName}
                        {(proj.authorPhone || proj.authorEmail) && (
                          <span className="ml-1.5 font-normal text-neutral-500 dark:text-neutral-400">
                            · {[proj.authorPhone, proj.authorEmail].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </div>
                    )}
                    <p className="font-story line-clamp-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                      {proj.synopsis || tr('No synopsis added yet.', 'এখনো কোনো সারসংক্ষেপ যোগ করা হয়নি।')}
                    </p>
                    <div className="mt-3 font-mono text-[11px] tabular-nums text-neutral-500 dark:text-neutral-400">
                      {sCount} {tr('seasons', 'সিজন')} · {eCount} {tr('eps', 'পর্ব')} · {pList.length}{' '}
                      {tr('pages', 'পৃষ্ঠা')} · {wCount.toLocaleString()} {tr('words', 'শব্দ')}
                    </div>
                    <div className="mt-1 text-[11px] text-neutral-400 font-story">
                      {tr('Updated', 'হালনাগাদ')} {formatRelativeDate(proj.updatedAt)}
                      {isActive ? ` · ${tr('Active', 'সক্রিয়')}` : ''}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-neutral-200 pt-3 dark:border-[#26262D]">
                    <button
                      onClick={() => onOpenProject(proj.id)}
                      className="font-story inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#FF2D46] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#E0243C] cursor-pointer"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      {tr('Open Studio', 'স্টুডিও খুলুন')}
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => onEditProject(proj)}
                        title={tr('Edit project details', 'তথ্য সম্পাদনা')}
                        aria-label={`Edit ${proj.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-[#1A1A1F] dark:hover:text-white cursor-pointer"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => onDuplicateProject(proj.id)}
                        title={tr('Duplicate project', 'কপি তৈরি')}
                        aria-label={`Duplicate ${proj.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-[#1A1A1F] dark:hover:text-white cursor-pointer"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                      {confirmDeleteId === proj.id ? (
                        <button
                          onClick={() => {
                            onDeleteProject(proj.id);
                            setConfirmDeleteId(null);
                          }}
                          className="font-story rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          {tr('Confirm', 'নিশ্চিত')}
                        </button>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteId(proj.id)}
                          title="Delete project"
                          aria-label={`Delete ${proj.title}`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-red-500/10 hover:text-[#FF2D46] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
