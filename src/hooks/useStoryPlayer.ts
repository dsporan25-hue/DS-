import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioNarration,
  PageTranslation,
  Project,
  StoryPage,
  getLanguageMeta,
} from '../types';
import { callAiTts } from '../lib/api';
import { getPageTextForLanguage } from '../lib/exporters';
import { stripFormattingForSpeech } from '../lib/storyFormat';

export interface ActiveTrack {
  projectId: string;
  projectTitle: string;
  pageId: string;
  pageNumber: number;
  pageTitle: string;
  episodeId: string;
  language: string;
  engine: 'ai' | 'device';
  voice: string;
  text: string;
}

interface UseStoryPlayerOptions {
  projects: Project[];
  pages: StoryPage[];
  translations: PageTranslation[];
  audioList: AudioNarration[];
  defaultAiVoice: string;
  isOffline: boolean;
  onSaveAudio: (audio: AudioNarration) => Promise<void> | void;
  onNotify: (msg: string, tone?: 'info' | 'error' | 'success') => void;
}

export function useStoryPlayer({
  projects,
  pages,
  translations,
  audioList,
  defaultAiVoice,
  isOffline,
  onSaveAudio,
  onNotify,
}: UseStoryPlayerOptions) {
  const [track, setTrack] = useState<ActiveTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [speed, setSpeed] = useState(1.0);
  const [autoNext, setAutoNext] = useState(true);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const queueRef = useRef<StoryPage[]>([]);
  const speedRef = useRef(speed);
  const autoNextRef = useRef(autoNext);

  useEffect(() => {
    speedRef.current = speed;
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed]);

  useEffect(() => {
    autoNextRef.current = autoNext;
  }, [autoNext]);

  const stopAudioInternal = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Restricted OEM WebView speechSynthesis guard
    }
    try {
      const bridge = (window as unknown as { AndroidBridge?: { stopSpeak?: () => void } }).AndroidBridge;
      bridge?.stopSpeak?.();
    } catch {
      // Ignore bridge error
    }
  }, []);

  const stop = useCallback(() => {
    stopAudioInternal();
    setIsPlaying(false);
    setIsPaused(false);
    setIsLoading(false);
    setTrack(null);
    queueRef.current = [];
  }, [stopAudioInternal]);

  const speakWithDevice = useCallback(
    (text: string, langName: string, onComplete: () => void) => {
      const meta = getLanguageMeta(langName);
      const bridge = (
        window as unknown as {
          AndroidBridge?: { speak?: (t: string, lang: string) => void };
        }
      ).AndroidBridge;

      if (bridge?.speak) {
        bridge.speak(text, meta.bcp47);
        setIsPlaying(true);
        setIsPaused(false);
        setIsLoading(false);
        return;
      }

      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        onNotify('এই ব্রাউজারে ডিভাইস ভয়েস সাপোর্ট নেই। / Browser TTS is unavailable.', 'error');
        setIsPlaying(false);
        setIsLoading(false);
        return;
      }
      try {
        window.speechSynthesis.cancel();

        const voices = window.speechSynthesis.getVoices();
        const matched = voices.find((v) =>
          v.lang.toLowerCase().startsWith(meta.code.split('-')[0].toLowerCase())
        );

        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = meta.bcp47;
        utter.rate = speedRef.current;
        if (matched) utter.voice = matched;

        utter.onend = () => {
          onComplete();
        };
        utter.onerror = () => {
          setIsPlaying(false);
          setIsPaused(false);
          setIsLoading(false);
        };

        window.speechSynthesis.speak(utter);
        setIsPlaying(true);
        setIsPaused(false);
        setIsLoading(false);
      } catch {
        onNotify('এই ডিভাইসে ভয়েস চালু করা যায়নি। / Unable to start device voice.', 'error');
        setIsPlaying(false);
        setIsPaused(false);
        setIsLoading(false);
      }
    },
    [onNotify]
  );

  const playPage = useCallback(
    async (
      page: StoryPage,
      opts?: {
        language?: string;
        preferAi?: boolean;
        voice?: string;
        overrideText?: string;
        queue?: StoryPage[];
      }
    ) => {
      const proj = projects.find((p) => p.id === page.projectId);
      if (!proj) return;

      const language = opts?.language || proj.primaryLanguage;
      const rawText = (
        opts?.overrideText !== undefined
          ? opts.overrideText
          : getPageTextForLanguage(page, proj, language, translations)
      ).trim();
      const text = stripFormattingForSpeech(rawText);

      if (!text) {
        onNotify(
          `পৃষ্ঠা ${page.pageNumber}-এ (${language}) কোনো লেখা নেই। / No text on this page.`,
          'error'
        );
        return;
      }

      // Maintain episode queue for seamless auto-next playback
      if (opts?.queue) {
        queueRef.current = opts.queue;
      } else {
        queueRef.current = pages
          .filter((p) => p.episodeId === page.episodeId)
          .sort((a, b) => a.pageNumber - b.pageNumber);
      }

      stopAudioInternal();
      const chosenVoice = opts?.voice || defaultAiVoice || 'Charon';
      const meta = getLanguageMeta(language);

      const advanceIfNeeded = () => {
        if (!autoNextRef.current) {
          setIsPlaying(false);
          setIsPaused(false);
          return;
        }
        const list = queueRef.current;
        const idx = list.findIndex((p) => p.id === page.id);
        const nextPage = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
        if (nextPage) {
          playPage(nextPage, {
            language,
            preferAi: opts?.preferAi,
            voice: chosenVoice,
            queue: list,
          });
        } else {
          setIsPlaying(false);
          setIsPaused(false);
        }
      };

      // 1. Check cached AI WAV narration stored offline in IndexedDB
      const cached = audioList.find(
        (a) => a.pageId === page.id && a.language === language
      );
      if (cached && opts?.overrideText === undefined) {
        const audio = new Audio(`data:${cached.mimeType};base64,${cached.audioBase64}`);
        audio.playbackRate = speedRef.current;
        audio.onended = advanceIfNeeded;
        audioRef.current = audio;
        setTrack({
          projectId: proj.id,
          projectTitle: proj.title,
          pageId: page.id,
          pageNumber: page.pageNumber,
          pageTitle: page.title,
          episodeId: page.episodeId,
          language,
          engine: 'ai',
          voice: cached.voice,
          text,
        });
        setIsLoading(false);
        setIsPlaying(true);
        setIsPaused(false);
        audio.play().catch(() => {
          speakWithDevice(text, language, advanceIfNeeded);
        });
        return;
      }

      // 2. If online and AI preferred, generate natural WAV via Gemini TTS & cache locally
      const shouldTryAi = Boolean(opts?.preferAi) && !isOffline;
      if (shouldTryAi) {
        setIsLoading(true);
        setTrack({
          projectId: proj.id,
          projectTitle: proj.title,
          pageId: page.id,
          pageNumber: page.pageNumber,
          pageTitle: page.title,
          episodeId: page.episodeId,
          language,
          engine: 'ai',
          voice: chosenVoice,
          text,
        });
        try {
          const res = await callAiTts({
            text,
            languageCode: meta.bcp47,
            voice: chosenVoice,
            style: 'Expressive, natural manga storyteller narration with clear pauses',
          });
          const saved: AudioNarration = {
            id: `${page.id}__${language}__${chosenVoice}`,
            projectId: proj.id,
            episodeId: page.episodeId,
            pageId: page.id,
            language,
            voice: chosenVoice,
            mimeType: res.mimeType,
            audioBase64: res.audioBase64,
            createdAt: Date.now(),
          };
          if (opts?.overrideText === undefined) {
            await onSaveAudio(saved);
          }
          const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
          audio.playbackRate = speedRef.current;
          audio.onended = advanceIfNeeded;
          audioRef.current = audio;
          setIsLoading(false);
          setIsPlaying(true);
          setIsPaused(false);
          await audio.play();
          return;
        } catch (err) {
          console.warn('Gemini TTS unavailable, falling back to device voice:', err);
          onNotify(
            'এআই ভয়েস তৈরি করা যায়নি — ডিভাইস ভয়েসে চালু হচ্ছে।',
            'info'
          );
          setTrack((prev) =>
            prev ? { ...prev, engine: 'device', voice: 'Device' } : prev
          );
          speakWithDevice(text, language, advanceIfNeeded);
          return;
        }
      }

      // 3. Instant Device Voice (works immediately & offline where voice pack is installed)
      setTrack({
        projectId: proj.id,
        projectTitle: proj.title,
        pageId: page.id,
        pageNumber: page.pageNumber,
        pageTitle: page.title,
        episodeId: page.episodeId,
        language,
        engine: 'device',
        voice: 'Device',
        text,
      });
      speakWithDevice(text, language, advanceIfNeeded);
    },
    [audioList, defaultAiVoice, isOffline, onNotify, onSaveAudio, pages, projects, speakWithDevice, stopAudioInternal, translations]
  );

  const playEpisode = useCallback(
    (episodeId: string, language?: string, preferAi?: boolean) => {
      const epPages = pages
        .filter((p) => p.episodeId === episodeId)
        .sort((a, b) => a.pageNumber - b.pageNumber);
      const firstReadable = epPages.find((p) => p.content.trim().length > 0) || epPages[0];
      if (!firstReadable) {
        onNotify('এই পর্বে এখনো কোনো পৃষ্ঠা নেই।', 'error');
        return;
      }
      playPage(firstReadable, { language, preferAi, queue: epPages });
    },
    [onNotify, pages, playPage]
  );

  const togglePause = useCallback(() => {
    if (!track) return;
    if (audioRef.current) {
      if (isPaused) {
        audioRef.current.play().catch(() => {
          setIsPaused(true);
          setIsPlaying(false);
        });
        setIsPaused(false);
        setIsPlaying(true);
      } else {
        audioRef.current.pause();
        setIsPaused(true);
        setIsPlaying(false);
      }
      return;
    }
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        if (isPaused) {
          window.speechSynthesis.resume();
          setIsPaused(false);
          setIsPlaying(true);
        } else {
          window.speechSynthesis.pause();
          setIsPaused(true);
          setIsPlaying(false);
        }
      }
    } catch {
      setIsPaused(false);
      setIsPlaying(false);
    }
  }, [isPaused, track]);

  const skipRelative = useCallback(
    (delta: -1 | 1) => {
      if (!track) return;
      const list = queueRef.current;
      const idx = list.findIndex((p) => p.id === track.pageId);
      const target = list[idx + delta];
      if (!target) return;
      playPage(target, {
        language: track.language,
        preferAi: track.engine === 'ai',
        voice: track.voice !== 'Device' ? track.voice : defaultAiVoice,
        queue: list,
      });
    },
    [defaultAiVoice, playPage, track]
  );

  useEffect(() => {
    return () => stopAudioInternal();
  }, [stopAudioInternal]);

  return {
    track,
    isPlaying,
    isPaused,
    isLoading,
    speed,
    autoNext,
    setSpeed,
    setAutoNext,
    playPage,
    playEpisode,
    togglePause,
    skipRelative,
    stop,
  };
}
