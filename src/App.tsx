import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BookOpen,
  Cloud,
  Download,
  FolderKanban,
  Home,
  Languages,
  Menu,
  PenLine,
  Plus,
  Settings,
  Smartphone,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import {
  ActiveView,
  AudioNarration,
  Character,
  DEFAULT_SETTINGS,
  ExportRecord,
  PageTranslation,
  Project,
  StoryPage,
  StudioSettings,
  getLanguageMeta,
} from './types';
import {
  FullWorkspaceData,
  addExportRecord,
  deleteAudio,
  deleteCharacter,
  deleteEpisodeCascade,
  deletePageCascade,
  deleteProjectCascade,
  deleteSeasonCascade,
  deleteTranslation,
  loadAllWorkspaceData,
  saveAudio,
  saveCharacter,
  saveEpisode,
  savePage,
  saveProject,
  saveSeason,
  saveSettings,
  saveTranslation,
  restoreFullBackup,
  STUDIO_IMAGES,
  purgeDemoData,
  uid,
} from './lib/db';
import {
  pushWorkspaceToCloud,
  subscribeToAuth,
  testFirestoreConnection,
} from './lib/firebase';
import { fetchAiHealth } from './lib/api';
import { getUiStrings } from './lib/i18n';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWA';
import { useStoryPlayer } from './hooks/useStoryPlayer';
import { SplashScreen } from './components/SplashScreen';
import { CreateStoryModal } from './components/CreateStoryModal';
import { LanguageSwitcher, QuickBnEnToggle } from './components/LanguageSwitcher';
import { AndroidInstallModal } from './components/AndroidInstallModal';
import { FirebaseControlView } from './components/FirebaseControlView';
import { StudioImage } from './components/StudioImage';
import { StoryAudioPlayer } from './components/StoryAudioPlayer';
import { DashboardView } from './components/DashboardView';
import { StoriesView } from './components/StoriesView';
import { CharacterManagerView } from './components/CharacterManagerView';
import { StructureManagerView } from './components/StructureManagerView';
import { PageEditorView } from './components/PageEditorView';
import { TranslationStudioView } from './components/TranslationStudioView';
import { VoiceStudioView } from './components/VoiceStudioView';
import { ExportCenterView } from './components/ExportCenterView';
import { SettingsView } from './components/SettingsView';

export default function App() {
  const networkOnline = useOnlineStatus();
  const pwa = usePWAInstall();
  const [data, setData] = useState<FullWorkspaceData>({
    projects: [],
    characters: [],
    seasons: [],
    episodes: [],
    pages: [],
    translations: [],
    audio: [],
    exports: [],
    settings: DEFAULT_SETTINGS,
  });
  const [loading, setLoading] = useState(true);
  const [showSplash, setShowSplash] = useState(false);
  const [activeView, setActiveView] = useState<ActiveView>('dashboard');
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [activePageId, setActivePageId] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [installBannerDismissed, setInstallBannerDismissed] = useState(false);
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [fbAuthReady, setFbAuthReady] = useState(false);
  const [fbReachable, setFbReachable] = useState<boolean | null>(null);
  const autoSyncTimerRef = useRef<number | null>(null);
  const [storyModal, setStoryModal] = useState<{ open: boolean; editing: Project | null }>({
    open: false,
    editing: null,
  });
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: 'info' | 'error' | 'success' } | null>(null);

  const notify = useCallback((msg: string, tone: 'info' | 'error' | 'success' = 'info') => {
    setToast({ msg, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3600);
  }, []);

  const refreshData = useCallback(async () => {
    const loaded = await loadAllWorkspaceData();
    setData(loaded);
    setActiveProjectId((curr) =>
      curr && loaded.projects.some((p) => p.id === curr)
        ? curr
        : loaded.settings.lastActiveProjectId || loaded.projects[0]?.id || ''
    );
    setActivePageId((curr) =>
      curr && loaded.pages.some((p) => p.id === curr)
        ? curr
        : loaded.settings.lastActivePageId || loaded.pages[0]?.id || ''
    );
    return loaded;
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await purgeDemoData();
        const loaded = await refreshData();
        if (active) {
          setShowSplash(!loaded.settings.skipSplash);
        }
      } catch (err) {
        console.error('Startup workspace load error:', err);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();
    fetchAiHealth()
      .then((h) => active && setAiConfigured(h.aiConfigured))
      .catch(() => active && setAiConfigured(false));
    testFirestoreConnection()
      .then((ok) => active && setFbReachable(ok))
      .catch(() => active && setFbReachable(false));
    let unsub: () => void = () => {};
    try {
      unsub = subscribeToAuth((user) => {
        if (!active) return;
        setFbUser(user);
        setFbAuthReady(true);
      });
    } catch (err) {
      console.error('Firebase auth init error:', err);
      setFbAuthReady(true);
    }
    return () => {
      active = false;
      unsub();
    };
  }, [refreshData]);

  // Apply theme, Android status-bar theme-color, & document direction
  const uiLang = data.settings.uiLanguage || 'English';
  const uiMeta = getLanguageMeta(uiLang);
  const t = getUiStrings(uiLang);

  useEffect(() => {
    const root = document.documentElement;
    if (data.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.dir = uiMeta.dir;
    root.lang = uiMeta.code;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', data.settings.theme === 'dark' ? '#07070A' : '#FFFFFF');
    }
  }, [data.settings.theme, uiMeta.dir, uiMeta.code]);

  const navItems: Array<{ id: ActiveView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: t.navDashboard, icon: Home },
    { id: 'stories', label: t.navStories, icon: BookOpen },
    { id: 'editor', label: t.navEditor, icon: PenLine },
    { id: 'structure', label: t.navStructure, icon: FolderKanban },
    { id: 'characters', label: t.navCharacters, icon: Users },
    { id: 'translation', label: t.navTranslation, icon: Languages },
    { id: 'voice', label: t.navVoice, icon: Volume2 },
    { id: 'export', label: t.navExport, icon: Download },
    { id: 'cloud', label: t.navCloud, icon: Cloud },
    { id: 'settings', label: t.navSettings, icon: Settings },
  ];

  const isOffline = !networkOnline || data.settings.offlineMode;
  const activeProject =
    data.projects.find((p) => p.id === activeProjectId) || data.projects[0] || null;

  const scheduleCloudAutoSync = useCallback(
    (latestData?: FullWorkspaceData) => {
      if (!fbUser || !networkOnline || data.settings.offlineMode || !data.settings.firebaseAutoSync) {
        return;
      }
      if (autoSyncTimerRef.current) window.clearTimeout(autoSyncTimerRef.current);
      autoSyncTimerRef.current = window.setTimeout(async () => {
        try {
          const snapshot = latestData || (await loadAllWorkspaceData());
          await pushWorkspaceToCloud(fbUser.uid, snapshot);
        } catch {
          // Silent background failure; manual control shows detailed errors
        }
      }, 2500);
    },
    [fbUser, networkOnline, data.settings.offlineMode, data.settings.firebaseAutoSync]
  );

  useEffect(() => {
    return () => {
      if (autoSyncTimerRef.current) window.clearTimeout(autoSyncTimerRef.current);
    };
  }, []);

  const handleUpdateSettings = async (next: StudioSettings) => {
    await saveSettings(next);
    setData((prev) => ({ ...prev, settings: next }));
  };

  const handleSwitchUiLanguage = async (langName: string) => {
    const meta = getLanguageMeta(langName);
    await handleUpdateSettings({ ...data.settings, uiLanguage: langName });
    notify(`${getUiStrings(langName).languageLabel}: ${meta.nativeName} (${meta.name})`, 'success');
  };

  const handleEnterSplash = async (skipFuture: boolean) => {
    setShowSplash(false);
    if (skipFuture) {
      await handleUpdateSettings({ ...data.settings, skipSplash: true });
    }
  };

  const handleSaveProject = async (
    payload: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    const now = Date.now();
    if (existingId) {
      const existing = data.projects.find((p) => p.id === existingId);
      if (!existing) return;
      await saveProject({ ...existing, ...payload, updatedAt: now });
      notify(`Updated “${payload.title}”.`, 'success');
    } else {
      const projId = uid('proj');
      const seasonId = uid('season');
      const epId = uid('ep');
      const pageId = uid('page');
      await saveProject({ id: projId, ...payload, createdAt: now, updatedAt: now });
      await saveSeason({ id: seasonId, projectId: projId, title: 'Season 1', order: 1, synopsis: '', createdAt: now, updatedAt: now });
      await saveEpisode({ id: epId, projectId: projId, seasonId, title: 'Episode 1', order: 1, summary: '', createdAt: now, updatedAt: now });
      await savePage({ id: pageId, projectId: projId, seasonId, episodeId: epId, pageNumber: 1, title: '', content: '', images: [], versions: [], createdAt: now, updatedAt: now });
      setActiveProjectId(projId);
      setActivePageId(pageId);
      setActiveView('editor');
      await handleUpdateSettings({ ...data.settings, lastActiveProjectId: projId, lastActivePageId: pageId });
      notify(`Created “${payload.title}”.`, 'success');
    }
    setStoryModal({ open: false, editing: null });
    const loaded = await refreshData();
    scheduleCloudAutoSync(loaded);
  };

  const handleDuplicateProject = async (projectId: string) => {
    const orig = data.projects.find((p) => p.id === projectId);
    if (!orig) return;
    const now = Date.now();
    const newProjId = uid('proj');
    await saveProject({ ...orig, id: newProjId, title: `${orig.title} (Copy)`, createdAt: now, updatedAt: now });
    const seasonMap: Record<string, string> = {};
    for (const s of data.seasons.filter((x) => x.projectId === projectId)) {
      const sid = uid('season');
      seasonMap[s.id] = sid;
      await saveSeason({ ...s, id: sid, projectId: newProjId, createdAt: now, updatedAt: now });
    }
    const epMap: Record<string, string> = {};
    for (const e of data.episodes.filter((x) => x.projectId === projectId)) {
      const eid = uid('ep');
      epMap[e.id] = eid;
      await saveEpisode({ ...e, id: eid, projectId: newProjId, seasonId: seasonMap[e.seasonId], createdAt: now, updatedAt: now });
    }
    for (const p of data.pages.filter((x) => x.projectId === projectId)) {
      await savePage({ ...p, id: uid('page'), projectId: newProjId, seasonId: seasonMap[p.seasonId], episodeId: epMap[p.episodeId], createdAt: now, updatedAt: now });
    }
    for (const c of data.characters.filter((x) => x.projectId === projectId)) {
      await saveCharacter({ ...c, id: uid('char'), projectId: newProjId, createdAt: now, updatedAt: now });
    }
    await refreshData();
    notify(`Duplicated “${orig.title}”.`, 'success');
  };

  const handleDeleteProject = async (projectId: string) => {
    await deleteProjectCascade(projectId);
    await refreshData();
    notify('Deleted story project.', 'info');
  };

  const handleSaveCharacter = async (
    payload: Omit<Character, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    const now = Date.now();
    if (existingId) {
      const prev = data.characters.find((c) => c.id === existingId);
      await saveCharacter({ ...(prev as Character), ...payload, id: existingId, updatedAt: now });
      notify(`Updated “${payload.name}”.`, 'success');
    } else {
      await saveCharacter({ id: uid('char'), ...payload, createdAt: now, updatedAt: now });
      notify(`Added “${payload.name}”.`, 'success');
    }
    await refreshData();
  };

  const handleDeleteCharacter = async (id: string) => {
    await deleteCharacter(id);
    await refreshData();
  };

  const handleAddSeason = async (title: string) => {
    if (!activeProject) return;
    const count = data.seasons.filter((s) => s.projectId === activeProject.id).length;
    const now = Date.now();
    await saveSeason({ id: uid('season'), projectId: activeProject.id, title, order: count + 1, synopsis: '', createdAt: now, updatedAt: now });
    await refreshData();
  };

  const handleRenameSeason = async (id: string, title: string) => {
    const s = data.seasons.find((x) => x.id === id);
    if (!s) return;
    await saveSeason({ ...s, title, updatedAt: Date.now() });
    await refreshData();
  };

  const handleDeleteSeason = async (id: string) => {
    await deleteSeasonCascade(id);
    await refreshData();
  };

  const handleReorderSeason = async (id: string, dir: 'up' | 'down') => {
    if (!activeProject) return;
    const list = data.seasons.filter((s) => s.projectId === activeProject.id).sort((a, b) => a.order - b.order);
    const idx = list.findIndex((s) => s.id === id);
    const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= list.length) return;
    await saveSeason({ ...list[idx], order: list[swapIdx].order });
    await saveSeason({ ...list[swapIdx], order: list[idx].order });
    await refreshData();
  };

  const handleAddEpisode = async (seasonId: string, title: string) => {
    if (!activeProject) return;
    const count = data.episodes.filter((e) => e.seasonId === seasonId).length;
    const now = Date.now();
    await saveEpisode({ id: uid('ep'), projectId: activeProject.id, seasonId, title, order: count + 1, summary: '', createdAt: now, updatedAt: now });
    await refreshData();
  };

  const handleRenameEpisode = async (id: string, title: string) => {
    const e = data.episodes.find((x) => x.id === id);
    if (!e) return;
    await saveEpisode({ ...e, title, updatedAt: Date.now() });
    await refreshData();
  };

  const handleDeleteEpisode = async (id: string) => {
    await deleteEpisodeCascade(id);
    await refreshData();
  };

  const handleReorderEpisode = async (id: string, dir: 'up' | 'down') => {
    const target = data.episodes.find((e) => e.id === id);
    if (!target) return;
    const list = data.episodes.filter((e) => e.seasonId === target.seasonId).sort((a, b) => a.order - b.order);
    const idx = list.findIndex((e) => e.id === id);
    const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= list.length) return;
    await saveEpisode({ ...list[idx], order: list[swapIdx].order });
    await saveEpisode({ ...list[swapIdx], order: list[idx].order });
    await refreshData();
  };

  const handleAddPage = async (seasonId: string, episodeId: string, title: string) => {
    if (!activeProject) return;
    const epPages = data.pages.filter((p) => p.episodeId === episodeId);
    const nextNum = epPages.reduce((m, p) => Math.max(m, p.pageNumber), 0) + 1;
    const now = Date.now();
    const newPage: StoryPage = { id: uid('page'), projectId: activeProject.id, seasonId, episodeId, pageNumber: nextNum, title, content: '', images: [], versions: [], createdAt: now, updatedAt: now };
    await savePage(newPage);
    await refreshData();
    setActivePageId(newPage.id);
    setActiveView('editor');
  };

  const handleRenamePage = async (id: string, title: string) => {
    const p = data.pages.find((x) => x.id === id);
    if (!p) return;
    await savePage({ ...p, title, updatedAt: Date.now() });
    await refreshData();
  };

  const handleDeletePage = async (id: string) => {
    await deletePageCascade(id);
    await refreshData();
  };

  const handleReorderPage = async (id: string, dir: 'up' | 'down') => {
    const target = data.pages.find((p) => p.id === id);
    if (!target) return;
    const list = data.pages.filter((p) => p.episodeId === target.episodeId).sort((a, b) => a.pageNumber - b.pageNumber);
    const idx = list.findIndex((p) => p.id === id);
    const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= list.length) return;
    await savePage({ ...list[idx], pageNumber: list[swapIdx].pageNumber });
    await savePage({ ...list[swapIdx], pageNumber: list[idx].pageNumber });
    await refreshData();
  };

  const handleUpdatePage = useCallback(
    async (page: StoryPage, createSnapshot = false, note = 'Saved snapshot') => {
      const next = { ...page };
      if (createSnapshot) {
        next.versions = [...(page.versions || []).slice(-14), { id: uid('ver'), content: page.content, savedAt: Date.now(), note }];
      }
      await savePage(next);
      const proj = data.projects.find((p) => p.id === page.projectId);
      if (proj) await saveProject({ ...proj, updatedAt: Date.now() });
      setData((prev) => ({
        ...prev,
        pages: prev.pages.map((p) => (p.id === next.id ? next : p)),
      }));
      scheduleCloudAutoSync();
    },
    [data.projects, scheduleCloudAutoSync]
  );

  const handleSaveTranslation = async (tr: PageTranslation) => {
    await saveTranslation(tr);
    const loaded = await refreshData();
    scheduleCloudAutoSync(loaded);
  };

  const handleDeleteTranslation = async (id: string) => {
    await deleteTranslation(id);
    await refreshData();
  };

  const handleSaveAudio = async (a: AudioNarration) => {
    await saveAudio(a);
    await refreshData();
  };

  const handleDeleteAudio = async (id: string) => {
    await deleteAudio(id);
    await refreshData();
  };

  const storyPlayer = useStoryPlayer({
    projects: data.projects,
    pages: data.pages,
    translations: data.translations,
    audioList: data.audio,
    defaultAiVoice: data.settings.defaultAiVoice,
    isOffline,
    onSaveAudio: handleSaveAudio,
    onNotify: notify,
  });

  const handleRecordExport = async (record: Omit<ExportRecord, 'id' | 'createdAt'>) => {
    await addExportRecord({ ...record, id: uid('exp'), createdAt: Date.now() });
    await refreshData();
  };

  const selectProjectAndOpen = (projectId: string, pageId?: string) => {
    setActiveProjectId(projectId);
    if (pageId) {
      setActivePageId(pageId);
    } else {
      const firstPage = data.pages.find((p) => p.projectId === projectId);
      if (firstPage) setActivePageId(firstPage.id);
    }
    setActiveView('editor');
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#07070A] text-white">
        <div className="flex flex-col items-center text-center">
          <img
            src={STUDIO_IMAGES.logo}
            alt="PORAN STORY AI"
            className="mb-4 h-16 w-16 rounded-2xl border border-[#252734] object-cover shadow-lg shadow-[#FF2D46]/15"
          />
          <div className="font-display text-4xl font-bold tracking-wider">PORAN STORY AI</div>
          <p className="mt-2 text-xs text-neutral-400">Poran Studio...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F6FA] text-neutral-900 dark:bg-[#07070A] dark:text-[#F4F5F8]">
      {showSplash && (
        <SplashScreen
          uiLanguage={uiLang}
          onChangeLanguage={handleSwitchUiLanguage}
          onEnter={handleEnterSplash}
        />
      )}

      <div className="flex min-h-screen">
        {/* Redesigned Floating Studio Sidebar (Desktop) */}
        <aside className="hidden lg:flex lg:w-[258px] lg:shrink-0 lg:flex-col border-r border-neutral-200 bg-white dark:border-[#252734] dark:bg-[#0D0E13]">
          <div className="flex h-16 items-center justify-between px-5 border-b border-neutral-200 dark:border-[#252734]">
            <button
              onClick={() => setActiveView('dashboard')}
              className="flex items-center gap-2.5 font-display text-2xl font-bold tracking-wide text-neutral-900 dark:text-white whitespace-nowrap cursor-pointer"
            >
              <img
                src={STUDIO_IMAGES.logo}
                alt="PORAN STORY AI"
                className="h-8 w-8 rounded-lg border border-neutral-200 dark:border-[#252734] object-cover shrink-0"
              />
              <span>
                PORAN <span className="text-[#FF2D46]">STORY</span>
              </span>
            </button>
          </div>

          {/* Active Story Switcher with Thumbnail */}
          <div className="p-4 border-b border-neutral-200 dark:border-[#252734]">
            <div className="mb-2 flex items-center gap-2.5">
              {activeProject && (
                <div className="h-9 w-12 shrink-0 overflow-hidden rounded-lg">
                  <StudioImage
                    src={activeProject.coverImage}
                    alt={activeProject.title}
                    fallbackTitle={activeProject.title}
                    className="h-full w-full object-cover"
                  />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-neutral-500">{t.activeStory}</div>
                <div className="truncate text-xs font-bold text-neutral-900 dark:text-white">
                  {activeProject?.title || '—'}
                </div>
              </div>
            </div>
            <select
              value={activeProject?.id || ''}
              onChange={(e) => {
                setActiveProjectId(e.target.value);
                const first = data.pages.find((p) => p.projectId === e.target.value);
                if (first) setActivePageId(first.id);
              }}
              className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-2.5 py-2 text-xs font-semibold text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#252734] dark:bg-[#13141B] dark:text-white"
            >
              {data.projects.length === 0 ? (
                <option value="">—</option>
              ) : (
                data.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))
              )}
            </select>
          </div>

          <nav className="flex-1 overflow-y-auto p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveView(item.id)}
                  className={`flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#FF2D46] text-white'
                      : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-300 dark:hover:bg-[#1A1C26] dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate font-story">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="border-t border-neutral-200 p-4 space-y-2.5 text-[11px] dark:border-[#252734]">
            {!pwa.isInstalled && (
              <button
                onClick={() => setInstallModalOpen(true)}
                className="font-story flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl border border-[#FF2D46]/40 bg-[#FF2D46]/10 px-3 text-xs font-semibold text-[#FF2D46] hover:bg-[#FF2D46]/15 cursor-pointer"
              >
                <Smartphone className="h-3.5 w-3.5" />
                {t.installAppLabel}
              </button>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold text-neutral-500 font-story truncate">
                {uiLang === 'Bengali' ? 'দ্রুত ভাষা' : 'Quick'}
              </span>
              <QuickBnEnToggle
                value={uiLang}
                onChange={handleSwitchUiLanguage}
                size="sm"
              />
            </div>
            <LanguageSwitcher
              value={uiLang}
              onChange={handleSwitchUiLanguage}
              label={t.uiLanguageSetting}
              align="left"
            />
            <div className="flex items-center justify-between pt-1">
              <span className={isOffline ? 'font-semibold text-amber-500' : 'font-semibold text-green-600 dark:text-green-400'}>
                {isOffline ? t.offlineMode : t.onlineSaved}
              </span>
              <span className="text-neutral-500 font-story">{t.studioTag}</span>
            </div>
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex flex-1 flex-col min-w-0 studio-canvas">
          {/* Persistent Android App Bar on EVERY page */}
          <header className="pt-safe sticky top-0 z-30 flex min-h-[56px] items-center justify-between gap-2 sm:gap-3 border-b border-neutral-200/80 bg-white/95 px-3 sm:px-4 backdrop-blur-md lg:h-16 lg:px-8 dark:border-[#252734] dark:bg-[#07070A]/90">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                onClick={() => setActiveView('dashboard')}
                className="flex items-center gap-2 lg:hidden shrink-0 cursor-pointer"
                aria-label="PORAN STORY AI"
              >
                <img
                  src={STUDIO_IMAGES.logo}
                  alt="PORAN STORY AI"
                  className="h-8 w-8 rounded-xl border border-neutral-200 dark:border-[#252734] object-cover shrink-0"
                />
                <span className="hidden sm:inline font-display text-xl font-bold tracking-wide text-neutral-900 dark:text-white whitespace-nowrap">
                  PORAN <span className="text-[#FF2D46]">AI</span>
                </span>
              </button>
              <span className="hidden lg:block font-story truncate text-sm font-semibold text-neutral-700 dark:text-neutral-200">
                {navItems.find((n) => n.id === activeView)?.label}
                {activeProject && activeView !== 'stories' && activeView !== 'settings' && activeView !== 'cloud'
                  ? ` · ${activeProject.title}`
                  : ''}
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              {/* Quick Firebase Cloud Control button */}
              <button
                onClick={() => setActiveView('cloud')}
                aria-label={t.navCloud}
                title={t.navCloud}
                className={`relative inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors cursor-pointer shrink-0 ${
                  activeView === 'cloud'
                    ? 'border-[#FF2D46] bg-[#FF2D46]/15 text-[#FF2D46]'
                    : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-[#FF2D46] dark:border-[#252734] dark:bg-[#13141B] dark:text-neutral-200'
                }`}
              >
                <Cloud className="h-4 w-4" />
                <span
                  className={`absolute right-1 top-1 h-2 w-2 rounded-full ${
                    isOffline
                      ? 'bg-amber-500'
                      : fbUser
                      ? 'bg-green-500'
                      : 'bg-neutral-400'
                  }`}
                />
              </button>

              {/* One-tap বাংলা / EN Switcher visible on EVERY page */}
              <QuickBnEnToggle
                value={uiLang}
                onChange={handleSwitchUiLanguage}
                size="sm"
              />

              {/* Global 13-Language Option visible on EVERY menu and EVERY page! */}
              <LanguageSwitcher
                value={uiLang}
                onChange={handleSwitchUiLanguage}
                label={t.uiLanguageSetting}
                compact
                align="right"
              />

              <button
                onClick={() => setStoryModal({ open: true, editing: null })}
                aria-label={t.newStory}
                className="inline-flex min-h-[36px] sm:min-h-[38px] items-center gap-1.5 rounded-xl bg-[#FF2D46] px-2.5 sm:px-4 py-2 text-xs font-semibold text-white hover:bg-[#E0243C] active:scale-[0.97] transition-transform whitespace-nowrap cursor-pointer shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline font-story">{t.newStory}</span>
              </button>
            </div>
          </header>

          {/* Beginner-friendly Android Install Strip (auto-hidden when already installed) */}
          {!pwa.isInstalled && !installBannerDismissed && activeView === 'dashboard' && (
            <div className="mx-4 mt-4 lg:mx-8 flex items-center justify-between gap-3 rounded-2xl border border-[#FF2D46]/30 bg-gradient-to-r from-[#FF2D46]/12 via-white to-white px-4 py-3 dark:from-[#FF2D46]/15 dark:via-[#13141B] dark:to-[#13141B]">
              <button
                onClick={() => setInstallModalOpen(true)}
                className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
              >
                <img
                  src={STUDIO_IMAGES.logo}
                  alt="PORAN STORY AI"
                  className="h-10 w-10 rounded-xl border border-neutral-200 dark:border-[#252734] object-cover shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-story truncate text-xs sm:text-sm font-bold text-neutral-900 dark:text-white">
                    {uiLang === 'Bengali'
                      ? 'মোবাইলে PORAN STORY AI অ্যাপ ইনস্টল করুন'
                      : 'Install PORAN STORY AI as an Android App'}
                  </div>
                  <div className="font-story truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                    {uiLang === 'Bengali'
                      ? 'সহজ ধাপ দেখুন ও অফলাইনে ব্যবহার করুন'
                      : 'Step-by-step guide · Works offline on your phone'}
                  </div>
                </div>
              </button>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => setInstallModalOpen(true)}
                  className="font-story inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#FF2D46] px-3 text-xs font-semibold text-white hover:bg-[#E0243C] cursor-pointer"
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  <span>{uiLang === 'Bengali' ? 'ইনস্টল' : 'Install'}</span>
                </button>
                <button
                  onClick={() => setInstallBannerDismissed(true)}
                  aria-label="Dismiss"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Main Active View */}
          <main className="flex-1 px-4 pt-5 pb-28 lg:px-8 lg:pt-7 lg:pb-10">
            {activeView === 'dashboard' && (
              <DashboardView
                projects={data.projects}
                activeProject={activeProject}
                characters={data.characters}
                seasons={data.seasons}
                episodes={data.episodes}
                pages={data.pages}
                translations={data.translations}
                t={t}
                uiLanguage={uiLang}
                onNavigate={setActiveView}
                onOpenCreateStory={() => setStoryModal({ open: true, editing: null })}
                onSelectProjectAndOpen={selectProjectAndOpen}
                onListenPage={(page) =>
                  storyPlayer.playPage(page, {
                    preferAi: data.settings.defaultVoiceEngine === 'online' && !isOffline,
                  })
                }
              />
            )}
            {activeView === 'stories' && (
              <StoriesView
                projects={data.projects}
                seasons={data.seasons}
                episodes={data.episodes}
                pages={data.pages}
                activeProjectId={activeProject?.id}
                uiLanguage={uiLang}
                onOpenProject={(id) => selectProjectAndOpen(id)}
                onCreateNew={() => setStoryModal({ open: true, editing: null })}
                onEditProject={(proj) => setStoryModal({ open: true, editing: proj })}
                onDuplicateProject={handleDuplicateProject}
                onDeleteProject={handleDeleteProject}
              />
            )}
            {activeView === 'characters' && (
              <CharacterManagerView
                project={activeProject}
                characters={data.characters}
                isOffline={isOffline}
                uiLanguage={uiLang}
                onSaveCharacter={handleSaveCharacter}
                onDeleteCharacter={handleDeleteCharacter}
                onNotify={notify}
              />
            )}
            {activeView === 'structure' && (
              <StructureManagerView
                project={activeProject}
                seasons={data.seasons}
                episodes={data.episodes}
                pages={data.pages}
                uiLanguage={uiLang}
                onAddSeason={handleAddSeason}
                onRenameSeason={handleRenameSeason}
                onDeleteSeason={handleDeleteSeason}
                onReorderSeason={handleReorderSeason}
                onAddEpisode={handleAddEpisode}
                onRenameEpisode={handleRenameEpisode}
                onDeleteEpisode={handleDeleteEpisode}
                onReorderEpisode={handleReorderEpisode}
                onAddPage={handleAddPage}
                onRenamePage={handleRenamePage}
                onDeletePage={handleDeletePage}
                onReorderPage={handleReorderPage}
                onOpenPage={(pid) => {
                  setActivePageId(pid);
                  setActiveView('editor');
                }}
                onPlayEpisode={(epId) =>
                  storyPlayer.playEpisode(
                    epId,
                    activeProject?.primaryLanguage,
                    data.settings.defaultVoiceEngine === 'online' && !isOffline
                  )
                }
                onPlayPage={(page) =>
                  storyPlayer.playPage(page, {
                    preferAi: data.settings.defaultVoiceEngine === 'online' && !isOffline,
                  })
                }
                onNotify={notify}
              />
            )}
            {activeView === 'editor' && (
              <PageEditorView
                project={activeProject}
                seasons={data.seasons}
                episodes={data.episodes}
                pages={data.pages}
                characters={data.characters}
                translations={data.translations}
                activePageId={activePageId}
                editorFontSize={data.settings.editorFontSize}
                autoSave={data.settings.autoSave}
                isOffline={isOffline}
                uiLanguage={uiLang}
                t={t}
                onSelectPage={setActivePageId}
                onUpdatePage={handleUpdatePage}
                onSaveTranslation={handleSaveTranslation}
                onAddPage={handleAddPage}
                onOpenCharacters={() => setActiveView('characters')}
                onListenPage={(page, language, currentDraftText) =>
                  storyPlayer.playPage(page, {
                    language,
                    overrideText: currentDraftText,
                    preferAi: data.settings.defaultVoiceEngine === 'online' && !isOffline,
                  })
                }
                onNotify={notify}
              />
            )}
            {activeView === 'translation' && (
              <TranslationStudioView
                project={activeProject}
                seasons={data.seasons}
                episodes={data.episodes}
                pages={data.pages}
                characters={data.characters}
                translations={data.translations}
                isOffline={isOffline}
                uiLanguage={uiLang}
                onSaveTranslation={handleSaveTranslation}
                onDeleteTranslation={handleDeleteTranslation}
                onNotify={notify}
              />
            )}
            {activeView === 'voice' && (
              <VoiceStudioView
                project={activeProject}
                episodes={data.episodes}
                pages={data.pages}
                translations={data.translations}
                audioList={data.audio}
                defaultLanguage={data.settings.defaultNarrationLanguage}
                defaultEngine={data.settings.defaultVoiceEngine}
                defaultAiVoice={data.settings.defaultAiVoice}
                isOffline={isOffline}
                uiLanguage={uiLang}
                onSaveAudio={handleSaveAudio}
                onDeleteAudio={handleDeleteAudio}
                onNotify={notify}
              />
            )}
            {activeView === 'export' && (
              <ExportCenterView
                project={activeProject}
                allData={data}
                characters={data.characters}
                seasons={data.seasons}
                episodes={data.episodes}
                pages={data.pages}
                translations={data.translations}
                audioList={data.audio}
                exportsHistory={data.exports}
                uiLanguage={uiLang}
                onRecordExport={handleRecordExport}
                onNotify={notify}
              />
            )}
            {activeView === 'cloud' && (
              <FirebaseControlView
                user={fbUser}
                authReady={fbAuthReady}
                cloudReachable={fbReachable}
                isOffline={isOffline}
                allData={data}
                settings={data.settings}
                uiLanguage={uiLang}
                onUpdateSettings={handleUpdateSettings}
                onRestoreFromCloud={async (cloudData) => {
                  await restoreFullBackup(cloudData);
                  await refreshData();
                }}
                onNotify={notify}
              />
            )}
            {activeView === 'settings' && (
              <SettingsView
                settings={data.settings}
                allData={data}
                aiConfigured={aiConfigured}
                onUpdateSettings={handleUpdateSettings}
                onDataRestored={async () => {
                  await refreshData();
                }}
                onOpenCloud={() => setActiveView('cloud')}
                onOpenInstall={() => setInstallModalOpen(true)}
                onNotify={notify}
              />
            )}
          </main>
        </div>
      </div>

      {/* Android Material-Style Bottom Navigation Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-neutral-200/90 bg-white/95 backdrop-blur-md pb-safe lg:hidden dark:border-[#252734] dark:bg-[#0D0E13]/95">
        {(
          [
            { id: 'dashboard', label: t.mobHome, icon: Home },
            { id: 'stories', label: t.mobStories, icon: BookOpen },
            { id: 'editor', label: t.mobWrite, icon: PenLine },
            { id: 'voice', label: t.mobVoice, icon: Volume2 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeView === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setActiveView(tab.id);
                setMobileMenuOpen(false);
              }}
              className="flex h-[62px] flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer active:scale-95 transition-transform"
            >
              <span
                className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                  active
                    ? 'bg-[#FF2D46]/15 text-[#FF2D46]'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                <Icon className="h-[19px] w-[19px]" />
              </span>
              <span
                className={`font-story ${
                  active ? 'text-[#FF2D46]' : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
        <button
          onClick={() => setMobileMenuOpen((v) => !v)}
          className="flex h-[62px] flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer active:scale-95 transition-transform"
        >
          <span
            className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
              mobileMenuOpen || activeView === 'cloud' || activeView === 'settings'
                ? 'bg-[#FF2D46]/15 text-[#FF2D46]'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            {mobileMenuOpen ? <X className="h-[19px] w-[19px]" /> : <Menu className="h-[19px] w-[19px]" />}
          </span>
          <span
            className={`font-story ${
              mobileMenuOpen ? 'text-[#FF2D46]' : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            {t.mobMore}
          </span>
        </button>
      </nav>

      {/* Mobile More Drawer (includes Language Switcher!) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-black/65 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl border-t border-neutral-200 bg-white p-5 pb-8 dark:border-[#252734] dark:bg-[#13141B]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-neutral-300 dark:bg-neutral-700" />
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-neutral-500 font-story">
                {t.uiLanguageSetting}
              </span>
              <div className="flex items-center gap-2">
                <QuickBnEnToggle
                  value={uiLang}
                  onChange={handleSwitchUiLanguage}
                  size="sm"
                />
                <LanguageSwitcher
                  value={uiLang}
                  onChange={handleSwitchUiLanguage}
                  compact
                  align="right"
                />
              </div>
            </div>
            {!pwa.isInstalled && (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setInstallModalOpen(true);
                }}
                className="font-story mb-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#FF2D46] px-4 text-sm font-semibold text-white active:scale-[0.98] transition-transform cursor-pointer"
              >
                <Smartphone className="h-4 w-4" />
                {t.installAppLabel}
              </button>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { id: 'cloud', label: t.navCloud, icon: Cloud },
                  { id: 'structure', label: t.navStructure, icon: FolderKanban },
                  { id: 'characters', label: t.navCharacters, icon: Users },
                  { id: 'translation', label: t.navTranslation, icon: Languages },
                  { id: 'export', label: t.navExport, icon: Download },
                  { id: 'settings', label: t.navSettings, icon: Settings },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex min-h-[48px] items-center gap-2.5 rounded-2xl border px-3.5 text-xs font-semibold cursor-pointer font-story active:scale-[0.98] transition-transform ${
                      activeView === item.id
                        ? 'border-[#FF2D46] bg-[#FF2D46]/10 text-[#FF2D46]'
                        : 'border-neutral-200 text-neutral-800 dark:border-[#252734] dark:text-neutral-200'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {installModalOpen && (
        <AndroidInstallModal
          uiLanguage={uiLang}
          isInstallable={pwa.isInstallable}
          isInstalled={pwa.isInstalled}
          isIOS={pwa.isIOS}
          onInstall={pwa.install}
          onClose={() => setInstallModalOpen(false)}
        />
      )}

      {storyModal.open && (
        <CreateStoryModal
          initialProject={storyModal.editing}
          defaultLanguage={data.settings.defaultStoryLanguage}
          uiLanguage={uiLang}
          onClose={() => setStoryModal({ open: false, editing: null })}
          onSave={handleSaveProject}
        />
      )}

      {storyPlayer.track && (
        <StoryAudioPlayer
          track={storyPlayer.track}
          isPlaying={storyPlayer.isPlaying}
          isPaused={storyPlayer.isPaused}
          isLoading={storyPlayer.isLoading}
          speed={storyPlayer.speed}
          autoNext={storyPlayer.autoNext}
          t={t}
          onTogglePause={storyPlayer.togglePause}
          onPrev={() => storyPlayer.skipRelative(-1)}
          onNext={() => storyPlayer.skipRelative(1)}
          onSpeedChange={storyPlayer.setSpeed}
          onToggleAutoNext={() => storyPlayer.setAutoNext((v) => !v)}
          onStop={storyPlayer.stop}
          onOpenPage={(projectId, pageId) => selectProjectAndOpen(projectId, pageId)}
        />
      )}

      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-xl lg:bottom-6 ${
            toast.tone === 'error'
              ? 'border-red-500/40 bg-[#1A0D10] text-[#FF8A98]'
              : toast.tone === 'success'
              ? 'border-green-500/40 bg-[#0D1A12] text-green-300'
              : 'border-neutral-700 bg-[#13141B] text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
