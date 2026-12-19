import React, { useState } from 'react';
import { Archive, Check, Download, FileCode, FileText, Loader2, Printer } from 'lucide-react';
import {
  AudioNarration,
  Character,
  Episode,
  ExportRecord,
  PageTranslation,
  Project,
  SUPPORTED_LANGUAGES,
  Season,
  StoryPage,
  formatBytes,
  formatDateTime,
} from '../types';
import {
  exportAndroidProjectStarter,
  exportCollectionTxt,
  exportPrintablePdf,
  exportProjectDocx,
  exportProjectZip,
  triggerDownload,
} from '../lib/exporters';
import { FullWorkspaceData } from '../lib/db';

interface ExportCenterViewProps {
  project: Project | null;
  allData: FullWorkspaceData;
  characters: Character[];
  seasons: Season[];
  episodes: Episode[];
  pages: StoryPage[];
  translations: PageTranslation[];
  audioList: AudioNarration[];
  exportsHistory: ExportRecord[];
  uiLanguage: string;
  onRecordExport: (record: Omit<ExportRecord, 'id' | 'createdAt'>) => void;
  onNotify: (msg: string, tone?: 'info' | 'error' | 'success') => void;
}

export const ExportCenterView: React.FC<ExportCenterViewProps> = ({
  project,
  allData,
  characters,
  seasons,
  episodes,
  pages,
  translations,
  audioList,
  exportsHistory,
  uiLanguage,
  onRecordExport,
  onNotify,
}) => {
  const isBn = uiLanguage === 'Bengali';
  const tr = (en: string, bn: string) => (isBn ? bn : en);
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(
    project ? [project.primaryLanguage, 'English'] : ['Bengali', 'English']
  );
  const [busyFormat, setBusyFormat] = useState<string | null>(null);

  if (!project) {
    return (
      <div className="font-story mx-auto max-w-4xl py-16 text-center text-sm text-neutral-500">
        {tr(
          'Select or create a story project first to export files.',
          'ফাইল এক্সপোর্ট করতে প্রথমে একটি গল্প তৈরি বা নির্বাচন করুন।'
        )}
      </div>
    );
  }

  const projChars = characters.filter((c) => c.projectId === project.id);
  const projSeasons = seasons.filter((s) => s.projectId === project.id).sort((a, b) => a.order - b.order);
  const projEpisodes = episodes.filter((e) => e.projectId === project.id).sort((a, b) => a.order - b.order);
  const projPages = pages.filter((p) => p.projectId === project.id);
  const projTranslations = translations.filter((t) => t.projectId === project.id);
  const projAudio = audioList.filter((a) => a.projectId === project.id);

  const toggleLang = (name: string) => {
    setSelectedLanguages((prev) =>
      prev.includes(name) ? prev.filter((l) => l !== name) : [...prev, name]
    );
  };

  const ensureLangs = () => {
    if (!selectedLanguages.length) {
      onNotify('Select at least one language to export.', 'error');
      return false;
    }
    return true;
  };

  const runExport = async (format: ExportRecord['format']) => {
    if (format !== 'JSON' && format !== 'ANDROID' && !ensureLangs()) return;
    setBusyFormat(format);
    try {
      if (format === 'TXT') {
        const res = exportCollectionTxt(
          project,
          projSeasons,
          projEpisodes,
          projPages,
          projTranslations,
          selectedLanguages[0],
          'Full_Project'
        );
        onRecordExport({
          projectId: project.id,
          projectTitle: project.title,
          format: 'TXT',
          scope: 'Full Project',
          languages: [selectedLanguages[0]],
          ...res,
        });
        onNotify(`Exported ${res.fileName}.`, 'success');
      } else if (format === 'DOCX') {
        const res = await exportProjectDocx(
          project,
          projChars,
          projSeasons,
          projEpisodes,
          projPages,
          projTranslations,
          selectedLanguages
        );
        onRecordExport({
          projectId: project.id,
          projectTitle: project.title,
          format: 'DOCX',
          scope: 'Full Project',
          languages: selectedLanguages,
          ...res,
        });
        onNotify(`Exported ${res.fileName}.`, 'success');
      } else if (format === 'PDF') {
        const res = exportPrintablePdf(
          project,
          projChars,
          projSeasons,
          projEpisodes,
          projPages,
          projTranslations,
          selectedLanguages
        );
        onRecordExport({
          projectId: project.id,
          projectTitle: project.title,
          format: 'PDF',
          scope: 'Print-to-PDF',
          languages: selectedLanguages,
          ...res,
        });
        onNotify('Opened Unicode print dialog. Choose “Save as PDF”.', 'success');
      } else if (format === 'ZIP') {
        const res = await exportProjectZip(
          project,
          projChars,
          projSeasons,
          projEpisodes,
          projPages,
          projTranslations,
          projAudio,
          selectedLanguages
        );
        onRecordExport({
          projectId: project.id,
          projectTitle: project.title,
          format: 'ZIP',
          scope: `Full Archive (${projAudio.length} audio clips)`,
          languages: selectedLanguages,
          ...res,
        });
        onNotify(`Created hierarchical archive ${res.fileName}.`, 'success');
      } else if (format === 'JSON') {
        const json = JSON.stringify(allData, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const fileName = `PORAN_STORY_AI_Backup_${new Date().toISOString().slice(0, 10)}.json`;
        triggerDownload(blob, fileName);
        onRecordExport({
          projectId: project.id,
          projectTitle: 'All Projects Backup',
          format: 'JSON',
          scope: 'Full Workspace',
          languages: ['All'],
          fileName,
          sizeBytes: blob.size,
        });
        onNotify(`Downloaded backup ${fileName}.`, 'success');
      } else if (format === 'ANDROID') {
        const res = await exportAndroidProjectStarter(project);
        onRecordExport({
          projectId: project.id,
          projectTitle: project.title,
          format: 'ANDROID',
          scope: 'Kotlin / Compose Starter (com.poran.storyai)',
          languages: ['Kotlin'],
          ...res,
        });
        onNotify(`Downloaded ${res.fileName} for Android Studio.`, 'success');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setBusyFormat(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <div>
        <p className="text-xs font-medium text-[#FF2D46]">{project.title}</p>
        <h1 className="font-display font-story text-3xl sm:text-4xl font-bold text-neutral-900 dark:text-white">
          {tr('Export Center', 'এক্সপোর্ট সেন্টার')}
        </h1>
        <p className="font-story mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          {tr(
            'Generate real Unicode TXT, Word DOCX, printable PDF, organized multilingual ZIP archives with audio, full backups, or an Android Studio Kotlin starter project.',
            'ইউনিকোড TXT, Word DOCX, প্রিন্টেবল PDF, অডিওসহ বহুভাষিক ZIP, সম্পূর্ণ ব্যাকআপ অথবা অ্যান্ড্রয়েড স্টার্টার প্রজেক্ট এক্সপোর্ট করুন।'
          )}
        </p>
      </div>

      {/* Language Picker */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-[#26262D] dark:bg-[#121215]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-story text-sm font-semibold text-neutral-900 dark:text-white">
            {tr('Included Languages', 'অন্তর্ভুক্ত ভাষাসমূহ')} ({selectedLanguages.length})
          </h2>
          <div className="flex gap-3 text-xs font-story">
            <button
              onClick={() => setSelectedLanguages(SUPPORTED_LANGUAGES.map((l) => l.name))}
              className="text-[#FF2D46] hover:underline cursor-pointer"
            >
              {tr('Select all', 'সব বাছাই করুন')}
            </button>
            <button
              onClick={() => setSelectedLanguages([project.primaryLanguage])}
              className="text-neutral-500 hover:underline cursor-pointer"
            >
              {tr('Original only', 'শুধু মূল ভাষা')}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const active = selectedLanguages.includes(lang.name);
            const hasContent =
              lang.name === project.primaryLanguage ||
              projTranslations.some((t) => t.language === lang.name);
            return (
              <button
                key={lang.code}
                onClick={() => toggleLang(lang.name)}
                className={`flex min-h-[42px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                  active
                    ? 'border-[#FF2D46] bg-[#FF2D46]/10 text-neutral-900 dark:text-white'
                    : 'border-neutral-200 bg-neutral-50 text-neutral-600 dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-neutral-400'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold">{lang.name}</div>
                  <div className="truncate text-[10px] opacity-75">
                    {hasContent ? 'Available' : 'Empty'}
                  </div>
                </div>
                {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#FF2D46]" />}
              </button>
            );
          })}
        </div>
      </section>

      {/* Real Export Cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[
          {
            format: 'ZIP' as const,
            title: 'Multilingual ZIP Archive',
            desc: `${project.title.replace(/\s+/g, '_')}.zip with Language / Episode / Page.txt folders and ${projAudio.length} audio file(s).`,
            icon: Archive,
            primary: true,
          },
          {
            format: 'DOCX' as const,
            title: 'Word Document (.docx)',
            desc: 'Real formatted DOCX with title page, character sheet, seasons, episodes, and RTL Arabic support.',
            icon: FileText,
          },
          {
            format: 'PDF' as const,
            title: 'Printable Unicode PDF',
            desc: 'Clean Bengali, Japanese, Chinese & Arabic shaping via browser Save as PDF.',
            icon: Printer,
          },
          {
            format: 'TXT' as const,
            title: 'Plain Text (.txt)',
            desc: 'UTF-8 BOM encoded manuscript for the first selected language.',
            icon: Download,
          },
          {
            format: 'JSON' as const,
            title: 'Full Studio Backup (.json)',
            desc: 'Complete local database snapshot of all projects, characters, pages, translations & audio.',
            icon: Archive,
          },
          {
            format: 'ANDROID' as const,
            title: 'Android Kotlin Starter (.zip)',
            desc: 'Gradle, Compose, Room entities, AndroidManifest & GitHub Actions workflow (com.poran.storyai).',
            icon: FileCode,
          },
        ].map((card) => {
          const Icon = card.icon;
          const busy = busyFormat === card.format;
          return (
            <div
              key={card.format}
              className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-5 dark:border-[#26262D] dark:bg-[#121215]"
            >
              <div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-100 text-[#FF2D46] dark:bg-[#1A1A1F]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-3 text-base font-semibold text-neutral-900 dark:text-white">
                  {card.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                  {card.desc}
                </p>
              </div>
              <button
                onClick={() => runExport(card.format)}
                disabled={busyFormat !== null}
                className={`mt-4 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                  card.primary
                    ? 'bg-[#FF2D46] text-white hover:bg-[#E0243C]'
                    : 'border border-neutral-300 text-neutral-800 hover:border-[#FF2D46] dark:border-[#26262D] dark:text-neutral-100'
                }`}
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                {tr('Export', 'এক্সপোর্ট')} {card.format}
              </button>
            </div>
          );
        })}
      </section>

      {/* Export History */}
      <section className="rounded-2xl border border-neutral-200 bg-white overflow-hidden dark:border-[#26262D] dark:bg-[#121215]">
        <div className="border-b border-neutral-200 px-5 py-3.5 dark:border-[#26262D]">
          <h2 className="font-story text-sm font-semibold text-neutral-900 dark:text-white">
            {tr('Export History', 'এক্সপোর্ট ইতিহাস')}
          </h2>
        </div>
        {exportsHistory.length === 0 ? (
          <div className="font-story p-6 text-center text-xs text-neutral-500">
            {tr('No exports recorded yet.', 'এখনো কোনো ফাইল এক্সপোর্ট করা হয়নি।')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-500 dark:border-[#26262D] dark:bg-[#16161B]">
                <tr>
                  <th className="px-5 py-2.5 font-medium">File</th>
                  <th className="px-4 py-2.5 font-medium">Format</th>
                  <th className="px-4 py-2.5 font-medium">Languages</th>
                  <th className="px-4 py-2.5 font-medium text-right">Size</th>
                  <th className="px-5 py-2.5 font-medium text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-[#26262D]">
                {exportsHistory.map((item) => (
                  <tr key={item.id}>
                    <td className="px-5 py-3 font-medium text-neutral-900 dark:text-white">
                      {item.fileName}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#FF2D46]">{item.format}</td>
                    <td className="px-4 py-3 text-neutral-500">{item.languages.join(', ')}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-neutral-500">
                      {formatBytes(item.sizeBytes)}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums text-neutral-500">
                      {formatDateTime(item.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
