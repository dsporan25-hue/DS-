import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { FullWorkspaceData } from './db';
import type {
  Character,
  Episode,
  PageTranslation,
  Project,
  Season,
  StoryPage,
  StudioSettings,
} from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isQuotaExceededError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return msg.toLowerCase().includes('quota exceeded') || msg.includes('resource-exhausted');
}

export function formatFriendlyFirebaseError(error: unknown, isBn: boolean): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (isQuotaExceededError(error)) {
    return isBn
      ? 'আজকের ফায়ারবেস ফ্রি লিমিট শেষ হয়েছে। আগামীকাল আবার চেষ্টা করুন অথবা Firebase কনসোলে প্ল্যান দেখুন।'
      : 'Daily Firebase free-tier quota exceeded. Quota resets at midnight Pacific time.';
  }
  if (raw.includes('popup-closed-by-user')) {
    return isBn ? 'সাইন-ইন উইন্ডো বন্ধ করা হয়েছে।' : 'Sign-in window was closed.';
  }
  if (raw.includes('popup-blocked')) {
    return isBn
      ? 'ব্রাউজার পপ-আপ ব্লক করেছে। পপ-আপ অনুমতি দিয়ে আবার চেষ্টা করুন।'
      : 'Browser blocked the sign-in popup. Please allow popups and try again.';
  }
  if (raw.includes('network-request-failed') || raw.toLowerCase().includes('offline')) {
    return isBn
      ? 'ইন্টারনেট সংযোগ নেই। অনলাইনে এসে আবার চেষ্টা করুন।'
      : 'No internet connection. Reconnect to sync with Firebase.';
  }
  if (raw.includes('unauthorized-domain')) {
    return isBn
      ? 'এই ডোমেইনটি Firebase Console-এ অনুমোদিত নয়। Authentication → Settings → Authorized domains-এ appassets.androidplatform.net যোগ করুন।'
      : 'This domain is not authorized in Firebase Auth. Add appassets.androidplatform.net under Authentication → Settings → Authorized domains.';
  }
  if (raw.includes('cancelled-popup-request')) {
    return isBn ? 'আগের লগইন চেষ্টা বাতিল করা হয়েছে। আবার চেষ্টা করুন।' : 'Previous sign-in request was cancelled. Please try again.';
  }
  if (raw.includes('operation-not-supported-in-this-environment')) {
    return isBn
      ? 'এই ব্রাউজার/ওয়েবভিউতে পপ-আপ লগইন সমর্থিত নয়। ব্রাউজার বা আপডেট করা WebView ব্যবহার করুন।'
      : 'Popup sign-in is not supported in this environment. Please use an updated WebView or Chrome.';
  }
  if (raw.includes('Missing or insufficient permissions') || raw.includes('permission-denied')) {
    return isBn
      ? 'ফায়ারবেস অনুমতি মেলেনি। যাচাইকৃত Google অ্যাকাউন্ট দিয়ে লগইন করুন।'
      : 'Firebase permission denied. Please sign in with a verified Google account.';
  }
  return isBn ? `ফায়ারবেস সমস্যা: ${raw.slice(0, 120)}` : `Firebase error: ${raw.slice(0, 120)}`;
}

// Mandatory startup connection probe
export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    // Permission denied on default-deny test doc still proves Firestore is reachable online
    return true;
  }
}

export function subscribeToAuth(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFromFirebase(): Promise<void> {
  await signOut(auth);
}

// ---- Blueprint-synchronized validation helpers ----
const ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function sanitizeFirestoreId(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned.length > 0 && ID_REGEX.test(cleaned) ? cleaned : `id_${Date.now()}`;
}

function clampStr(val: string | undefined | null, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.slice(0, maxLen);
}

function ensureNonEmptyStr(val: string | undefined | null, fallback: string, maxLen: number): string {
  const trimmed = clampStr(val, maxLen);
  return trimmed.trim().length > 0 ? trimmed : fallback.slice(0, maxLen);
}

export interface CloudCounts {
  projects: number;
  characters: number;
  seasons: number;
  episodes: number;
  pages: number;
  translations: number;
}

export interface CloudProfile {
  ownerId: string;
  displayName?: string;
  uiLanguage: string;
  defaultStoryLanguage: string;
  theme: 'dark' | 'light';
  autoSync: boolean;
  lastSyncedAt?: Timestamp | null;
}

export async function getCloudProfile(uid: string): Promise<CloudProfile | null> {
  const path = `users/${uid}/profile/info`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'profile', 'info'));
    return snap.exists() ? (snap.data() as CloudProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudProfile(
  uid: string,
  settings: StudioSettings,
  displayName?: string | null,
  autoSync?: boolean,
  updateLastSynced = false
): Promise<void> {
  const path = `users/${uid}/profile/info`;
  const ref = doc(db, 'users', uid, 'profile', 'info');
  try {
    const existing = await getDoc(ref);
    const payload: Record<string, unknown> = {
      ownerId: uid,
      displayName: clampStr(displayName || auth.currentUser?.displayName || '', 120),
      uiLanguage: ensureNonEmptyStr(settings.uiLanguage, 'English', 40),
      defaultStoryLanguage: ensureNonEmptyStr(settings.defaultStoryLanguage, 'Bengali', 40),
      theme: settings.theme === 'light' ? 'light' : 'dark',
      autoSync: typeof autoSync === 'boolean' ? autoSync : Boolean(settings.firebaseAutoSync),
      updatedAt: serverTimestamp(),
    };
    if (updateLastSynced) {
      payload.lastSyncedAt = serverTimestamp();
    }
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCloudCounts(uid: string): Promise<CloudCounts> {
  const names = ['projects', 'characters', 'seasons', 'episodes', 'pages', 'translations'] as const;
  const result: CloudCounts = {
    projects: 0,
    characters: 0,
    seasons: 0,
    episodes: 0,
    pages: 0,
    translations: 0,
  };
  for (const name of names) {
    const path = `users/${uid}/${name}`;
    try {
      const q = query(collection(db, 'users', uid, name), where('ownerId', '==', uid));
      const snap = await getCountFromServer(q);
      result[name] = snap.data().count;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }
  return result;
}

async function fetchExistingIds(uid: string, colName: string): Promise<Set<string>> {
  const path = `users/${uid}/${colName}`;
  try {
    const q = query(collection(db, 'users', uid, colName), where('ownerId', '==', uid), limit(500));
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function commitInChunks(
  ops: Array<(batch: ReturnType<typeof writeBatch>) => void>,
  chunkSize = 200
) {
  for (let i = 0; i < ops.length; i += chunkSize) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + chunkSize)) {
      op(batch);
    }
    await batch.commit();
  }
}

export async function pushWorkspaceToCloud(
  uid: string,
  data: FullWorkspaceData,
  onStatus?: (msg: string) => void
): Promise<{ uploadedCount: number }> {
  let uploadedCount = 0;

  // Tier 1: Projects (must commit BEFORE child collections for exists() rule check)
  const existingProjects = await fetchExistingIds(uid, 'projects');
  const projectIdMap = new Map<string, string>();
  const projectOps: Array<(b: ReturnType<typeof writeBatch>) => void> = [];

  for (const p of data.projects) {
    const fid = sanitizeFirestoreId(p.id);
    projectIdMap.set(p.id, fid);
    const ref = doc(db, 'users', uid, 'projects', fid);
    if (existingProjects.has(fid)) {
      projectOps.push((b) =>
        b.update(ref, {
          title: ensureNonEmptyStr(p.title, 'Untitled Story', 200),
          genre: clampStr(p.genre, 80),
          primaryLanguage: ensureNonEmptyStr(p.primaryLanguage, 'Bengali', 40),
          authorName: clampStr(p.authorName, 160),
          authorPhone: clampStr(p.authorPhone, 40),
          authorEmail: clampStr(p.authorEmail, 160),
          synopsis: clampStr(p.synopsis, 5000),
          worldSetting: clampStr(p.worldSetting, 10000),
          clientUpdatedAt: Number(p.updatedAt || Date.now()),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      projectOps.push((b) =>
        b.set(ref, {
          id: fid,
          ownerId: uid,
          title: ensureNonEmptyStr(p.title, 'Untitled Story', 200),
          genre: clampStr(p.genre, 80),
          primaryLanguage: ensureNonEmptyStr(p.primaryLanguage, 'Bengali', 40),
          authorName: clampStr(p.authorName, 160),
          authorPhone: clampStr(p.authorPhone, 40),
          authorEmail: clampStr(p.authorEmail, 160),
          synopsis: clampStr(p.synopsis, 5000),
          worldSetting: clampStr(p.worldSetting, 10000),
          clientCreatedAt: Number(p.createdAt || Date.now()),
          clientUpdatedAt: Number(p.updatedAt || Date.now()),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
    uploadedCount++;
  }

  onStatus?.(`Uploading ${data.projects.length} stories...`);
  try {
    await commitInChunks(projectOps);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/projects`);
  }

  // Tier 2: Characters & Seasons
  const [existingChars, existingSeasons] = await Promise.all([
    fetchExistingIds(uid, 'characters'),
    fetchExistingIds(uid, 'seasons'),
  ]);

  const charOps: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
  for (const c of data.characters) {
    const pid = projectIdMap.get(c.projectId);
    if (!pid) continue;
    const fid = sanitizeFirestoreId(c.id);
    const ref = doc(db, 'users', uid, 'characters', fid);
    const mutable = {
      name: ensureNonEmptyStr(c.name, 'Character', 160),
      altNames: clampStr(c.altNames, 300),
      role: clampStr(c.role, 120),
      age: clampStr(c.age, 40),
      gender: clampStr(c.gender, 40),
      appearance: clampStr(c.appearance, 3000),
      personality: clampStr(c.personality, 3000),
      powers: clampStr(c.powers, 3000),
      background: clampStr(c.background, 5000),
      relationships: clampStr(c.relationships, 3000),
      clientUpdatedAt: Number(c.updatedAt || Date.now()),
      updatedAt: serverTimestamp(),
    };
    if (existingChars.has(fid)) {
      charOps.push((b) => b.update(ref, mutable));
    } else {
      charOps.push((b) =>
        b.set(ref, {
          id: fid,
          ownerId: uid,
          projectId: pid,
          ...mutable,
          clientCreatedAt: Number(c.createdAt || Date.now()),
          createdAt: serverTimestamp(),
        })
      );
    }
    uploadedCount++;
  }

  const seasonIdMap = new Map<string, string>();
  const seasonOps: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
  for (const s of data.seasons) {
    const pid = projectIdMap.get(s.projectId);
    if (!pid) continue;
    const fid = sanitizeFirestoreId(s.id);
    seasonIdMap.set(s.id, fid);
    const ref = doc(db, 'users', uid, 'seasons', fid);
    const mutable = {
      title: ensureNonEmptyStr(s.title, 'Season', 200),
      order: Number(s.order || 1),
      synopsis: clampStr(s.synopsis, 5000),
      clientUpdatedAt: Number(s.updatedAt || Date.now()),
      updatedAt: serverTimestamp(),
    };
    if (existingSeasons.has(fid)) {
      seasonOps.push((b) => b.update(ref, mutable));
    } else {
      seasonOps.push((b) =>
        b.set(ref, {
          id: fid,
          ownerId: uid,
          projectId: pid,
          ...mutable,
          clientCreatedAt: Number(s.createdAt || Date.now()),
          createdAt: serverTimestamp(),
        })
      );
    }
    uploadedCount++;
  }

  onStatus?.(`Uploading ${data.characters.length} characters & ${data.seasons.length} seasons...`);
  try {
    await commitInChunks(charOps);
    await commitInChunks(seasonOps);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/characters`);
  }

  // Tier 3: Episodes
  const existingEps = await fetchExistingIds(uid, 'episodes');
  const episodeIdMap = new Map<string, string>();
  const epOps: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
  for (const e of data.episodes) {
    const pid = projectIdMap.get(e.projectId);
    const sid = seasonIdMap.get(e.seasonId);
    if (!pid || !sid) continue;
    const fid = sanitizeFirestoreId(e.id);
    episodeIdMap.set(e.id, fid);
    const ref = doc(db, 'users', uid, 'episodes', fid);
    const mutable = {
      seasonId: sid,
      title: ensureNonEmptyStr(e.title, 'Episode', 200),
      order: Number(e.order || 1),
      summary: clampStr(e.summary, 5000),
      clientUpdatedAt: Number(e.updatedAt || Date.now()),
      updatedAt: serverTimestamp(),
    };
    if (existingEps.has(fid)) {
      epOps.push((b) => b.update(ref, mutable));
    } else {
      epOps.push((b) =>
        b.set(ref, {
          id: fid,
          ownerId: uid,
          projectId: pid,
          ...mutable,
          clientCreatedAt: Number(e.createdAt || Date.now()),
          createdAt: serverTimestamp(),
        })
      );
    }
    uploadedCount++;
  }

  onStatus?.(`Uploading ${data.episodes.length} episodes...`);
  try {
    await commitInChunks(epOps);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/episodes`);
  }

  // Tier 4: Pages (strictly omitting base64 images & version arrays)
  const existingPages = await fetchExistingIds(uid, 'pages');
  const pageIdMap = new Map<string, string>();
  const pageOps: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
  for (const pg of data.pages) {
    const pid = projectIdMap.get(pg.projectId);
    const sid = seasonIdMap.get(pg.seasonId);
    const eid = episodeIdMap.get(pg.episodeId);
    if (!pid || !sid || !eid) continue;
    const fid = sanitizeFirestoreId(pg.id);
    pageIdMap.set(pg.id, fid);
    const ref = doc(db, 'users', uid, 'pages', fid);
    const mutable = {
      seasonId: sid,
      episodeId: eid,
      pageNumber: Number(pg.pageNumber || 1),
      title: clampStr(pg.title, 200),
      content: clampStr(pg.content, 150000),
      clientUpdatedAt: Number(pg.updatedAt || Date.now()),
      updatedAt: serverTimestamp(),
    };
    if (existingPages.has(fid)) {
      pageOps.push((b) => b.update(ref, mutable));
    } else {
      pageOps.push((b) =>
        b.set(ref, {
          id: fid,
          ownerId: uid,
          projectId: pid,
          ...mutable,
          clientCreatedAt: Number(pg.createdAt || Date.now()),
          createdAt: serverTimestamp(),
        })
      );
    }
    uploadedCount++;
  }

  onStatus?.(`Uploading ${data.pages.length} pages...`);
  try {
    await commitInChunks(pageOps, 50);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/pages`);
  }

  // Tier 5: Translations
  const existingTrans = await fetchExistingIds(uid, 'translations');
  const transOps: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
  for (const tr of data.translations) {
    const pid = projectIdMap.get(tr.projectId);
    const sid = seasonIdMap.get(tr.seasonId);
    const eid = episodeIdMap.get(tr.episodeId);
    const pgid = pageIdMap.get(tr.pageId);
    if (!pid || !sid || !eid || !pgid) continue;
    const fid = sanitizeFirestoreId(tr.id);
    const ref = doc(db, 'users', uid, 'translations', fid);
    if (existingTrans.has(fid)) {
      transOps.push((b) =>
        b.update(ref, {
          translatedContent: clampStr(tr.translatedContent, 150000),
          sourceUpdatedAt: Number(tr.sourceUpdatedAt || Date.now()),
          clientUpdatedAt: Number(tr.updatedAt || Date.now()),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      transOps.push((b) =>
        b.set(ref, {
          id: fid,
          ownerId: uid,
          projectId: pid,
          seasonId: sid,
          episodeId: eid,
          pageId: pgid,
          language: ensureNonEmptyStr(tr.language, 'Bengali', 40),
          translatedContent: clampStr(tr.translatedContent, 150000),
          sourceUpdatedAt: Number(tr.sourceUpdatedAt || Date.now()),
          clientUpdatedAt: Number(tr.updatedAt || Date.now()),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
    uploadedCount++;
  }

  onStatus?.(`Uploading ${data.translations.length} translations...`);
  try {
    await commitInChunks(transOps, 50);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/translations`);
  }

  await saveCloudProfile(uid, data.settings, undefined, undefined, true);
  return { uploadedCount };
}

export async function pullWorkspaceFromCloud(
  uid: string,
  localData: FullWorkspaceData
): Promise<Partial<FullWorkspaceData>> {
  const fetchList = async <T>(name: string, maxDocs = 500): Promise<T[]> => {
    const path = `users/${uid}/${name}`;
    try {
      const q = query(collection(db, 'users', uid, name), where('ownerId', '==', uid), limit(maxDocs));
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as T);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  };

  const [rawProjects, rawChars, rawSeasons, rawEpisodes, rawPages, rawTrans] = await Promise.all([
    fetchList<Record<string, unknown>>('projects', 200),
    fetchList<Record<string, unknown>>('characters', 500),
    fetchList<Record<string, unknown>>('seasons', 500),
    fetchList<Record<string, unknown>>('episodes', 500),
    fetchList<Record<string, unknown>>('pages', 1000),
    fetchList<Record<string, unknown>>('translations', 1000),
  ]);

  // Preserve local cover images, portraits, panel images & history versions when merging
  const localProjMap = new Map(localData.projects.map((p) => [p.id, p]));
  const localCharMap = new Map(localData.characters.map((c) => [c.id, c]));
  const localPageMap = new Map(localData.pages.map((p) => [p.id, p]));

  const projects: Project[] = rawProjects.map((r) => {
    const id = String(r.id);
    const local = localProjMap.get(id);
    const aName = typeof r.authorName === 'string' && r.authorName.trim() ? r.authorName : undefined;
    const aPhone = typeof r.authorPhone === 'string' && r.authorPhone.trim() ? r.authorPhone : undefined;
    const aEmail = typeof r.authorEmail === 'string' && r.authorEmail.trim() ? r.authorEmail : undefined;
    return {
      id,
      title: String(r.title || ''),
      genre: String(r.genre || ''),
      primaryLanguage: String(r.primaryLanguage || 'Bengali'),
      authorName: aName ?? local?.authorName,
      authorPhone: aPhone ?? local?.authorPhone,
      authorEmail: aEmail ?? local?.authorEmail,
      synopsis: String(r.synopsis || ''),
      worldSetting: String(r.worldSetting || ''),
      coverImage: local?.coverImage,
      createdAt: Number(r.clientCreatedAt || Date.now()),
      updatedAt: Number(r.clientUpdatedAt || Date.now()),
    };
  });

  const characters: Character[] = rawChars.map((r) => {
    const id = String(r.id);
    const local = localCharMap.get(id);
    return {
      id,
      projectId: String(r.projectId),
      name: String(r.name || ''),
      altNames: String(r.altNames || ''),
      role: String(r.role || ''),
      age: String(r.age || ''),
      gender: String(r.gender || ''),
      appearance: String(r.appearance || ''),
      personality: String(r.personality || ''),
      powers: String(r.powers || ''),
      background: String(r.background || ''),
      relationships: String(r.relationships || ''),
      image: local?.image,
      createdAt: Number(r.clientCreatedAt || Date.now()),
      updatedAt: Number(r.clientUpdatedAt || Date.now()),
    };
  });

  const seasons: Season[] = rawSeasons.map((r) => ({
    id: String(r.id),
    projectId: String(r.projectId),
    title: String(r.title || ''),
    order: Number(r.order || 1),
    synopsis: String(r.synopsis || ''),
    createdAt: Number(r.clientCreatedAt || Date.now()),
    updatedAt: Number(r.clientUpdatedAt || Date.now()),
  }));

  const episodes: Episode[] = rawEpisodes.map((r) => ({
    id: String(r.id),
    projectId: String(r.projectId),
    seasonId: String(r.seasonId),
    title: String(r.title || ''),
    order: Number(r.order || 1),
    summary: String(r.summary || ''),
    createdAt: Number(r.clientCreatedAt || Date.now()),
    updatedAt: Number(r.clientUpdatedAt || Date.now()),
  }));

  const pages: StoryPage[] = rawPages.map((r) => {
    const id = String(r.id);
    const local = localPageMap.get(id);
    return {
      id,
      projectId: String(r.projectId),
      seasonId: String(r.seasonId),
      episodeId: String(r.episodeId),
      pageNumber: Number(r.pageNumber || 1),
      title: String(r.title || ''),
      content: String(r.content || ''),
      images: local?.images || [],
      versions: local?.versions || [],
      createdAt: Number(r.clientCreatedAt || Date.now()),
      updatedAt: Number(r.clientUpdatedAt || Date.now()),
    };
  });

  const translations: PageTranslation[] = rawTrans.map((r) => {
    const pageId = String(r.pageId);
    const language = String(r.language || 'Bengali');
    return {
      id: `${pageId}__${language}`,
      pageId,
      projectId: String(r.projectId),
      seasonId: String(r.seasonId),
      episodeId: String(r.episodeId),
      language,
      translatedContent: String(r.translatedContent || ''),
      sourceUpdatedAt: Number(r.sourceUpdatedAt || Date.now()),
      updatedAt: Number(r.clientUpdatedAt || Date.now()),
    };
  });

  return { projects, characters, seasons, episodes, pages, translations };
}

export async function deleteCloudProject(uid: string, projectId: string): Promise<void> {
  const fid = sanitizeFirestoreId(projectId);
  const path = `users/${uid}/projects/${fid}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', fid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
