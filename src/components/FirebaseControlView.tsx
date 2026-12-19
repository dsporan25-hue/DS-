import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { formatDateTime, StudioSettings } from '../types';
import { FullWorkspaceData } from '../lib/db';
import {
  CloudCounts,
  FIREBASE_PROJECT_ID,
  fetchCloudCounts,
  formatFriendlyFirebaseError,
  getCloudProfile,
  pullWorkspaceFromCloud,
  pushWorkspaceToCloud,
  saveCloudProfile,
  signInWithGoogle,
  signOutFromFirebase,
} from '../lib/firebase';

interface FirebaseControlViewProps {
  user: User | null;
  authReady: boolean;
  cloudReachable: boolean | null;
  isOffline: boolean;
  allData: FullWorkspaceData;
  settings: StudioSettings;
  uiLanguage: string;
  onUpdateSettings: (next: StudioSettings) => Promise<void>;
  onRestoreFromCloud: (cloudData: Partial<FullWorkspaceData>) => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'error' | 'success') => void;
}

export const FirebaseControlView: React.FC<FirebaseControlViewProps> = ({
  user,
  authReady,
  cloudReachable,
  isOffline,
  allData,
  settings,
  uiLanguage,
  onUpdateSettings,
  onRestoreFromCloud,
  onNotify,
}) => {
  const isBn = uiLanguage === 'Bengali';
  const tr = (en: string, bn: string) => (isBn ? bn : en);

  const [cloudCounts, setCloudCounts] = useState<CloudCounts | null>(null);
  const [busy, setBusy] = useState<'login' | 'logout' | 'push' | 'pull' | 'refresh' | null>(null);
  const [progressMsg, setProgressMsg] = useState('');
  const [lastProfileSync, setLastProfileSync] = useState<number | null>(
    settings.lastCloudSyncAt || null
  );

  const refreshCloudStatus = async (targetUid: string) => {
    setBusy('refresh');
    setProgressMsg(tr('Checking cloud records...', 'ক্লাউড ডেটা পরীক্ষা হচ্ছে...'));
    try {
      const [counts, profile] = await Promise.all([
        fetchCloudCounts(targetUid),
        getCloudProfile(targetUid),
      ]);
      setCloudCounts(counts);
      if (profile?.lastSyncedAt && typeof profile.lastSyncedAt.toMillis === 'function') {
        setLastProfileSync(profile.lastSyncedAt.toMillis());
      }
    } catch (err) {
      onNotify(formatFriendlyFirebaseError(err, isBn), 'error');
    } finally {
      setBusy(null);
      setProgressMsg('');
    }
  };

  useEffect(() => {
    if (authReady && user && !isOffline) {
      refreshCloudStatus(user.uid);
    } else if (!user) {
      setCloudCounts(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid, isOffline]);

  const handleLogin = async () => {
    if (isOffline) {
      onNotify(
        tr('Connect to the internet first to sign in.', 'লগইন করতে আগে ইন্টারনেট চালু করুন।'),
        'error'
      );
      return;
    }
    setBusy('login');
    try {
      const signedInUser = await signInWithGoogle();
      await saveCloudProfile(signedInUser.uid, settings, signedInUser.displayName);
      onNotify(
        tr('Connected to Firebase successfully.', 'ফায়ারবেসে সফলভাবে লগইন হয়েছে।'),
        'success'
      );
    } catch (err) {
      onNotify(formatFriendlyFirebaseError(err, isBn), 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleLogout = async () => {
    setBusy('logout');
    try {
      await signOutFromFirebase();
      setCloudCounts(null);
      onNotify(
        tr(
          'Signed out. Your local stories remain safe on this device.',
          'লগআউট হয়েছে। আপনার সব গল্প ফোনে নিরাপদ আছে।'
        ),
        'info'
      );
    } catch (err) {
      onNotify(formatFriendlyFirebaseError(err, isBn), 'error');
    } finally {
      setBusy(null);
    }
  };

  const handlePush = async () => {
    if (!user || isOffline) return;
    setBusy('push');
    try {
      const res = await pushWorkspaceToCloud(user.uid, allData, (m) => setProgressMsg(m));
      const now = Date.now();
      setLastProfileSync(now);
      await onUpdateSettings({ ...settings, lastCloudSyncAt: now });
      await refreshCloudStatus(user.uid);
      onNotify(
        tr(
          `Uploaded ${res.uploadedCount} items to Firebase.`,
          `ফায়ারবেসে ${res.uploadedCount}টি তথ্য সফলভাবে আপলোড হয়েছে।`
        ),
        'success'
      );
    } catch (err) {
      onNotify(formatFriendlyFirebaseError(err, isBn), 'error');
    } finally {
      setBusy(null);
      setProgressMsg('');
    }
  };

  const handlePull = async () => {
    if (!user || isOffline) return;
    setBusy('pull');
    setProgressMsg(tr('Downloading stories from cloud...', 'ক্লাউড থেকে গল্প নামানো হচ্ছে...'));
    try {
      const cloudData = await pullWorkspaceFromCloud(user.uid, allData);
      await onRestoreFromCloud(cloudData);
      const count =
        (cloudData.projects?.length || 0) +
        (cloudData.pages?.length || 0) +
        (cloudData.translations?.length || 0);
      const now = Date.now();
      setLastProfileSync(now);
      await onUpdateSettings({ ...settings, lastCloudSyncAt: now });
      onNotify(
        tr(
          `Synced ${count} records from Firebase to this device.`,
          `ক্লাউড থেকে ${count}টি তথ্য এই ডিভাইসে আনা হয়েছে।`
        ),
        'success'
      );
    } catch (err) {
      onNotify(formatFriendlyFirebaseError(err, isBn), 'error');
    } finally {
      setBusy(null);
      setProgressMsg('');
    }
  };

  const handleToggleAutoSync = async (checked: boolean) => {
    const next = { ...settings, firebaseAutoSync: checked };
    await onUpdateSettings(next);
    if (user && !isOffline) {
      try {
        await saveCloudProfile(user.uid, next, user.displayName, checked);
      } catch {
        // non-blocking preference sync
      }
    }
    onNotify(
      checked
        ? tr('Auto-sync enabled when signed in.', 'অটো-সিঙ্ক চালু করা হয়েছে।')
        : tr('Auto-sync turned off (manual sync only).', 'অটো-সিঙ্ক বন্ধ করা হয়েছে।'),
      'info'
    );
  };

  const statsRows: Array<{ label: string; local: number; cloud: number | null }> = [
    { label: tr('Stories / Projects', 'গল্প / প্রজেক্ট'), local: allData.projects.length, cloud: cloudCounts?.projects ?? null },
    { label: tr('Characters', 'চরিত্রসমূহ'), local: allData.characters.length, cloud: cloudCounts?.characters ?? null },
    { label: tr('Seasons', 'সিজন'), local: allData.seasons.length, cloud: cloudCounts?.seasons ?? null },
    { label: tr('Episodes', 'পর্ব'), local: allData.episodes.length, cloud: cloudCounts?.episodes ?? null },
    { label: tr('Pages', 'পৃষ্ঠা'), local: allData.pages.length, cloud: cloudCounts?.pages ?? null },
    { label: tr('Translations', 'অনুবাদ'), local: allData.translations.length, cloud: cloudCounts?.translations ?? null },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-story text-3xl sm:text-4xl font-bold text-neutral-900 dark:text-white">
            {tr('Firebase Cloud Control', 'ফায়ারবেস কন্ট্রোল')}
          </h1>
          <p className="font-story mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            {tr(
              'Connect your Google account to back up and sync stories across phones and PC.',
              'ফোন ও কম্পিউটারে সব গল্প নিরাপদে সিঙ্ক ও ব্যাকআপ রাখতে গুগল অ্যাকাউন্ট যুক্ত করুন।'
            )}
          </p>
        </div>

        <div
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
            isOffline
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
              : cloudReachable === false
              ? 'border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400'
              : user
              ? 'border-green-500/40 bg-green-500/10 text-green-600 dark:text-green-400'
              : 'border-neutral-300 bg-neutral-100 text-neutral-600 dark:border-[#252734] dark:bg-[#13141B] dark:text-neutral-300'
          }`}
        >
          {isOffline ? (
            <>
              <WifiOff className="h-3.5 w-3.5" />
              {tr('Offline', 'অফলাইন')}
            </>
          ) : user ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" />
              {tr('Connected', 'সংযুক্ত')}
            </>
          ) : (
            <>
              <CloudOff className="h-3.5 w-3.5" />
              {tr('Not signed in', 'লগইন করা নেই')}
            </>
          )}
        </div>
      </div>

      {/* Account Card */}
      <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6 dark:border-[#252734] dark:bg-[#13141B]">
        {!authReady ? (
          <div className="flex items-center gap-3 py-4 text-sm text-neutral-500">
            <Loader2 className="h-5 w-5 animate-spin text-[#FF2D46]" />
            <span className="font-story">
              {tr('Checking Firebase account...', 'ফায়ারবেস অ্যাকাউন্ট যাচাই হচ্ছে...')}
            </span>
          </div>
        ) : user ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Account'}
                  className="h-12 w-12 rounded-2xl border border-neutral-200 dark:border-[#252734] object-cover shrink-0"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FF2D46]/15 text-[#FF2D46] font-bold text-lg shrink-0">
                  {(user.displayName || user.email || 'U')[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-neutral-900 dark:text-white">
                  {user.displayName || tr('Story Creator', 'লেখক অ্যাকাউন্ট')}
                </div>
                <div className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                  {user.email}
                </div>
                <div className="font-story mt-1 text-[11px] text-neutral-400">
                  {lastProfileSync
                    ? `${tr('Last synced:', 'শেষ সিঙ্ক:')} ${formatDateTime(lastProfileSync)}`
                    : tr('Not synced yet', 'এখনো সিঙ্ক করা হয়নি')}
                </div>
              </div>
            </div>

            <button
              onClick={handleLogout}
              disabled={busy !== null}
              className="font-story inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-neutral-300 px-4 py-2 text-xs font-semibold text-neutral-800 hover:border-[#FF2D46] hover:text-[#FF2D46] active:scale-[0.98] transition-all dark:border-[#252734] dark:text-neutral-200 cursor-pointer shrink-0 disabled:opacity-50"
            >
              {busy === 'logout' ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
              {tr('Sign Out', 'লগআউট')}
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FF2D46]/12 text-[#FF2D46] shrink-0">
                <Cloud className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-story text-base font-bold text-neutral-900 dark:text-white">
                  {tr('Sign in with Google to Enable Cloud Control', 'ক্লাউড সিঙ্ক চালু করতে গুগল লগইন করুন')}
                </h2>
                <p className="font-story mt-1 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                  {tr(
                    'Each user gets a private, isolated Firestore space. Nobody else can read your stories.',
                    'আপনার প্রতিটি গল্প শুধু আপনার ব্যক্তিগত ফায়ারবেস অ্যাকাউন্টেই নিরাপদে সংরক্ষিত থাকে।'
                  )}
                </p>
              </div>
            </div>

            <button
              onClick={handleLogin}
              disabled={busy !== null || isOffline}
              className="font-story inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#FF2D46] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E0243C] active:scale-[0.98] transition-all cursor-pointer shrink-0 disabled:opacity-50"
            >
              {busy === 'login' ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
              {tr('Sign in with Google', 'গুগল দিয়ে লগইন')}
            </button>
          </div>
        )}
      </section>

      {/* Sync Actions & Auto-Sync Control */}
      <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6 space-y-5 dark:border-[#252734] dark:bg-[#13141B]">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-story text-base font-bold text-neutral-900 dark:text-white">
              {tr('Cloud Sync Controls', 'সিঙ্ক কন্ট্রোল')}
            </h2>
            <p className="font-story mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              {tr(
                'Upload your phone/PC writing to Firestore or pull your cloud backup onto this device.',
                'এই ডিভাইসের লেখা ক্লাউডে আপলোড করুন অথবা অন্য ফোন থেকে লেখা ফিরিয়ে আনুন।'
              )}
            </p>
          </div>

          <button
            onClick={() => user && refreshCloudStatus(user.uid)}
            disabled={!user || isOffline || busy !== null}
            title={tr('Refresh status', 'রিফ্রেশ করুন')}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-neutral-200 text-neutral-600 hover:border-[#FF2D46] hover:text-[#FF2D46] dark:border-[#252734] dark:text-neutral-300 cursor-pointer disabled:opacity-40"
          >
            <RefreshCw className={`h-4 w-4 ${busy === 'refresh' ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <button
            onClick={handlePush}
            disabled={!user || isOffline || busy !== null}
            className="font-story flex min-h-[56px] items-center justify-center gap-2.5 rounded-2xl bg-[#FF2D46] px-5 py-3 text-sm font-semibold text-white hover:bg-[#E0243C] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-45"
          >
            {busy === 'push' ? <Loader2 className="h-5 w-5 animate-spin" /> : <CloudUpload className="h-5 w-5" />}
            <span>{tr('Upload to Cloud (Backup)', 'ক্লাউডে আপলোড (ব্যাকআপ)')}</span>
          </button>

          <button
            onClick={handlePull}
            disabled={!user || isOffline || busy !== null}
            className="font-story flex min-h-[56px] items-center justify-center gap-2.5 rounded-2xl border border-neutral-300 bg-neutral-50 px-5 py-3 text-sm font-semibold text-neutral-900 hover:border-[#FF2D46] hover:text-[#FF2D46] active:scale-[0.98] transition-all dark:border-[#252734] dark:bg-[#0D0E13] dark:text-white cursor-pointer disabled:opacity-45"
          >
            {busy === 'pull' ? <Loader2 className="h-5 w-5 animate-spin" /> : <CloudDownload className="h-5 w-5" />}
            <span>{tr('Download from Cloud', 'ক্লাউড থেকে ডাউনলোড')}</span>
          </button>
        </div>

        {progressMsg && (
          <div className="flex items-center gap-2 rounded-2xl border border-[#FF2D46]/30 bg-[#FF2D46]/10 px-4 py-2.5 text-xs font-medium text-[#FF2D46] dark:text-[#FF8A98]">
            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
            <span className="font-story">{progressMsg}</span>
          </div>
        )}

        {/* Android-style Switch for Auto-Sync */}
        <div className="flex items-center justify-between gap-4 border-t border-neutral-200 pt-4 dark:border-[#252734]">
          <div>
            <div className="font-story text-sm font-semibold text-neutral-900 dark:text-white">
              {tr('Auto-Sync on Story Save', 'সেভ করলেই অটো-সিঙ্ক')}
            </div>
            <div className="font-story text-xs text-neutral-500 dark:text-neutral-400">
              {tr(
                'Automatically push story updates to Firebase when signed in and online.',
                'লগইন করা ও ইন্টারনেট থাকলে গল্পের পরিবর্তন নিজে থেকে ক্লাউডে সংরক্ষণ হবে।'
              )}
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={Boolean(settings.firebaseAutoSync)}
            onClick={() => handleToggleAutoSync(!settings.firebaseAutoSync)}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              settings.firebaseAutoSync ? 'bg-[#FF2D46]' : 'bg-neutral-300 dark:bg-[#252734]'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                settings.firebaseAutoSync ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Local vs Cloud Table */}
      <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6 dark:border-[#252734] dark:bg-[#13141B]">
        <h2 className="font-story mb-3 text-base font-bold text-neutral-900 dark:text-white">
          {tr('Local Device vs Firebase Cloud', 'ফোনের লোকাল ডেটা বনাম ফায়ারবেস ক্লাউড')}
        </h2>
        <div className="divide-y divide-neutral-200 dark:divide-[#252734]">
          <div className="grid grid-cols-3 pb-2 text-[11px] font-semibold text-neutral-500">
            <span className="font-story">{tr('Category', 'তথ্যের ধরন')}</span>
            <span className="text-right font-story">{tr('This Device', 'এই ডিভাইস')}</span>
            <span className="text-right font-story">{tr('Firebase Cloud', 'ক্লাউড')}</span>
          </div>
          {statsRows.map((row) => (
            <div key={row.label} className="grid grid-cols-3 py-2.5 text-sm">
              <span className="font-story font-medium text-neutral-800 dark:text-neutral-200">
                {row.label}
              </span>
              <span className="text-right font-mono font-semibold tabular-nums text-neutral-900 dark:text-white">
                {row.local}
              </span>
              <span className="text-right font-mono font-semibold tabular-nums text-[#FF2D46]">
                {row.cloud === null ? '—' : row.cloud}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Security & Details */}
      <section className="rounded-3xl border border-neutral-200 bg-neutral-50 p-5 text-xs text-neutral-600 dark:border-[#252734] dark:bg-[#0D0E13] dark:text-neutral-400 space-y-2">
        <div className="flex items-center gap-2 font-semibold text-neutral-900 dark:text-white">
          <ShieldCheck className="h-4 w-4 text-green-600 dark:text-green-400" />
          <span className="font-story">
            {tr('Private Security & Media Handling', 'নিরাপত্তা ও মিডিয়া সংরক্ষণ')}
          </span>
        </div>
        <p className="font-story leading-relaxed">
          {tr(
            'Your stories, characters, seasons, episodes, pages, and translations are protected by owner-only Firestore security rules. Cover images, panel art, and audio clips remain stored safely on your device (IndexedDB) so cloud sync stays fast and free-tier friendly.',
            'আপনার গল্প, চরিত্র, সিজন, পর্ব, পৃষ্ঠা ও অনুবাদ শুধু আপনার অ্যাকাউন্টের জন্যই সুরক্ষিত। কভার ছবি, প্যানেল ইমেজ ও অডিও ক্লিপ দ্রুত পারফরম্যান্সের জন্য আপনার ফোনেই (অফলাইন স্টোরেজ) নিরাপদ থাকে।'
          )}
        </p>
        <div className="pt-1 font-mono text-[11px] text-neutral-500">
          Firebase Project: <span className="text-neutral-800 dark:text-neutral-200">{FIREBASE_PROJECT_ID}</span>
        </div>
      </section>
    </div>
  );
};
