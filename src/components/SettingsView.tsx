import React, { useRef, useState } from 'react';
import { Cloud, Download, Moon, Smartphone, Sun, Upload } from 'lucide-react';
import { AI_VOICES, SUPPORTED_LANGUAGES, StudioSettings, formatBytes } from '../types';
import { FullWorkspaceData, restoreFullBackup } from '../lib/db';
import { triggerDownload } from '../lib/exporters';
import { usePWAInstall } from '../hooks/usePWA';

interface SettingsViewProps {
  settings: StudioSettings;
  allData: FullWorkspaceData;
  aiConfigured: boolean | null;
  onUpdateSettings: (next: StudioSettings) => void;
  onDataRestored: () => Promise<void>;
  onOpenCloud?: () => void;
  onOpenInstall?: () => void;
  onNotify: (msg: string, tone?: 'info' | 'error' | 'success') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  allData,
  aiConfigured,
  onUpdateSettings,
  onDataRestored,
  onOpenCloud,
  onOpenInstall,
  onNotify,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement>(null);
  const isBn = (settings.uiLanguage || 'English') === 'Bengali';
  const tr = (en: string, bn: string) => (isBn ? bn : en);

  const approxBytes = new Blob([JSON.stringify(allData)]).size;

  const handleBackup = () => {
    const json = JSON.stringify(allData, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    triggerDownload(blob, `PORAN_STORY_AI_Backup_${new Date().toISOString().slice(0, 10)}.json`);
    onNotify('Downloaded full local workspace backup.', 'success');
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<FullWorkspaceData>;
        await restoreFullBackup(parsed);
        await onDataRestored();
        onNotify('Backup restored cleanly into local database.', 'success');
      } catch {
        onNotify('Invalid backup JSON file.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10">
      <div>
        <h1 className="font-display font-story text-3xl sm:text-4xl font-bold text-neutral-900 dark:text-white">
          {tr('Studio Settings', 'স্টুডিও সেটিংস')}
        </h1>
        <p className="font-story mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          PORAN STORY AI · {tr('Developed by Md Saiful Islam Poran · Poran Studio', 'ডেভেলপার: Md Saiful Islam Poran · পরাণ স্টুডিও')}
        </p>
      </div>

      {/* Appearance & Editor */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-5 dark:border-[#26262D] dark:bg-[#121215]">
        <h2 className="font-story text-base font-semibold text-neutral-900 dark:text-white">
          {tr('Appearance & Editor', 'চেহারা ও এডিটর')}
        </h2>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-story text-sm font-medium text-neutral-900 dark:text-white">
              {tr('Theme', 'থিম')}
            </div>
            <div className="font-story text-xs text-neutral-500">
              {tr('Default dark obsidian manga studio or light canvas.', 'ডার্ক স্টুডিও অথবা লাইট থিম বেছে নিন।')}
            </div>
          </div>
          <div className="flex items-center gap-1 rounded-xl bg-neutral-100 p-1 dark:bg-[#0A0A0B]">
            <button
              onClick={() => onUpdateSettings({ ...settings, theme: 'dark' })}
              className={`font-story inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold cursor-pointer ${
                settings.theme === 'dark'
                  ? 'bg-[#1A1A1F] text-white shadow-sm'
                  : 'text-neutral-500'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              {tr('Dark', 'ডার্ক')}
            </button>
            <button
              onClick={() => onUpdateSettings({ ...settings, theme: 'light' })}
              className={`font-story inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold cursor-pointer ${
                settings.theme === 'light'
                  ? 'bg-white text-neutral-900 shadow-sm'
                  : 'text-neutral-500'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              {tr('Light', 'লাইট')}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-neutral-200 pt-4 dark:border-[#26262D]">
          <div>
            <div className="font-story text-sm font-medium text-neutral-900 dark:text-white">
              {tr('Editor Font Size', 'লেখার ফন্ট সাইজ')} ({settings.editorFontSize}px)
            </div>
            <div className="font-story text-xs text-neutral-500">
              {tr('Applies comfortably to Bengali, Japanese, and Latin scripts.', 'বাংলা, ইংরেজি ও অন্যান্য ভাষার জন্য আরামদায়ক সাইজ।')}
            </div>
          </div>
          <input
            type="range"
            min={14}
            max={24}
            value={settings.editorFontSize}
            onChange={(e) =>
              onUpdateSettings({ ...settings, editorFontSize: Number(e.target.value) })
            }
            className="w-40 accent-[#FF2D46]"
          />
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-neutral-200 pt-4 dark:border-[#26262D]">
          <div>
            <div className="font-story text-sm font-medium text-neutral-900 dark:text-white">
              {tr('Auto-Save', 'অটো-সেভ')}
            </div>
            <div className="font-story text-xs text-neutral-500">
              {tr('Automatically persist edits locally after 1.2s pause.', '১.২ সেকেন্ড বিরতিতেই লেখা স্বয়ংক্রিয়ভাবে সেভ হয়।')}
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.autoSave}
            onChange={(e) => onUpdateSettings({ ...settings, autoSave: e.target.checked })}
            className="h-5 w-5 accent-[#FF2D46] cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-neutral-200 pt-4 dark:border-[#26262D]">
          <div>
            <div className="font-story text-sm font-medium text-neutral-900 dark:text-white">
              {tr('Offline-Only Mode', 'শুধুমাত্র অফলাইন মোড')}
            </div>
            <div className="font-story text-xs text-neutral-500">
              {tr('Prevent online AI calls and stay strictly local.', 'অনলাইন এআই বন্ধ রেখে শুধুই লোকাল স্টোরেজে কাজ করুন।')}
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.offlineMode}
            onChange={(e) => onUpdateSettings({ ...settings, offlineMode: e.target.checked })}
            className="h-5 w-5 accent-[#FF2D46] cursor-pointer"
          />
        </div>
      </section>

      {/* Languages & Voice Defaults */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4 dark:border-[#26262D] dark:bg-[#121215]">
        <h2 className="font-story text-base font-semibold text-neutral-900 dark:text-white">
          {tr('Language, AI & Voice Defaults', 'ভাষা, এআই ও ভয়েস সেটিংস')}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="font-story mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {tr('App Interface Language', 'অ্যাপের ভাষা (বাংলা / ইংরেজি)')}
            </label>
            <select
              value={settings.uiLanguage || 'English'}
              onChange={(e) =>
                onUpdateSettings({ ...settings, uiLanguage: e.target.value })
              }
              className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-sm dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.name}>
                  {l.nativeName} — {l.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Default Story Language
            </label>
            <select
              value={settings.defaultStoryLanguage}
              onChange={(e) =>
                onUpdateSettings({ ...settings, defaultStoryLanguage: e.target.value })
              }
              className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-sm dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.name}>
                  {l.name} ({l.nativeName})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Default Narration Language
            </label>
            <select
              value={settings.defaultNarrationLanguage}
              onChange={(e) =>
                onUpdateSettings({ ...settings, defaultNarrationLanguage: e.target.value })
              }
              className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-sm dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.name}>
                  {l.name} ({l.nativeName})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Default AI Narrator Voice
            </label>
            <select
              value={settings.defaultAiVoice}
              onChange={(e) => onUpdateSettings({ ...settings, defaultAiVoice: e.target.value })}
              className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-sm dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
            >
              {AI_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} — {v.tone}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Server AI Connection
            </label>
            <div className="flex min-h-[42px] items-center rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 text-xs dark:border-[#26262D] dark:bg-[#0A0A0B]">
              {aiConfigured === true ? (
                <span className="font-medium text-green-600 dark:text-green-400">
                  Connected via server environment
                </span>
              ) : aiConfigured === false ? (
                <span className="font-medium text-amber-600 dark:text-amber-400">
                  Offline-only (configure GEMINI_API_KEY in Secrets)
                </span>
              ) : (
                <span className="text-neutral-500">Checking server capability...</span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Storage, Backup & Install App */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4 dark:border-[#26262D] dark:bg-[#121215]">
        <h2 className="font-story text-base font-semibold text-neutral-900 dark:text-white">
          {tr('Storage, Backup & Install', 'স্টোরেজ, ব্যাকআপ ও ইনস্টল')}
        </h2>

        <div className="font-story text-xs text-neutral-600 dark:text-neutral-400 tabular-nums">
          {tr('Local IndexedDB usage:', 'লোকাল স্টোরেজ ব্যবহার:')}{' '}
          <span className="font-mono font-semibold text-neutral-900 dark:text-white">{formatBytes(approxBytes)}</span>{' '}
          ({allData.projects.length} {tr('projects', 'প্রজেক্ট')}, {allData.pages.length} {tr('pages', 'পৃষ্ঠা')},{' '}
          {allData.translations.length} {tr('translations', 'অনুবাদ')}, {allData.audio.length} {tr('audio clips', 'অডিও')})
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={handleBackup}
            className="font-story inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-neutral-300 px-4 py-2 text-xs font-semibold text-neutral-800 hover:border-[#FF2D46] dark:border-[#26262D] dark:text-neutral-200 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            {tr('Download Full Backup', 'ব্যাকআপ ডাউনলোড')}
          </button>

          <input
            ref={restoreInputRef}
            type="file"
            accept="application/json"
            onChange={handleRestoreFile}
            className="hidden"
          />
          <button
            onClick={() => restoreInputRef.current?.click()}
            className="font-story inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-neutral-300 px-4 py-2 text-xs font-semibold text-neutral-800 hover:border-[#FF2D46] dark:border-[#26262D] dark:text-neutral-200 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            {tr('Restore Backup JSON', 'ব্যাকআপ রিস্টোর করুন')}
          </button>

          {onOpenCloud && (
            <button
              onClick={onOpenCloud}
              className="font-story inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#FF2D46]/50 bg-[#FF2D46]/10 px-4 py-2 text-xs font-semibold text-[#FF2D46] hover:bg-[#FF2D46]/15 cursor-pointer"
            >
              <Cloud className="h-3.5 w-3.5" />
              {tr('Open Firebase Cloud Control', 'ফায়ারবেস কন্ট্রোল খুলুন')}
            </button>
          )}

          {!isInstalled && (onOpenInstall || isInstallable || isIOS) && (
            <button
              onClick={() => {
                if (onOpenInstall) {
                  onOpenInstall();
                } else if (isInstallable) {
                  install();
                } else {
                  setShowIOSGuide((v) => !v);
                }
              }}
              className="font-story inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#FF2D46] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E0243C] cursor-pointer"
            >
              <Smartphone className="h-3.5 w-3.5" />
              {tr('Install Android / Mobile App', 'মোবাইলে অ্যাপ ইনস্টল করুন')}
            </button>
          )}
        </div>

        {showIOSGuide && (
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-700 dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-neutral-300">
            In Safari, tap the <strong>Share</strong> button, then select <strong>Add to Home Screen</strong> to install PORAN STORY AI.
          </div>
        )}
      </section>
    </div>
  );
};
