import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const app = express();
app.use(express.json({ limit: '12mb' }));

// Shared standard Gemini client for story writing, editing & translation
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Dedicated v1beta audio client for TTS and audio transcription
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function hasApiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

function sendGeminiError(res: Response, err: unknown, fallbackMessage: string) {
  const message = err instanceof Error ? err.message : String(err);
  const lower = message.toLowerCase();
  let status = 500;
  let userMessage = fallbackMessage;

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    status = 403;
    userMessage = 'Gemini API key is missing or invalid. Check your key in Settings > Secrets.';
  } else if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    status = 429;
    userMessage = 'Gemini API rate limit or quota exceeded. Please wait a moment and try again.';
  } else if (lower.includes('not_found') || lower.includes('404')) {
    status = 404;
    userMessage = `Requested Gemini model was unavailable: ${message}`;
  } else {
    userMessage = `${fallbackMessage}: ${message}`;
  }

  console.error('[PORAN AI API ERROR]', err);
  res.status(status).json({ error: userMessage });
}

// Health check & capability status (never exposes keys)
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    aiConfigured: hasApiKey(),
    ttsModel: 'gemini-3.8-flash-lite-tts',
    writerModel: 'gemini-helium',
    transcribeModel: 'gemini-3.5-transcribe',
  });
});

interface CharacterInput {
  name: string;
  altNames?: string;
  role?: string;
  age?: string;
  gender?: string;
  appearance?: string;
  personality?: string;
  powers?: string;
  background?: string;
  relationships?: string;
}

interface StoryWriteRequest {
  action: 'improve' | 'continue' | 'dialogue' | 'scene' | 'ideas' | 'character' | 'titles';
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
  characters?: CharacterInput[];
  userInstruction?: string;
}

function formatCharacterBible(characters: CharacterInput[] = []): string {
  if (!characters.length) return 'No characters registered yet.';
  return characters
    .map((c, idx) => {
      const parts = [
        `${idx + 1}. Name: "${c.name}"${c.altNames ? ` (Aliases: ${c.altNames})` : ''}`,
        c.role ? `Role: ${c.role}` : '',
        c.age ? `Age: ${c.age}` : '',
        c.gender ? `Gender: ${c.gender}` : '',
        c.personality ? `Personality: ${c.personality}` : '',
        c.powers ? `Powers/Abilities: ${c.powers}` : '',
        c.appearance ? `Appearance: ${c.appearance}` : '',
        c.background ? `Background: ${c.background}` : '',
        c.relationships ? `Relationships: ${c.relationships}` : '',
      ].filter(Boolean);
      return parts.join(' | ');
    })
    .join('\n');
}

app.post('/api/ai/write', async (req: Request, res: Response) => {
  if (!hasApiKey()) {
    res.status(503).json({
      error: 'Gemini API is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  try {
    const body = req.body as StoryWriteRequest;
    const {
      action,
      language = 'Bengali',
      projectTitle = 'Untitled Story',
      genre = 'Manga / Anime',
      worldSetting = '',
      synopsis = '',
      seasonTitle = '',
      episodeTitle = '',
      pageNumber = 1,
      currentText = '',
      previousPagesContext = '',
      characters = [],
      userInstruction = '',
    } = body;

    if (!action) {
      res.status(400).json({ error: 'Missing AI writing action.' });
      return;
    }

    const characterNames = characters.map((c) => c.name).filter(Boolean);
    const nameLockRule =
      characterNames.length > 0
        ? `CRITICAL CHARACTER IDENTITY RULE: NEVER rename, alter, or invent replacements for these canonical characters: ${characterNames.join(', ')}. Keep their exact names and personalities consistent.`
        : '';

    const systemInstruction = `You are a senior manga, light novel, and anime story editor assisting an author in PORAN STORY AI.
Write all creative output in ${language} (preserving exact proper nouns and canonical character names).
Respect the author's creative control: provide clean, ready-to-use story prose or structured ideas without meta commentary, disclaimers, or markdown wrappers like \`\`\`.
${nameLockRule}
Story tone: Cinematic, emotionally resonant, dramatic manga-style pacing with vivid visual imagery, crisp dialogue, and clean paragraph structure.`;

    const contextBlock = [
      `PROJECT: ${projectTitle}`,
      `GENRE: ${genre}`,
      worldSetting ? `WORLD SETTING / LORE: ${worldSetting}` : '',
      synopsis ? `SYNOPSIS: ${synopsis}` : '',
      seasonTitle ? `SEASON: ${seasonTitle}` : '',
      episodeTitle ? `EPISODE: ${episodeTitle}` : '',
      `CURRENT PAGE NUMBER: ${pageNumber}`,
      '',
      'CHARACTER DATABASE:',
      formatCharacterBible(characters),
      '',
      previousPagesContext ? `PREVIOUS STORY CONTEXT (prior pages/episodes):\n${previousPagesContext}` : '',
    ]
      .filter((line) => line !== undefined)
      .join('\n');

    let taskPrompt = '';
    switch (action) {
      case 'improve':
        taskPrompt = `TASK: Improve the writing quality, grammar, emotional pacing, dialogue sharpness, and paragraph organization of the CURRENT PAGE TEXT below. Write in natural, publication-grade ${language}. Preserve every plot event and character identity.\n\nCURRENT PAGE TEXT:\n${currentText || '(empty page)'}`;
        break;
      case 'continue':
        taskPrompt = `TASK: Seamlessly continue the story from the end of the current page (or previous page context if current page is empty). Write 2–4 vivid, dramatic manga/novel paragraphs in ${language} with natural dialogue and rising tension. Do NOT repeat text already written.\n\nCURRENT PAGE TEXT:\n${currentText || '(Start a new continuation from previous context.)'}`;
        break;
      case 'dialogue':
        taskPrompt = `TASK: Generate a sharp, character-authentic dramatic manga dialogue exchange in ${language} fitting this exact moment, using the established character voices and relationships.\n\nCURRENT PAGE TEXT:\n${currentText || '(No text yet — write an opening dialogue scene for this episode.)'}`;
        break;
      case 'scene':
        taskPrompt = `TASK: Write a rich, cinematic manga scene description in ${language} (setting, lighting, camera framing, motion, atmosphere, sound cues, character expressions) that brings the moment to life.\n\nCURRENT PAGE TEXT:\n${currentText || '(Describe the opening establishing panel of this episode.)'}`;
        break;
      case 'ideas':
        taskPrompt = `TASK: Suggest 5 concrete, unexpected plot twists or next-scene directions in ${language} tailored strictly to this story's characters, powers, and previous events. Present as a crisp numbered list.`;
        break;
      case 'titles':
        taskPrompt = `TASK: Suggest 6 compelling manga-style titles (3 story titles and 3 episode titles) in ${language} that fit this story's tone and characters. Present cleanly as a numbered list.`;
        break;
      case 'character':
        taskPrompt = `TASK: Develop a richer background story, secret motivation, flaw, and dramatic relationship arc in ${language} for the character described below, matching the world setting.\n\nCHARACTER NOTES:\n${currentText}`;
        break;
      default:
        taskPrompt = `TASK: Assist the author with the current page in ${language}.\n\nCURRENT PAGE TEXT:\n${currentText}`;
    }

    if (userInstruction.trim()) {
      taskPrompt += `\n\nAUTHOR'S EXTRA DIRECTION: ${userInstruction.trim()}`;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: `${contextBlock}\n\n${taskPrompt}`,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const output = interaction.output_text?.trim();
    if (!output) {
      res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
      return;
    }

    res.json({ result: output, model: 'gemini-helium' });
  } catch (err) {
    sendGeminiError(res, err, 'Failed to generate AI story assistance');
  }
});

interface TranslateRequest {
  text: string;
  sourceLanguage: string;
  targetLanguage: string;
  characters?: CharacterInput[];
  contextSummary?: string;
}

app.post('/api/ai/translate', async (req: Request, res: Response) => {
  if (!hasApiKey()) {
    res.status(503).json({
      error: 'Gemini API is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  try {
    const body = req.body as TranslateRequest;
    const {
      text = '',
      sourceLanguage = 'Bengali',
      targetLanguage = 'English',
      characters = [],
      contextSummary = '',
    } = body;

    if (!text.trim()) {
      res.status(400).json({ error: 'Text to translate cannot be empty.' });
      return;
    }

    const names = characters.map((c) => c.name).filter(Boolean);
    const systemInstruction = `You are a professional manga and anime literary translator translating from ${sourceLanguage} into ${targetLanguage}.
RULES:
1. Preserve exact paragraph structure, line breaks, and speaker formatting.
2. Preserve emotional tone, dramatic pacing, and idiomatic dialogue meaning rather than stiff word-for-word translation.
3. ${names.length ? `Strictly keep these character names recognizable and consistent (transliterate faithfully if script differs, never replace or invent names): ${names.join(', ')}.` : 'Keep all proper nouns and character names consistent.'}
4. Use proper Unicode script for ${targetLanguage}.
5. Return ONLY the translated text — no notes, explanations, or quotes wrapping the output.`;

    const input = contextSummary
      ? `STORY CONTEXT (for continuity only, do not translate):\n${contextSummary}\n\nTEXT TO TRANSLATE (${sourceLanguage} -> ${targetLanguage}):\n${text}`
      : text;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input,
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });

    const translated = interaction.output_text?.trim();
    if (!translated) {
      res.status(502).json({ error: 'Translation returned empty content.' });
      return;
    }

    res.json({ translatedText: translated, targetLanguage });
  } catch (err) {
    sendGeminiError(res, err, 'Failed to translate text');
  }
});

interface TtsRequest {
  text: string;
  languageCode?: string;
  voice?: string;
  style?: string;
}

const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

app.post('/api/ai/tts', async (req: Request, res: Response) => {
  if (!hasApiKey()) {
    res.status(503).json({
      error: 'Gemini API is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  try {
    const body = req.body as TtsRequest;
    const text = (body.text || '').trim().slice(0, 4500);
    if (!text) {
      res.status(400).json({ error: 'Narration text cannot be empty.' });
      return;
    }

    const voice = body.voice && ALLOWED_VOICES.has(body.voice) ? body.voice : 'Charon';
    const language = body.languageCode || 'bn-BD';
    const style = (body.style || 'Expressive, clear manga storyteller narration with dramatic pacing').slice(0, 200);

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text,
          annotations: [
            {
              type: 'speech_metadata',
              style,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language,
            voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'Voice narration engine did not return audio data.' });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      voice,
      languageCode: language,
    });
  } catch (err) {
    sendGeminiError(res, err, 'Failed to generate AI voice narration');
  }
});

app.post('/api/ai/transcribe', async (req: Request, res: Response) => {
  if (!hasApiKey()) {
    res.status(503).json({
      error: 'Gemini API is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  try {
    const { audioBase64, mimeType = 'audio/webm', languageHint = 'Bengali' } = req.body as {
      audioBase64?: string;
      mimeType?: string;
      languageHint?: string;
    };

    if (!audioBase64) {
      res.status(400).json({ error: 'Audio data is required for transcription.' });
      return;
    }

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: audioBase64,
          mime_type: mimeType,
        },
        {
          type: 'text',
          text: `Transcribe this spoken dictation accurately into clean editable text. Expected language hint: ${languageHint}. Return only the transcription.`,
        },
      ],
      store: false,
    });

    res.json({ transcript: interaction.output_text?.trim() || '' });
  } catch (err) {
    sendGeminiError(res, err, 'Failed to transcribe audio');
  }
});

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PORAN STORY AI server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
