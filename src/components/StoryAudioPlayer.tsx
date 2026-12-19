import React from 'react';
import {
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { ActiveTrack } from '../hooks/useStoryPlayer';
import { UiStrings } from '../lib/i18n';
import { getLanguageMeta } from '../types';

interface StoryAudioPlayerProps {
  track: ActiveTrack;
  isPlaying: boolean;
  isPaused: boolean;
  isLoading: boolean;
  speed: number;
  autoNext: boolean;
  t: UiStrings;
  onTogglePause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSpeedChange: (speed: number) => void;
  onToggleAutoNext: () => void;
  onStop: () => void;
  onOpenPage: (projectId: string, pageId: string) => void;
}

export const StoryAudioPlayer: React.FC<StoryAudioPlayerProps> = ({
  track,
  isPlaying,
  isPaused,
  isLoading,
  speed,
  autoNext,
  t,
  onTogglePause,
  onPrev,
  onNext,
  onSpeedChange,
  onToggleAutoNext,
  onStop,
  onOpenPage,
}) => {
  const meta = getLanguageMeta(track.language);

  return (
    <div
      role="region"
      aria-label="Story Audio Player"
      className="fixed bottom-16 left-3 right-3 z-40 mx-auto max-w-4xl overflow-hidden rounded-2xl border border-[#FF2D46]/40 bg-[#0D0E13]/95 text-white shadow-2xl backdrop-blur-md lg:bottom-4 lg:left-72 lg:right-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        <button
          onClick={() => onOpenPage(track.projectId, track.pageId)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FF2D46]/15 text-[#FF2D46]">
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0">
            <div className="font-story truncate text-xs font-semibold text-white">
              {track.projectTitle} · Page {String(track.pageNumber).padStart(2, '0')}
              {track.pageTitle ? ` — ${track.pageTitle}` : ''}
            </div>
            <div className="truncate text-[11px] text-neutral-400">
              {isLoading ? `${t.listenBtn}...` : isPlaying ? t.playingLabel : t.pauseBtn}
              {' · '}
              <span className="font-story">{meta.nativeName}</span>
              {' · '}
              {track.engine === 'ai' ? `${t.aiVoiceMode} (${track.voice})` : t.deviceVoiceMode}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={onPrev}
            title={t.prevPage}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <SkipBack className="h-4 w-4" />
          </button>
          <button
            onClick={onTogglePause}
            disabled={isLoading}
            title={isPaused ? t.resumeBtn : t.pauseBtn}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FF2D46] text-white hover:bg-[#E0243C] disabled:opacity-50 cursor-pointer"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <button
            onClick={onNext}
            title={t.nextPage}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <SkipForward className="h-4 w-4" />
          </button>

          <select
            aria-label="Playback speed"
            value={speed}
            onChange={(e) => onSpeedChange(Number(e.target.value))}
            className="hidden sm:block rounded-lg border border-[#2A2C37] bg-[#161821] px-2 py-1 font-mono text-[11px] text-neutral-200 outline-none"
          >
            <option value={0.75}>0.75x</option>
            <option value={1}>1.0x</option>
            <option value={1.25}>1.25x</option>
            <option value={1.5}>1.5x</option>
            <option value={1.75}>1.75x</option>
          </select>

          <button
            onClick={onToggleAutoNext}
            title={t.autoNextLabel}
            className={`hidden md:inline-flex h-8 items-center rounded-lg border px-2 text-[10px] font-semibold cursor-pointer ${
              autoNext
                ? 'border-[#FF2D46]/60 bg-[#FF2D46]/15 text-[#FF6B7D]'
                : 'border-[#2A2C37] text-neutral-400'
            }`}
          >
            {t.autoNextLabel}
          </button>

          <button
            onClick={onStop}
            title={t.stopBtn}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            {isPlaying ? <Square className="h-3.5 w-3.5" /> : <X className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </div>
  );
};
