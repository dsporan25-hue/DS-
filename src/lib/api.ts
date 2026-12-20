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

async function readJsonSafe(res: Response): Promise<Record<string, unknown>> {
  const raw = await res.text();
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {
      error: res.ok
        ? 'Unexpected non-JSON response from server.'
        : 'Server API is unavailable in offline/APK mode.',
    };
  }
}

export async function fetchAiHealth(): Promise<AiHealth> {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error('Unable to reach server health endpoint');
  const data = await readJsonSafe(res);
  if (typeof data.ok !== 'boolean') {
    throw new Error('Invalid server health payload');
  }
  return data as unknown as AiHealth;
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
  const data = await readJsonSafe(res);
  if (!res.ok) throw new Error(String(data.error || 'AI writing request failed'));
  return String(data.result || '');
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
  const data = await readJsonSafe(res);
  if (!res.ok) throw new Error(String(data.error || 'Translation request failed'));
  return String(data.translatedText || '');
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
  const data = await readJsonSafe(res);
  if (!res.ok) throw new Error(String(data.error || 'AI voice generation failed'));
  return data as unknown as {
    audioBase64: string;
    mimeType: string;
    voice: string;
    languageCode: string;
  };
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
  const data = await readJsonSafe(res);
  if (!res.ok) throw new Error(String(data.error || 'Audio transcription failed'));
  return String(data.transcript || '');
}
