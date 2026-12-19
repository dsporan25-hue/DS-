import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { STUDIO_IMAGES } from '../lib/db';
import { StudioImage } from './StudioImage';

interface SplashScreenProps {
  onEnter: (skipFuture: boolean) => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onEnter }) => {
  const [skipNext, setSkipNext] = useState(false);
  const [ready, setReady] = useState(false);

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

      <div className="relative z-10 flex items-center justify-between px-6 py-6 md:px-12">
        <span className="font-display text-lg font-bold tracking-[0.14em] text-white/90">
          PORAN STUDIO
        </span>
        <button
          onClick={() => onEnter(skipNext)}
          className="text-xs font-medium text-neutral-300 hover:text-white transition-colors cursor-pointer"
        >
          Skip intro
        </button>
      </div>

      <div
        className={`relative z-10 mx-auto flex w-full max-w-4xl flex-col items-start px-6 pb-16 md:px-12 transition-all duration-500 ${
          ready ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
        }`}
      >
        <p className="text-xs font-semibold tracking-[0.18em] text-[#FF6B7D]">
          Manga, Anime Novel &amp; Multilingual Studio
        </p>
        <h1 className="mt-3 font-display text-6xl sm:text-7xl md:text-8xl font-bold leading-[0.95] tracking-tight text-white">
          PORAN STORY AI
        </h1>
        <p className="mt-5 max-w-xl text-base md:text-lg leading-relaxed text-neutral-300">
          Write original stories in Bengali or 13+ languages. You control every word, every character, and every page — with on-demand AI assistance, offline storage, voice narration, and real exports.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-5">
          <button
            onClick={() => onEnter(skipNext)}
            className="inline-flex min-h-[48px] items-center gap-2.5 rounded-xl bg-[#FF2D46] px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#E0243C] cursor-pointer"
          >
            Enter Writing Studio
            <ArrowRight className="h-4 w-4" />
          </button>

          <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-neutral-300 hover:text-white">
            <input
              type="checkbox"
              checked={skipNext}
              onChange={(e) => setSkipNext(e.target.checked)}
              className="h-4 w-4 rounded border-neutral-600 bg-transparent accent-[#FF2D46]"
            />
            Skip splash next time
          </label>
        </div>
      </div>

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-6 py-4 text-xs text-neutral-400 md:px-12">
        <span>Developer: Md Saiful Islam Poran</span>
        <span>Poran Studio · Offline-First Architecture</span>
      </div>
    </div>
  );
};
