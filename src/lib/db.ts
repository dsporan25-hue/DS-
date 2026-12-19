import { openDB, DBSchema, IDBPDatabase } from 'idb';
import {
  AudioNarration,
  Character,
  DEFAULT_SETTINGS,
  Episode,
  ExportRecord,
  PageTranslation,
  Project,
  Season,
  StoryPage,
  StudioSettings,
} from '../types';

interface PoranDB extends DBSchema {
  projects: { key: string; value: Project };
  characters: { key: string; value: Character; indexes: { 'by-project': string } };
  seasons: { key: string; value: Season; indexes: { 'by-project': string } };
  episodes: { key: string; value: Episode; indexes: { 'by-project': string; 'by-season': string } };
  pages: { key: string; value: StoryPage; indexes: { 'by-project': string; 'by-episode': string } };
  translations: { key: string; value: PageTranslation; indexes: { 'by-project': string; 'by-page': string } };
  audio: { key: string; value: AudioNarration; indexes: { 'by-project': string; 'by-page': string } };
  exports: { key: string; value: ExportRecord };
  settings: { key: string; value: StudioSettings };
}

const DB_NAME = 'poran_story_ai_db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<PoranDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<PoranDB>> {
  if (!dbPromise) {
    dbPromise = openDB<PoranDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('projects')) {
          db.createObjectStore('projects', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('characters')) {
          const store = db.createObjectStore('characters', { keyPath: 'id' });
          store.createIndex('by-project', 'projectId');
        }
        if (!db.objectStoreNames.contains('seasons')) {
          const store = db.createObjectStore('seasons', { keyPath: 'id' });
          store.createIndex('by-project', 'projectId');
        }
        if (!db.objectStoreNames.contains('episodes')) {
          const store = db.createObjectStore('episodes', { keyPath: 'id' });
          store.createIndex('by-project', 'projectId');
          store.createIndex('by-season', 'seasonId');
        }
        if (!db.objectStoreNames.contains('pages')) {
          const store = db.createObjectStore('pages', { keyPath: 'id' });
          store.createIndex('by-project', 'projectId');
          store.createIndex('by-episode', 'episodeId');
        }
        if (!db.objectStoreNames.contains('translations')) {
          const store = db.createObjectStore('translations', { keyPath: 'id' });
          store.createIndex('by-project', 'projectId');
          store.createIndex('by-page', 'pageId');
        }
        if (!db.objectStoreNames.contains('audio')) {
          const store = db.createObjectStore('audio', { keyPath: 'id' });
          store.createIndex('by-project', 'projectId');
          store.createIndex('by-page', 'pageId');
        }
        if (!db.objectStoreNames.contains('exports')) {
          db.createObjectStore('exports', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export const uid = (prefix = 'id') =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

// Exact generated studio splash asset path
export const STUDIO_IMAGES = {
  splashArt: '/src/assets/images/studio_splash_art_1797687198989.jpg',
  logo: '/logo.png',
};

export interface FullWorkspaceData {
  projects: Project[];
  characters: Character[];
  seasons: Season[];
  episodes: Episode[];
  pages: StoryPage[];
  translations: PageTranslation[];
  audio: AudioNarration[];
  exports: ExportRecord[];
  settings: StudioSettings;
}

const DEMO_PROJECT_ID = 'proj_bilak_super';

export async function purgeDemoData(): Promise<void> {
  const db = await getDB();
  const hasDemoProject = await db.get('projects', DEMO_PROJECT_ID);

  if (hasDemoProject) {
    await deleteProjectCascade(DEMO_PROJECT_ID);
  }

  // Also clear any stray demo records by ID in case of partial data
  const tx = db.transaction(
    ['characters', 'seasons', 'episodes', 'pages', 'translations', 'audio', 'settings'],
    'readwrite'
  );

  for (const id of ['char_bilak_01', 'char_mira_01']) {
    await tx.objectStore('characters').delete(id);
  }
  for (const id of ['season_bilak_01', 'season_bilak_02']) {
    await tx.objectStore('seasons').delete(id);
  }
  for (const id of ['ep_bilak_01', 'ep_bilak_02', 'ep_bilak_03']) {
    await tx.objectStore('episodes').delete(id);
  }
  for (const id of ['page_bilak_01', 'page_bilak_02', 'page_bilak_03', 'page_bilak_04']) {
    await tx.objectStore('pages').delete(id);
  }
  await tx.objectStore('translations').delete('page_bilak_01__English');

  const settings = await tx.objectStore('settings').get('default');
  if (
    settings &&
    (settings.lastActiveProjectId === DEMO_PROJECT_ID ||
      (settings.lastActivePageId && settings.lastActivePageId.startsWith('page_bilak_')))
  ) {
    await tx.objectStore('settings').put({
      ...settings,
      lastActiveProjectId:
        settings.lastActiveProjectId === DEMO_PROJECT_ID ? undefined : settings.lastActiveProjectId,
      lastActivePageId:
        settings.lastActivePageId && settings.lastActivePageId.startsWith('page_bilak_')
          ? undefined
          : settings.lastActivePageId,
    });
  }

  await tx.done;
}

export async function loadAllWorkspaceData(): Promise<FullWorkspaceData> {
  const db = await getDB();
  const [projects, characters, seasons, episodes, pages, translations, audio, exportsList, settings] =
    await Promise.all([
      db.getAll('projects'),
      db.getAll('characters'),
      db.getAll('seasons'),
      db.getAll('episodes'),
      db.getAll('pages'),
      db.getAll('translations'),
      db.getAll('audio'),
      db.getAll('exports'),
      db.get('settings', 'default'),
    ]);

  return {
    projects: projects.sort((a, b) => b.updatedAt - a.updatedAt),
    characters,
    seasons: seasons.sort((a, b) => a.order - b.order),
    episodes: episodes.sort((a, b) => a.order - b.order),
    pages: pages.sort((a, b) => a.pageNumber - b.pageNumber),
    translations,
    audio: audio.sort((a, b) => b.createdAt - a.createdAt),
    exports: exportsList.sort((a, b) => b.createdAt - a.createdAt),
    settings: settings || DEFAULT_SETTINGS,
  };
}

export async function saveSettings(settings: StudioSettings) {
  const db = await getDB();
  await db.put('settings', settings);
}

export async function saveProject(project: Project) {
  const db = await getDB();
  await db.put('projects', project);
}

export async function deleteProjectCascade(projectId: string) {
  const db = await getDB();
  const tx = db.transaction(
    ['projects', 'characters', 'seasons', 'episodes', 'pages', 'translations', 'audio'],
    'readwrite'
  );
  await tx.objectStore('projects').delete(projectId);
  for (const storeName of [
    'characters',
    'seasons',
    'episodes',
    'pages',
    'translations',
    'audio',
  ] as const) {
    const keys = await tx.objectStore(storeName).index('by-project').getAllKeys(projectId);
    for (const k of keys) await tx.objectStore(storeName).delete(k);
  }
  await tx.done;
}

export async function saveCharacter(character: Character) {
  const db = await getDB();
  await db.put('characters', character);
}

export async function deleteCharacter(id: string) {
  const db = await getDB();
  await db.delete('characters', id);
}

export async function saveSeason(season: Season) {
  const db = await getDB();
  await db.put('seasons', season);
}

export async function deleteSeasonCascade(seasonId: string) {
  const db = await getDB();
  const eps = await db.getAllFromIndex('episodes', 'by-season', seasonId);
  const tx = db.transaction(['seasons', 'episodes', 'pages', 'translations', 'audio'], 'readwrite');
  await tx.objectStore('seasons').delete(seasonId);
  for (const ep of eps) {
    await tx.objectStore('episodes').delete(ep.id);
    const pages = await tx.objectStore('pages').index('by-episode').getAll(ep.id);
    for (const p of pages) {
      await tx.objectStore('pages').delete(p.id);
      const tKeys = await tx.objectStore('translations').index('by-page').getAllKeys(p.id);
      for (const tk of tKeys) await tx.objectStore('translations').delete(tk);
      const aKeys = await tx.objectStore('audio').index('by-page').getAllKeys(p.id);
      for (const ak of aKeys) await tx.objectStore('audio').delete(ak);
    }
  }
  await tx.done;
}

export async function saveEpisode(episode: Episode) {
  const db = await getDB();
  await db.put('episodes', episode);
}

export async function deleteEpisodeCascade(episodeId: string) {
  const db = await getDB();
  const tx = db.transaction(['episodes', 'pages', 'translations', 'audio'], 'readwrite');
  await tx.objectStore('episodes').delete(episodeId);
  const pages = await tx.objectStore('pages').index('by-episode').getAll(episodeId);
  for (const p of pages) {
    await tx.objectStore('pages').delete(p.id);
    const tKeys = await tx.objectStore('translations').index('by-page').getAllKeys(p.id);
    for (const tk of tKeys) await tx.objectStore('translations').delete(tk);
    const aKeys = await tx.objectStore('audio').index('by-page').getAllKeys(p.id);
    for (const ak of aKeys) await tx.objectStore('audio').delete(ak);
  }
  await tx.done;
}

export async function savePage(page: StoryPage) {
  const db = await getDB();
  await db.put('pages', page);
}

export async function deletePageCascade(pageId: string) {
  const db = await getDB();
  const tx = db.transaction(['pages', 'translations', 'audio'], 'readwrite');
  await tx.objectStore('pages').delete(pageId);
  const tKeys = await tx.objectStore('translations').index('by-page').getAllKeys(pageId);
  for (const tk of tKeys) await tx.objectStore('translations').delete(tk);
  const aKeys = await tx.objectStore('audio').index('by-page').getAllKeys(pageId);
  for (const ak of aKeys) await tx.objectStore('audio').delete(ak);
  await tx.done;
}

export async function saveTranslation(translation: PageTranslation) {
  const db = await getDB();
  await db.put('translations', translation);
}

export async function deleteTranslation(id: string) {
  const db = await getDB();
  await db.delete('translations', id);
}

export async function saveAudio(audio: AudioNarration) {
  const db = await getDB();
  await db.put('audio', audio);
}

export async function deleteAudio(id: string) {
  const db = await getDB();
  await db.delete('audio', id);
}

export async function addExportRecord(record: ExportRecord) {
  const db = await getDB();
  await db.put('exports', record);
}

export async function restoreFullBackup(data: Partial<FullWorkspaceData>): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(
    ['projects', 'characters', 'seasons', 'episodes', 'pages', 'translations', 'audio', 'exports', 'settings'],
    'readwrite'
  );
  if (data.projects) for (const item of data.projects) await tx.objectStore('projects').put(item);
  if (data.characters) for (const item of data.characters) await tx.objectStore('characters').put(item);
  if (data.seasons) for (const item of data.seasons) await tx.objectStore('seasons').put(item);
  if (data.episodes) for (const item of data.episodes) await tx.objectStore('episodes').put(item);
  if (data.pages) for (const item of data.pages) await tx.objectStore('pages').put(item);
  if (data.translations) for (const item of data.translations) await tx.objectStore('translations').put(item);
  if (data.audio) for (const item of data.audio) await tx.objectStore('audio').put(item);
  if (data.exports) for (const item of data.exports) await tx.objectStore('exports').put(item);
  if (data.settings) await tx.objectStore('settings').put({ ...DEFAULT_SETTINGS, ...data.settings, id: 'default' });
  await tx.done;
}
