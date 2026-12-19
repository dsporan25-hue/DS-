import React from 'react';
import { CheckCircle2, Download, MoreVertical, Share, Smartphone, X } from 'lucide-react';
import { STUDIO_IMAGES } from '../lib/db';

interface AndroidInstallModalProps {
  uiLanguage: string;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstall: () => Promise<boolean>;
  onClose: () => void;
}

export const AndroidInstallModal: React.FC<AndroidInstallModalProps> = ({
  uiLanguage,
  isInstallable,
  isInstalled,
  isIOS,
  onInstall,
  onClose,
}) => {
  const isBn = uiLanguage === 'Bengali';
  const tr = (en: string, bn: string) => (isBn ? bn : en);

  const handleDirectInstall = async () => {
    const ok = await onInstall();
    if (ok) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-neutral-200 bg-white p-6 pb-8 sm:pb-6 shadow-2xl dark:border-[#252734] dark:bg-[#13141B]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-neutral-300 sm:hidden dark:bg-neutral-700" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src={STUDIO_IMAGES.logo}
              alt="PORAN STORY AI"
              className="h-12 w-12 rounded-2xl border border-neutral-200 dark:border-[#252734] object-cover shrink-0"
            />
            <div>
              <h2 className="font-display font-story text-2xl font-bold text-neutral-900 dark:text-white leading-tight">
                {tr('Install Android App', 'মোবাইলে অ্যাপ ইনস্টল করুন')}
              </h2>
              <p className="font-story text-xs text-neutral-500 dark:text-neutral-400">
                PORAN STORY AI · {tr('Works offline like a real app', 'ইন্টারনেট ছাড়াও আসল অ্যাপের মতো চলে')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label={tr('Close', 'বন্ধ করুন')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 dark:hover:bg-[#1A1C26] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {isInstalled ? (
          <div className="mt-5 flex items-center gap-3 rounded-2xl border border-green-500/30 bg-green-500/10 p-4 text-sm font-semibold text-green-700 dark:text-green-400">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span className="font-story">
              {tr(
                'App is already installed on your phone!',
                'এই অ্যাপটি ইতিমধ্যেই আপনার মোবাইলে ইনস্টল করা আছে!'
              )}
            </span>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {isInstallable && (
              <button
                onClick={handleDirectInstall}
                className="font-story flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#FF2D46] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-[#FF2D46]/25 hover:bg-[#E0243C] active:scale-[0.98] transition-all cursor-pointer"
              >
                <Download className="h-5 w-5" />
                {tr('Install Now (1 Tap)', 'এখনই ইনস্টল করুন (১ ক্লিকে)')}
              </button>
            )}

            <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 dark:border-[#252734] dark:bg-[#0D0E13]">
              <div className="mb-3 flex items-center gap-2 text-xs font-bold text-neutral-900 dark:text-white">
                {isIOS ? (
                  <Share className="h-4 w-4 text-[#FF2D46]" />
                ) : (
                  <Smartphone className="h-4 w-4 text-[#FF2D46]" />
                )}
                <span className="font-story">
                  {isIOS
                    ? tr('Easy Guide for iPhone / iPad', 'আইফোনে ইনস্টলের সহজ নিয়ম')
                    : tr('Easy Guide for Android (Chrome)', 'অ্যান্ড্রয়েড ফোনে ইনস্টলের সহজ নিয়ম')}
                </span>
              </div>

              {isIOS ? (
                <ol className="font-story space-y-2.5 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                  <li className="flex gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF2D46] text-[10px] font-bold text-white">1</span>
                    <span>
                      {tr(
                        'Tap the Share button at the bottom of Safari.',
                        'Safari ব্রাউজারের নিচে Share বোতামে চাপ দিন।'
                      )}
                    </span>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF2D46] text-[10px] font-bold text-white">2</span>
                    <span>
                      {tr(
                        'Choose “Add to Home Screen”.',
                        'তালিকা থেকে “Add to Home Screen” নির্বাচন করুন।'
                      )}
                    </span>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF2D46] text-[10px] font-bold text-white">3</span>
                    <span>
                      {tr(
                        'Tap “Add” — the icon will appear on your home screen.',
                        '“Add” চাপ দিন — হোম স্ক্রিনে অ্যাপের লোগো চলে আসবে।'
                      )}
                    </span>
                  </li>
                </ol>
              ) : (
                <ol className="font-story space-y-2.5 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                  <li className="flex gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF2D46] text-[10px] font-bold text-white">1</span>
                    <span className="flex flex-wrap items-center gap-1">
                      {tr('Open this app in Chrome and tap the', 'Chrome ব্রাউজারে ওপরে ডান কোণে')}
                      <MoreVertical className="inline h-3.5 w-3.5 text-[#FF2D46]" />
                      {tr('menu at top-right.', 'তিনটি ডট মেনুতে চাপ দিন।')}
                    </span>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF2D46] text-[10px] font-bold text-white">2</span>
                    <span>
                      {tr(
                        'Tap “Install app” or “Add to Home screen”.',
                        '“Install app” অথবা “Add to Home screen” অপশনে চাপ দিন।'
                      )}
                    </span>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF2D46] text-[10px] font-bold text-white">3</span>
                    <span>
                      {tr(
                        'Tap “Install” — PORAN AI will install like a normal Android app!',
                        '“Install” বোতামে চাপ দিলেই ফোনে আসল অ্যাপের মতো ইনস্টল হয়ে যাবে।'
                      )}
                    </span>
                  </li>
                </ol>
              )}
            </div>
          </div>
        )}

        <button
          onClick={onClose}
          className="font-story mt-5 min-h-[44px] w-full rounded-2xl border border-neutral-300 py-2.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 dark:border-[#252734] dark:text-neutral-200 dark:hover:bg-[#1A1C26] cursor-pointer"
        >
          {tr('Got it', 'বুঝেছি')}
        </button>
      </div>
    </div>
  );
};
