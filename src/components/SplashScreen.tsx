import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { STUDIO_IMAGES } from '../lib/db';
import { QuickBnEnToggle } from './LanguageSwitcher';
import { StudioImage } from './StudioImage';

interface SplashScreenProps {
  uiLanguage: string;
  onChangeLanguage: (lang: 'Bengali' | 'English') => void;
  onEnter: (skipFuture: boolean) => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  uiLanguage,
  onChangeLanguage,
  onEnter,
}) => {
  const [skipNext, setSkipNext] = useState(false);
  const [ready, setReady] = useState(false);
  const isBn = uiLanguage === 'Bengali';

  useEffect(() => {
    const t = setTimeout(() => setReady(true), 120);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-[#0A0A0B] text-white overflow-hidden">
      <div className="absolute inset-0">
        <StudioImage
          src={STUDIO_IMAGES.splashArt}
          alt="PORAN STORY AI dark manga studio background"
          className="h-full w-full object-cover opacity-65"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0B] via-[#0A0A0B]/70 to-[#0A0A0B]/40" />
      </div>

      <div className="relative z-10 flex items-center justify-between gap-3 px-6 py-5 md:px-12">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={STUDIO_IMAGES.logo}
            alt="PORAN STORY AI logo"
            className="h-9 w-9 rounded-xl border border-white/15 object-cover shrink-0"
          />
          <span className="font-display text-lg font-bold tracking-[0.14em] text-white/95 whitespace-nowrap">
            {isBn ? 'পরাণ স্টুডিও' : 'PORAN STUDIO'}
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <QuickBnEnToggle
            value={uiLanguage}
            onChange={onChangeLanguage}
            size="sm"
            tone="darkOverlay"
          />
          <button
            onClick={() => onEnter(skipNext)}
            className="text-xs font-medium text-neutral-300 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            {isBn ? 'বাদ দিন' : 'Skip intro'}
          </button>
        </div>
      </div>

      <div
        className={`relative z-10 mx-auto flex w-full max-w-4xl flex-col items-start px-6 pb-14 md:px-12 transition-all duration-500 ${
          ready ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
        }`}
      >
        <div className="mb-5 flex items-center gap-3">
          <img
            src={STUDIO_IMAGES.logo}
            alt="PORAN STORY AI open notebook emblem"
            className="h-20 w-20 sm:h-24 sm:w-24 rounded-2xl border border-white/15 shadow-2xl object-cover"
          />
          <div>
            <p className="font-story text-xs font-semibold tracking-[0.12em] text-[#FF6B7D]">
              {isBn
                ? 'মাঙ্গা, অ্যানিমে উপন্যাস ও বহুভাষিক স্টুডিও'
                : 'Manga, Anime Novel & Multilingual Studio'}
            </p>
            <p className="mt-1 text-xs text-neutral-400 font-story">
              {isBn ? 'বাংলা ও ইংরেজিতে লিখুন এবং পড়ুন' : 'Write & read in Bengali and English'}
            </p>
          </div>
        </div>
        <h1 className="font-display text-5xl sm:text-7xl md:text-8xl font-bold leading-[0.95] tracking-tight text-white">
          PORAN STORY AI
        </h1>
        <p className="font-story mt-5 max-w-xl text-base md:text-lg leading-relaxed text-neutral-300">
          {isBn
            ? 'বাংলা বা ইংরেজিসহ ১৩টিরও বেশি ভাষায় নিজের মৌলিক গল্প লিখুন। প্রতিটি শব্দ, চরিত্র ও পৃষ্ঠা আপনার নিয়ন্ত্রণে — সাথে এআই সহায়তা, ভয়েস ন্যারেশন, অফলাইন সংরক্ষণ ও রিয়েল এক্সপোর্ট।'
            : 'Write original stories in Bengali or 13+ languages. You control every word, every character, and every page — with on-demand AI assistance, offline storage, voice narration, and real exports.'}
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-5">
          <button
            onClick={() => onEnter(skipNext)}
            className="font-story inline-flex min-h-[48px] items-center gap-2.5 rounded-xl bg-[#FF2D46] px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#E0243C] cursor-pointer"
          >
            {isBn ? 'স্টুডিওতে প্রবেশ করুন' : 'Enter Writing Studio'}
            <ArrowRight className="h-4 w-4" />
          </button>

          <label className="font-story inline-flex cursor-pointer items-center gap-2.5 text-sm text-neutral-300 hover:text-white">
            <input
              type="checkbox"
              checked={skipNext}
              onChange={(e) => setSkipNext(e.target.checked)}
              className="h-4 w-4 rounded border-neutral-600 bg-transparent accent-[#FF2D46]"
            />
            {isBn ? 'পরের বার এই পেজটি দেখাবেন না' : 'Skip splash next time'}
          </label>
        </div>
      </div>

      <div className="font-story relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-6 py-4 text-xs text-neutral-400 md:px-12">
        <span>{isBn ? 'ডেভেলপার: Md Saiful Islam Poran' : 'Developer: Md Saiful Islam Poran'}</span>
        <span>{isBn ? 'পরাণ স্টুডিও · অফলাইন-ফার্স্ট স্টুডিও' : 'Poran Studio · Offline-First Architecture'}</span>
      </div>
    </div>
  );
};
