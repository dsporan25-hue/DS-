import { Character } from '../types';

export type AiWriteAction =
  | 'improve'
  | 'continue'
  | 'dialogue'
  | 'scene'
  | 'ideas'
  | 'titles'
  | 'character';

export interface AiHealth {
  ok: boolean;
  aiConfigured: boolean;
  writerModel: string;
  ttsModel: string;
  transcribeModel: string;
}

export async function fetchAiHealth(): Promise<AiHealth> {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error('Unable to reach server health endpoint');
  return res.json();
}

export async function callAiWriter(payload: {
  action: AiWriteAction;
  language: string;
  projectTitle: string;
  genre?: string;
  worldSetting?: string;
  synopsis?: string;
  seasonTitle?: string;
  episodeTitle?: string;
  pageNumber?: number;
  currentText: string;
  previousPagesContext?: string;
  characters: Character[];
  userInstruction?: string;
}): Promise<string> {
  const res = await fetch('/api/ai/write', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      characters: payload.characters.map((c) => ({
        name: c.name,
        altNames: c.altNames,
        role: c.role,
        age: c.age,
        gender: c.gender,
        appearance: c.appearance,
        personality: c.personality,
        powers: c.powers,
        background: c.background,
        relationships: c.relationships,
      })),
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'AI writing request failed');
  return data.result as string;
}

export async function callAiTranslate(payload: {
  text: string;
  sourceLanguage: string;
  targetLanguage: string;
  characters: Character[];
  contextSummary?: string;
}): Promise<string> {
  const res = await fetch('/api/ai/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      characters: payload.characters.map((c) => ({
        name: c.name,
        altNames: c.altNames,
        role: c.role,
      })),
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Translation request failed');
  return data.translatedText as string;
}

export async function callAiTts(payload: {
  text: string;
  languageCode: string;
  voice: string;
  style?: string;
}): Promise<{ audioBase64: string; mimeType: string; voice: string; languageCode: string }> {
  const res = await fetch('/api/ai/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'AI voice generation failed');
  return data;
}

export async function callAiTranscribe(payload: {
  audioBase64: string;
  mimeType: string;
  languageHint: string;
}): Promise<string> {
  const res = await fetch('/api/ai/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Audio transcription failed');
  return data.transcript as string;
}
