import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Edit2,
  FileText,
  Plus,
  Share2,
  Trash2,
  Volume2,
} from 'lucide-react';
import { Episode, Project, Season, StoryPage, countWords, formatRelativeDate } from '../types';
import { exportCollectionTxt, shareText } from '../lib/exporters';

interface StructureManagerViewProps {
  project: Project | null;
  seasons: Season[];
  episodes: Episode[];
  pages: StoryPage[];
  onAddSeason: (title: string) => void;
  onRenameSeason: (id: string, title: string) => void;
  onDeleteSeason: (id: string) => void;
  onReorderSeason: (id: string, dir: 'up' | 'down') => void;
  onAddEpisode: (seasonId: string, title: string) => void;
  onRenameEpisode: (id: string, title: string) => void;
  onDeleteEpisode: (id: string) => void;
  onReorderEpisode: (id: string, dir: 'up' | 'down') => void;
  onAddPage: (seasonId: string, episodeId: string, title: string) => void;
  onRenamePage: (id: string, title: string) => void;
  onDeletePage: (id: string) => void;
  onReorderPage: (id: string, dir: 'up' | 'down') => void;
  onOpenPage: (pageId: string) => void;
  onPlayEpisode: (episodeId: string) => void;
  onPlayPage: (page: StoryPage) => void;
  uiLanguage: string;
  onNotify: (msg: string, tone?: 'info' | 'error' | 'success') => void;
}

export const StructureManagerView: React.FC<StructureManagerViewProps> = ({
  project,
  seasons,
  episodes,
  pages,
  onAddSeason,
  onRenameSeason,
  onDeleteSeason,
  onReorderSeason,
  onAddEpisode,
  onRenameEpisode,
  onDeleteEpisode,
  onReorderEpisode,
  onAddPage,
  onRenamePage,
  onDeletePage,
  onReorderPage,
  onOpenPage,
  onPlayEpisode,
  onPlayPage,
  uiLanguage,
  onNotify,
}) => {
  const isBn = uiLanguage === 'Bengali';
  const tr = (en: string, bn: string) => (isBn ? bn : en);
  const [expandedSeasons, setExpandedSeasons] = useState<Record<string, boolean>>({});
  const [expandedEpisodes, setExpandedEpisodes] = useState<Record<string, boolean>>({});
  const [newSeasonTitle, setNewSeasonTitle] = useState('');
  const [renaming, setRenaming] = useState<{ type: 'season' | 'episode' | 'page'; id: string; value: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ type: 'season' | 'episode' | 'page'; id: string } | null>(null);

  if (!project) {
    return (
      <div className="font-story mx-auto max-w-4xl py-16 text-center text-sm text-neutral-500">
        {tr(
          'Select or create a story project first to organize seasons, episodes, and pages.',
          'সিজন, পর্ব ও পৃষ্ঠা সাজাতে প্রথমে একটি গল্প তৈরি বা নির্বাচন করুন।'
        )}
      </div>
    );
  }

  const projSeasons = seasons
    .filter((s) => s.projectId === project.id)
    .sort((a, b) => a.order - b.order);

  const isSeasonOpen = (id: string) => expandedSeasons[id] ?? true;
  const isEpOpen = (id: string) => expandedEpisodes[id] ?? true;

  const handleCopyEpisode = async (ep: Episode) => {
    const epPages = pages.filter((p) => p.episodeId === ep.id).sort((a, b) => a.pageNumber - b.pageNumber);
    const text = [
      `${project.title} — ${ep.title}`,
      '',
      ...epPages.map((p) => `--- Page ${String(p.pageNumber).padStart(2, '0')}${p.title ? `: ${p.title}` : ''} ---\n${p.content}`),
    ].join('\n\n');
    await navigator.clipboard.writeText(text);
    onNotify(`Copied ${ep.title} (${epPages.length} pages).`, 'success');
  };

  const handleShareEpisode = async (ep: Episode) => {
    const epPages = pages.filter((p) => p.episodeId === ep.id).sort((a, b) => a.pageNumber - b.pageNumber);
    const text = [
      `${project.title} — ${ep.title}`,
      '',
      ...epPages.map((p) => `Page ${p.pageNumber}${p.title ? `: ${p.title}` : ''}\n${p.content}`),
    ].join('\n\n');
    const mode = await shareText(`${project.title} — ${ep.title}`, text);
    onNotify(mode === 'shared' ? 'Shared episode.' : 'Copied episode to clipboard for sharing.', 'success');
  };

  const handleExportEpisode = (season: Season, ep: Episode) => {
    const epPages = pages.filter((p) => p.episodeId === ep.id);
    exportCollectionTxt(project, [season], [ep], epPages, [], project.primaryLanguage, ep.title);
    onNotify(`Downloaded ${ep.title} as TXT.`, 'success');
  };

  const submitRename = () => {
    if (!renaming || !renaming.value.trim()) return;
    if (renaming.type === 'season') onRenameSeason(renaming.id, renaming.value.trim());
    if (renaming.type === 'episode') onRenameEpisode(renaming.id, renaming.value.trim());
    if (renaming.type === 'page') onRenamePage(renaming.id, renaming.value.trim());
    setRenaming(null);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#FF2D46]">{project.title}</p>
          <h1 className="font-display font-story text-3xl sm:text-4xl font-bold text-neutral-900 dark:text-white">
            {tr('Seasons, Episodes & Pages', 'সিজন, পর্ব ও পৃষ্ঠা')}
          </h1>
          <p className="font-story mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            {tr(
              'Create unlimited hierarchy levels, reorder chapters, and return to any page safely.',
              'যত খুশি সিজন, পর্ব ও পৃষ্ঠা সাজান এবং যেকোনো পৃষ্ঠায় ফিরে যান।'
            )}
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const title = newSeasonTitle.trim() || `${tr('Season', 'সিজন')} ${projSeasons.length + 1}`;
            onAddSeason(title);
            setNewSeasonTitle('');
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={newSeasonTitle}
            onChange={(e) => setNewSeasonTitle(e.target.value)}
            placeholder={`${tr('Season', 'সিজন')} ${projSeasons.length + 1}...`}
            className="font-story min-h-[42px] w-48 sm:w-56 rounded-xl border border-neutral-300 bg-white px-3.5 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#121215] dark:text-white"
          />
          <button
            type="submit"
            className="font-story inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#FF2D46] px-4 py-2 text-sm font-semibold text-white hover:bg-[#E0243C] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {tr('Add Season', 'সিজন যোগ করুন')}
          </button>
        </form>
      </div>

      {projSeasons.length === 0 ? (
        <div className="font-story rounded-2xl border border-neutral-200 bg-white p-10 text-center text-sm text-neutral-500 dark:border-[#26262D] dark:bg-[#121215]">
          {tr(
            'No seasons yet. Add Season 1 above to start building your episode tree.',
            'এখনো কোনো সিজন নেই। উপরে থেকে প্রথম সিজন যোগ করুন।'
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {projSeasons.map((season, sIdx) => {
            const sEps = episodes
              .filter((e) => e.seasonId === season.id)
              .sort((a, b) => a.order - b.order);
            const sPagesCount = pages.filter((p) => p.seasonId === season.id).length;
            const sOpen = isSeasonOpen(season.id);

            return (
              <section
                key={season.id}
                className="overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-[#26262D] dark:bg-[#121215]"
              >
                {/* Season Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 bg-neutral-50 px-4 py-3 dark:border-[#26262D] dark:bg-[#16161B]">
                  <div className="flex min-w-0 items-center gap-2">
                    <button
                      onClick={() => setExpandedSeasons((prev) => ({ ...prev, [season.id]: !sOpen }))}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-200 dark:hover:bg-[#26262D] cursor-pointer"
                    >
                      {sOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </button>
                    {renaming?.type === 'season' && renaming.id === season.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          submitRename();
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          autoFocus
                          value={renaming.value}
                          onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
                          className="rounded-lg border border-[#FF2D46] bg-white px-2.5 py-1 text-sm text-neutral-900 dark:bg-[#0A0A0B] dark:text-white"
                        />
                        <button type="submit" className="text-xs font-semibold text-[#FF2D46] cursor-pointer">
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenaming(null)}
                          className="text-xs text-neutral-500 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </form>
                    ) : (
                      <div className="min-w-0">
                        <h2 className="truncate font-display text-xl font-bold text-neutral-900 dark:text-white">
                          {season.title}
                        </h2>
                        <div className="font-story text-[11px] tabular-nums text-neutral-500 dark:text-neutral-400">
                          {sEps.length} {tr('episodes', 'পর্ব')} · {sPagesCount} {tr('pages', 'পৃষ্ঠা')}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      onClick={() => onAddEpisode(season.id, `${tr('Episode', 'পর্ব')} ${sEps.length + 1}`)}
                      className="font-story inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs font-medium text-neutral-800 hover:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-neutral-200 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {tr('Episode', 'পর্ব')}
                    </button>
                    <button
                      onClick={() => onReorderSeason(season.id, 'up')}
                      disabled={sIdx === 0}
                      title="Move season up"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-200 disabled:opacity-30 dark:hover:bg-[#26262D] cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onReorderSeason(season.id, 'down')}
                      disabled={sIdx === projSeasons.length - 1}
                      title="Move season down"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-200 disabled:opacity-30 dark:hover:bg-[#26262D] cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => setRenaming({ type: 'season', id: season.id, value: season.title })}
                      title="Rename season"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-200 dark:hover:bg-[#26262D] cursor-pointer"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    {confirmDelete?.type === 'season' && confirmDelete.id === season.id ? (
                      <button
                        onClick={() => {
                          onDeleteSeason(season.id);
                          setConfirmDelete(null);
                        }}
                        className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                      >
                        Delete
                      </button>
                    ) : (
                      <button
                        onClick={() => setConfirmDelete({ type: 'season', id: season.id })}
                        title="Delete season"
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-red-500/10 hover:text-[#FF2D46] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Episodes */}
                {sOpen && (
                  <div className="divide-y divide-neutral-200 dark:divide-[#26262D]">
                    {sEps.length === 0 ? (
                      <div className="px-6 py-5 text-xs text-neutral-500">
                        No episodes in this season yet. Click “+ Episode” above.
                      </div>
                    ) : (
                      sEps.map((ep, eIdx) => {
                        const epPages = pages
                          .filter((p) => p.episodeId === ep.id)
                          .sort((a, b) => a.pageNumber - b.pageNumber);
                        const eOpen = isEpOpen(ep.id);
                        const epWords = epPages.reduce((sum, p) => sum + countWords(p.content), 0);

                        return (
                          <div key={ep.id} className="px-4 py-3 sm:px-6">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <button
                                  onClick={() => setExpandedEpisodes((prev) => ({ ...prev, [ep.id]: !eOpen }))}
                                  className="flex h-7 w-7 items-center justify-center rounded text-neutral-500 hover:bg-neutral-100 dark:hover:bg-[#1A1A1F] cursor-pointer"
                                >
                                  {eOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                                </button>
                                {renaming?.type === 'episode' && renaming.id === ep.id ? (
                                  <form
                                    onSubmit={(e) => {
                                      e.preventDefault();
                                      submitRename();
                                    }}
                                    className="flex items-center gap-2"
                                  >
                                    <input
                                      autoFocus
                                      value={renaming.value}
                                      onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
                                      className="rounded-lg border border-[#FF2D46] bg-white px-2.5 py-1 text-sm dark:bg-[#0A0A0B] dark:text-white"
                                    />
                                    <button type="submit" className="text-xs font-semibold text-[#FF2D46] cursor-pointer">
                                      Save
                                    </button>
                                  </form>
                                ) : (
                                  <div className="min-w-0">
                                    <div className="truncate text-sm font-semibold text-neutral-900 dark:text-white">
                                      {ep.title}
                                    </div>
                                      <div className="font-story text-[11px] tabular-nums text-neutral-500 dark:text-neutral-400">
                                        {epPages.length} {tr('pages', 'পৃষ্ঠা')} · {epWords.toLocaleString()} {tr('words', 'শব্দ')}
                                      </div>
                                    </div>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-1">
                                  <button
                                    onClick={() => onPlayEpisode(ep.id)}
                                    title={tr('Play entire episode', 'পুরো পর্ব শুনুন')}
                                    className="font-story inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#FF2D46]/12 px-2.5 py-1 text-xs font-semibold text-[#FF2D46] hover:bg-[#FF2D46] hover:text-white transition-colors cursor-pointer"
                                  >
                                    <Volume2 className="h-3.5 w-3.5" />
                                    {tr('Listen', 'শুনুন')}
                                  </button>
                                  <button
                                    onClick={() => onAddPage(season.id, ep.id, '')}
                                    className="font-story inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#FF2D46]/10 px-2.5 py-1 text-xs font-semibold text-[#FF2D46] hover:bg-[#FF2D46]/20 cursor-pointer"
                                  >
                                    <Plus className="h-3 w-3" />
                                    {tr('Page', 'পৃষ্ঠা')}
                                  </button>
                                <button
                                  onClick={() => handleCopyEpisode(ep)}
                                  title="Copy episode"
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-[#1A1A1F] cursor-pointer"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => handleShareEpisode(ep)}
                                  title="Share episode"
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-[#1A1A1F] cursor-pointer"
                                >
                                  <Share2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => handleExportEpisode(season, ep)}
                                  title="Download episode TXT"
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-[#1A1A1F] cursor-pointer"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => onReorderEpisode(ep.id, 'up')}
                                  disabled={eIdx === 0}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 disabled:opacity-30 dark:hover:bg-[#1A1A1F] cursor-pointer"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => onReorderEpisode(ep.id, 'down')}
                                  disabled={eIdx === sEps.length - 1}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 disabled:opacity-30 dark:hover:bg-[#1A1A1F] cursor-pointer"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => setRenaming({ type: 'episode', id: ep.id, value: ep.title })}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-[#1A1A1F] cursor-pointer"
                                >
                                  <Edit2 className="h-3.5 w-3.5" />
                                </button>
                                {confirmDelete?.type === 'episode' && confirmDelete.id === ep.id ? (
                                  <button
                                    onClick={() => {
                                      onDeleteEpisode(ep.id);
                                      setConfirmDelete(null);
                                    }}
                                    className="rounded-lg bg-red-600 px-2 py-1 text-xs font-semibold text-white cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => setConfirmDelete({ type: 'episode', id: ep.id })}
                                    className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-red-500/10 hover:text-[#FF2D46] cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {eOpen && (
                              <div className="mt-2.5 ml-7 space-y-1.5">
                                {epPages.length === 0 ? (
                                  <p className="py-1 text-xs text-neutral-400">No pages yet. Add Page 1 to begin writing.</p>
                                ) : (
                                  epPages.map((pg, pIdx) => (
                                    <div
                                      key={pg.id}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-200/80 bg-neutral-50/70 px-3 py-2 dark:border-[#26262D] dark:bg-[#0A0A0B]"
                                    >
                                      <button
                                        onClick={() => onOpenPage(pg.id)}
                                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer group"
                                      >
                                        <FileText className="h-3.5 w-3.5 shrink-0 text-neutral-400 group-hover:text-[#FF2D46]" />
                                        <div className="min-w-0">
                                          <div className="font-story truncate text-xs font-semibold text-neutral-900 group-hover:text-[#FF2D46] dark:text-neutral-100">
                                            Page {String(pg.pageNumber).padStart(2, '0')}
                                            {pg.title ? ` — ${pg.title}` : ''}
                                          </div>
                                          <div className="text-[11px] tabular-nums text-neutral-500">
                                            {countWords(pg.content)} words · {pg.images.length} images · {formatRelativeDate(pg.updatedAt)}
                                          </div>
                                        </div>
                                      </button>

                                      <div className="flex items-center gap-0.5">
                                        <button
                                          onClick={() => onPlayPage(pg)}
                                          title="Listen to page"
                                          className="flex h-7 w-7 items-center justify-center rounded text-[#FF2D46] hover:bg-[#FF2D46]/15 cursor-pointer"
                                        >
                                          <Volume2 className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          onClick={() => onReorderPage(pg.id, 'up')}
                                          disabled={pIdx === 0}
                                          className="flex h-7 w-7 items-center justify-center rounded text-neutral-500 hover:bg-neutral-200 disabled:opacity-30 dark:hover:bg-[#1A1A1F] cursor-pointer"
                                        >
                                          <ArrowUp className="h-3 w-3" />
                                        </button>
                                        <button
                                          onClick={() => onReorderPage(pg.id, 'down')}
                                          disabled={pIdx === epPages.length - 1}
                                          className="flex h-7 w-7 items-center justify-center rounded text-neutral-500 hover:bg-neutral-200 disabled:opacity-30 dark:hover:bg-[#1A1A1F] cursor-pointer"
                                        >
                                          <ArrowDown className="h-3 w-3" />
                                        </button>
                                        {confirmDelete?.type === 'page' && confirmDelete.id === pg.id ? (
                                          <button
                                            onClick={() => {
                                              onDeletePage(pg.id);
                                              setConfirmDelete(null);
                                            }}
                                            className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white cursor-pointer"
                                          >
                                            Delete
                                          </button>
                                        ) : (
                                          <button
                                            onClick={() => setConfirmDelete({ type: 'page', id: pg.id })}
                                            className="flex h-7 w-7 items-center justify-center rounded text-neutral-500 hover:bg-red-500/10 hover:text-[#FF2D46] cursor-pointer"
                                          >
                                            <Trash2 className="h-3 w-3" />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  ))
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
