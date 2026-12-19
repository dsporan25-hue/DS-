import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Loader2,
  Pause,
  Play,
  Repeat,
  Square,
  Trash2,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  AI_VOICES,
  AudioNarration,
  Episode,
  PageTranslation,
  Project,
  SUPPORTED_LANGUAGES,
  StoryPage,
  formatDateTime,
  getLanguageMeta,
} from '../types';
import { callAiTts } from '../lib/api';
import { getPageTextForLanguage, triggerDownload } from '../lib/exporters';

interface VoiceStudioViewProps {
  project: Project | null;
  episodes: Episode[];
  pages: StoryPage[];
  translations: PageTranslation[];
  audioList: AudioNarration[];
  defaultLanguage: string;
  defaultEngine: 'online' | 'offline';
  defaultAiVoice: string;
  isOffline: boolean;
  onSaveAudio: (audio: AudioNarration) => void;
  onDeleteAudio: (id: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'error' | 'success') => void;
}

export const VoiceStudioView: React.FC<VoiceStudioViewProps> = ({
  project,
  episodes,
  pages,
  translations,
  audioList,
  defaultLanguage,
  defaultEngine,
  defaultAiVoice,
  isOffline,
  onSaveAudio,
  onDeleteAudio,
  onNotify,
}) => {
  const [engine, setEngine] = useState<'online' | 'offline'>(isOffline ? 'offline' : defaultEngine);
  const [language, setLanguage] = useState(defaultLanguage || 'Bengali');
  const [aiVoice, setAiVoice] = useState(defaultAiVoice || 'Charon');
  const [narrationStyle, setNarrationStyle] = useState(
    'Expressive, dramatic manga narrator with clear emotional pauses'
  );
  const [selectedPageId, setSelectedPageId] = useState('');
  const [generating, setGenerating] = useState(false);

  // Audio playback controls
  const [speed, setSpeed] = useState(1.0);
  const [repeat, setRepeat] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  // Offline browser TTS voices
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedBrowserVoiceURI, setSelectedBrowserVoiceURI] = useState('');
  const [offlineSpeaking, setOfflineSpeaking] = useState(false);

  useEffect(() => {
    const loadVoices = () => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const list = window.speechSynthesis.getVoices();
      setBrowserVoices(list);
    };
    loadVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (audioElRef.current) audioElRef.current.pause();
    };
  }, []);

  if (!project) {
    return (
      <div className="mx-auto max-w-4xl py-16 text-center text-sm text-neutral-500">
        Select or create a story project first to open the Voice Studio.
      </div>
    );
  }

  const projPages = pages.filter((p) => p.projectId === project.id);
  const projEps = episodes.filter((e) => e.projectId === project.id);
  const activePage = projPages.find((p) => p.id === selectedPageId) || projPages[0];
  const langMeta = getLanguageMeta(language);
  const textToNarrate = activePage
    ? getPageTextForLanguage(activePage, project, language, translations)
    : '';
  const projAudio = audioList.filter((a) => a.projectId === project.id);

  // Offline voice matching per language
  const matchingOfflineVoices = browserVoices.filter((v) =>
    v.lang.toLowerCase().startsWith(langMeta.code.split('-')[0].toLowerCase())
  );

  const handleGenerateOnline = async () => {
    if (isOffline) {
      onNotify('Online AI narration requires an internet connection. Switch to Offline Device TTS.', 'error');
      return;
    }
    if (!activePage || !textToNarrate.trim()) {
      onNotify(
        `No text found for this page in ${language}. Write it or translate it first.`,
        'error'
      );
      return;
    }

    setGenerating(true);
    try {
      const res = await callAiTts({
        text: textToNarrate,
        languageCode: langMeta.bcp47,
        voice: aiVoice,
        style: narrationStyle,
      });

      const record: AudioNarration = {
        id: `${activePage.id}__${language}__${aiVoice}`,
        projectId: project.id,
        episodeId: activePage.episodeId,
        pageId: activePage.id,
        language,
        voice: aiVoice,
        mimeType: res.mimeType,
        audioBase64: res.audioBase64,
        createdAt: Date.now(),
      };
      onSaveAudio(record);
      onNotify(`Generated AI narration (${aiVoice} · ${language}). Saved locally for replay & download.`, 'success');
      playOnlineAudio(record);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Voice generation failed.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const playOnlineAudio = (item: AudioNarration) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setOfflineSpeaking(false);
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
    }
    const audio = new Audio(`data:${item.mimeType};base64,${item.audioBase64}`);
    audio.playbackRate = speed;
    audio.loop = repeat;
    audio.onended = () => {
      if (!repeat) {
        setPlayingId(null);
        setPaused(false);
      }
    };
    audioElRef.current = audio;
    audio.play().catch(() => {
      onNotify('Audio playback was blocked by the browser.', 'error');
    });
    setPlayingId(item.id);
    setPaused(false);
  };

  const handleTogglePauseOnline = () => {
    const audio = audioElRef.current;
    if (!audio) return;
    if (paused) {
      audio.playbackRate = speed;
      audio.loop = repeat;
      audio.play();
      setPaused(false);
    } else {
      audio.pause();
      setPaused(true);
    }
  };

  const handleStopAll = () => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPlayingId(null);
    setPaused(false);
    setOfflineSpeaking(false);
  };

  const handleDownloadAudio = (item: AudioNarration) => {
    const binary = atob(item.audioBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const blob = new Blob([bytes], { type: item.mimeType });
    const page = projPages.find((p) => p.id === item.pageId);
    const ext = item.mimeType.includes('mpeg') ? 'mp3' : 'wav';
    triggerDownload(blob, `${project.title.replace(/\s+/g, '_')}_Page_${page?.pageNumber || 1}_${item.language}_${item.voice}.${ext}`);
  };

  const handleSpeakOffline = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onNotify('Offline SpeechSynthesis is not supported by this browser.', 'error');
      return;
    }
    if (!textToNarrate.trim()) {
      onNotify(`No text available in ${language} to read aloud.`, 'error');
      return;
    }
    handleStopAll();
    const utter = new SpeechSynthesisUtterance(textToNarrate);
    utter.lang = langMeta.bcp47;
    utter.rate = speed;
    const chosen = browserVoices.find((v) => v.voiceURI === selectedBrowserVoiceURI);
    if (chosen) utter.voice = chosen;
    else if (matchingOfflineVoices[0]) utter.voice = matchingOfflineVoices[0];
    utter.onend = () => {
      if (repeat) {
        window.speechSynthesis.speak(utter);
      } else {
        setOfflineSpeaking(false);
      }
    };
    window.speechSynthesis.speak(utter);
    setOfflineSpeaking(true);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <div>
        <p className="text-xs font-medium text-[#FF2D46]">{project.title}</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-neutral-900 dark:text-white">
          Voice Studio (Online &amp; Offline)
        </h1>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          Generate natural downloadable AI narration via Gemini TTS, or use installed offline device voices without internet.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Controls */}
        <section className="lg:col-span-7 space-y-5 rounded-2xl border border-neutral-200 bg-white p-5 dark:border-[#26262D] dark:bg-[#121215]">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-neutral-100 p-1 dark:bg-[#0A0A0B]">
            <button
              onClick={() => setEngine('online')}
              className={`flex min-h-[40px] items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                engine === 'online'
                  ? 'bg-white text-neutral-900 shadow-sm dark:bg-[#1A1A1F] dark:text-white'
                  : 'text-neutral-500'
              }`}
            >
              <Wifi className="h-3.5 w-3.5" />
              Online AI Voice
            </button>
            <button
              onClick={() => setEngine('offline')}
              className={`flex min-h-[40px] items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                engine === 'offline'
                  ? 'bg-white text-neutral-900 shadow-sm dark:bg-[#1A1A1F] dark:text-white'
                  : 'text-neutral-500'
              }`}
            >
              <WifiOff className="h-3.5 w-3.5" />
              Offline Device TTS
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Story Page
              </label>
              <select
                value={activePage?.id || ''}
                onChange={(e) => setSelectedPageId(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-sm dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
              >
                {projPages.map((p) => {
                  const ep = projEps.find((e) => e.id === p.episodeId);
                  return (
                    <option key={p.id} value={p.id}>
                      {ep?.title || 'Ep'} — Page {String(p.pageNumber).padStart(2, '0')}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Narration Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-sm dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.name}>
                    {l.name} ({l.nativeName})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {engine === 'online' ? (
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  AI Narrator Voice
                </label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {AI_VOICES.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => setAiVoice(v.id)}
                      className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        aiVoice === v.id
                          ? 'border-[#FF2D46] bg-[#FF2D46]/10'
                          : 'border-neutral-200 bg-neutral-50 dark:border-[#26262D] dark:bg-[#0A0A0B]'
                      }`}
                    >
                      <div className="text-sm font-semibold text-neutral-900 dark:text-white">{v.label}</div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">{v.tone}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  Delivery Style Prompt
                </label>
                <input
                  value={narrationStyle}
                  onChange={(e) => setNarrationStyle(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3.5 py-2.5 text-sm dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
                />
              </div>

              <button
                onClick={handleGenerateOnline}
                disabled={generating || !textToNarrate.trim()}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#FF2D46] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E0243C] disabled:opacity-50 cursor-pointer"
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
                {generating ? 'Generating WAV Audio...' : 'Generate AI Narration'}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-xs dark:border-[#26262D] dark:bg-[#0A0A0B]">
                <div className="font-semibold text-neutral-900 dark:text-white">
                  Installed Device Voices for {language}: {matchingOfflineVoices.length}
                </div>
                {matchingOfflineVoices.length > 0 ? (
                  <select
                    value={selectedBrowserVoiceURI}
                    onChange={(e) => setSelectedBrowserVoiceURI(e.target.value)}
                    className="mt-2.5 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-[#26262D] dark:bg-[#121215] dark:text-white"
                  >
                    {matchingOfflineVoices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang}){v.localService ? ' · Offline ready' : ' · Network voice'}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="mt-1.5 leading-relaxed text-neutral-600 dark:text-neutral-400">
                    No local voice pack was detected for {language} on this device. On Android, install it via Settings → Accessibility → Text-to-speech output → Google Speech Services → Install voice data.
                  </p>
                )}
              </div>

              <button
                onClick={handleSpeakOffline}
                disabled={!textToNarrate.trim()}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#FF2D46] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E0243C] disabled:opacity-50 cursor-pointer"
              >
                <Play className="h-4 w-4" />
                Speak with Device Engine
              </button>
            </div>
          )}

          {/* Playback Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 pt-4 dark:border-[#26262D]">
            <div className="flex items-center gap-2">
              {playingId && (
                <button
                  onClick={handleTogglePauseOnline}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-neutral-300 px-3 text-xs font-semibold dark:border-[#26262D] cursor-pointer"
                >
                  {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  {paused ? 'Resume' : 'Pause'}
                </button>
              )}
              {(playingId || offlineSpeaking) && (
                <button
                  onClick={handleStopAll}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-neutral-300 px-3 text-xs font-semibold dark:border-[#26262D] cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5" />
                  Stop
                </button>
              )}
              <button
                onClick={() => setRepeat((r) => !r)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                  repeat
                    ? 'border-[#FF2D46] bg-[#FF2D46]/10 text-[#FF2D46]'
                    : 'border-neutral-300 text-neutral-600 dark:border-[#26262D] dark:text-neutral-300'
                }`}
              >
                <Repeat className="h-3.5 w-3.5" />
                Repeat
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-neutral-500">Speed</span>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.1}
                value={speed}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setSpeed(val);
                  if (audioElRef.current) audioElRef.current.playbackRate = val;
                }}
                className="w-24 accent-[#FF2D46]"
              />
              <span className="font-mono tabular-nums text-neutral-800 dark:text-neutral-200">
                {speed.toFixed(1)}x
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-neutral-50 p-4 dark:bg-[#0A0A0B]">
            <div className="text-[11px] font-semibold text-neutral-500">Selected Page Text Preview</div>
            <p
              dir={langMeta.dir}
              className="font-story mt-1.5 max-h-40 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-neutral-700 dark:text-neutral-300"
            >
              {textToNarrate || `No ${language} content for this page yet. Translate it in Translation Studio first.`}
            </p>
          </div>
        </section>

        {/* Saved Audio Library & Voice Pack Status */}
        <aside className="lg:col-span-5 space-y-5">
          <section className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-[#26262D] dark:bg-[#121215]">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
              Saved AI Audio Clips ({projAudio.length})
            </h2>
            <p className="mt-0.5 text-xs text-neutral-500">
              Stored offline in your browser and included in ZIP exports.
            </p>

            {projAudio.length === 0 ? (
              <p className="py-6 text-center text-xs text-neutral-500">
                No audio clips generated yet.
              </p>
            ) : (
              <div className="mt-4 space-y-2.5 max-h-[320px] overflow-y-auto">
                {projAudio.map((item) => {
                  const pg = projPages.find((p) => p.id === item.pageId);
                  const isPlaying = playingId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-[#26262D] dark:bg-[#0A0A0B]"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-neutral-900 dark:text-white">
                          Page {pg?.pageNumber || 1} · {item.language} · {item.voice}
                        </div>
                        <div className="text-[11px] tabular-nums text-neutral-500">
                          {formatDateTime(item.createdAt)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => (isPlaying ? handleTogglePauseOnline() : playOnlineAudio(item))}
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FF2D46] text-white cursor-pointer"
                        >
                          {isPlaying && !paused ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          onClick={() => handleDownloadAudio(item)}
                          title="Download WAV"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-300 text-neutral-600 dark:border-[#26262D] dark:text-neutral-300 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => onDeleteAudio(item.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-red-500/10 hover:text-[#FF2D46] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-[#26262D] dark:bg-[#121215]">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
              Offline Voice Pack Availability
            </h2>
            <p className="mt-0.5 text-xs text-neutral-500">
              Live detection from your device’s SpeechSynthesis engine.
            </p>
            <div className="mt-3 max-h-56 overflow-y-auto divide-y divide-neutral-200 dark:divide-[#26262D]">
              {SUPPORTED_LANGUAGES.map((l) => {
                const count = browserVoices.filter((v) =>
                  v.lang.toLowerCase().startsWith(l.code.split('-')[0].toLowerCase())
                ).length;
                return (
                  <div key={l.code} className="flex items-center justify-between py-2 text-xs">
                    <span className="text-neutral-800 dark:text-neutral-200">
                      {l.name} <span className="font-story text-neutral-500">({l.nativeName})</span>
                    </span>
                    <span
                      className={`font-medium tabular-nums ${
                        count > 0 ? 'text-green-600 dark:text-green-400' : 'text-neutral-400'
                      }`}
                    >
                      {count > 0 ? `${count} installed` : 'Not detected'}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
};
