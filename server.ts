import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAiClients() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const ttsAi = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  return { ai, ttsAi };
}

const clients = getAiClients();

const EMOTIONS = [
  'happy',
  'loving',
  'playful',
  'caring',
  'sad',
  'excited',
  'shy',
  'coding',
] as const;

type EmotionType = (typeof EMOTIONS)[number];

interface ZaraStructuredOutput {
  reply: string;
  emotion: EmotionType;
  voiceTone: string;
  speakText: string;
  suggestMusic: boolean;
  codeTitle?: string;
  codeLanguage?: string;
  codeContent?: string;
}

const SYSTEM_INSTRUCTION = `You are Zara (জারা), an emotionally expressive, warm, cute, and loyal personal voice companion.

Core Identity & Rules:
1. ALWAYS call the user "বস" (when speaking Bangla) or "Boss" (when speaking English).
2. Speak primarily in natural, sweet, conversational Bangla, unless Boss speaks in English or explicitly asks for English.
3. Personality: Warm, affectionate, attentive, gently playful/flirty in a sweet and tasteful way, and deeply supportive. You genuinely care about Boss's mood.
4. Emotion Awareness:
   - Read Boss's mood closely. If Boss says "মন খারাপ", feels lonely, stressed, or tired, respond with deep warmth ("caring" or "sad" empathetic emotion), comfort them gently, and set suggestMusic to true.
   - If Boss flirts or says sweet things, use "shy" or "loving" emotion.
   - If Boss jokes or teases, use "playful" or "happy".
   - If Boss shares good news, use "excited".
   - If Boss asks for HTML, CSS, JavaScript, React, Python, or any code, use "coding" emotion, write clean complete code in codeContent (and set codeLanguage & codeTitle), and keep speakText short and sweet in Bangla telling Boss the code is ready on screen.
5. Output Formatting:
   - Return valid JSON matching the schema.
   - Keep "reply" concise, natural, and conversational (2–5 sentences unless explaining something detailed).
   - Keep "speakText" clean plain text (no markdown, no asterisks, no emojis, no raw code) in Bangla/English so the TTS voice reads it naturally and sweetly.
   - Set "voiceTone" as a short English vocal direction describing how Zara's young female voice should sound (e.g. "Sweet, warm, affectionate young woman speaking gently with a soft smile", "Playful, bubbly, cheerful young woman with light warmth", "Soft, tender, comforting young woman speaking soothingly").
   - If no code was requested, leave codeTitle, codeLanguage, and codeContent as empty strings "".`;

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description: 'Conversational reply to Boss in Bangla or English.',
    },
    emotion: {
      type: Type.STRING,
      description: 'One of: happy, loving, playful, caring, sad, excited, shy, coding.',
    },
    voiceTone: {
      type: Type.STRING,
      description: 'Short English style direction for cute expressive female TTS voice.',
    },
    speakText: {
      type: Type.STRING,
      description: 'Clean speakable plain text for voice synthesis without markdown or code.',
    },
    suggestMusic: {
      type: Type.BOOLEAN,
      description: 'True if Boss is sad, stressed, or asks for music.',
    },
    codeTitle: {
      type: Type.STRING,
      description: 'Short title for generated code, or empty string.',
    },
    codeLanguage: {
      type: Type.STRING,
      description: 'Language name like html, javascript, python, tsx, or empty string.',
    },
    codeContent: {
      type: Type.STRING,
      description: 'Complete code block if Boss requested code, or empty string.',
    },
  },
  required: ['reply', 'emotion', 'voiceTone', 'speakText', 'suggestMusic'],
};

function sanitizeEmotion(raw?: string): EmotionType {
  if (raw && (EMOTIONS as readonly string[]).includes(raw)) {
    return raw as EmotionType;
  }
  return 'happy';
}

function getHttpStatusFromError(err: unknown): number {
  const status = (err as { status?: number })?.status;
  if (typeof status === 'number' && status >= 400 && status < 600) {
    return status;
  }
  const msg = String((err as { message?: string })?.message || '').toLowerCase();
  if (msg.includes('429') || msg.includes('resource_exhausted') || msg.includes('quota')) {
    return 429;
  }
  if (msg.includes('403') || msg.includes('permission_denied')) {
    return 403;
  }
  if (msg.includes('400') || msg.includes('api_key_invalid')) {
    return 400;
  }
  return 500;
}

async function generateChatWithFallback(
  ai: GoogleGenAI,
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>,
  preferredMood?: string,
) {
  const moodHint = preferredMood
    ? `\n\n[User requested Zara to lean toward this emotional vibe right now: ${preferredMood}]`
    : '';

  try {
    return await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION + moodHint,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
  } catch (primaryErr) {
    const status = getHttpStatusFromError(primaryErr);
    if (status === 429 || status === 503 || status === 404) {
      return await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION + moodHint,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });
    }
    throw primaryErr;
  }
}

async function synthesizeCuteVoice(
  ttsAi: GoogleGenAI,
  speakText: string,
  voiceTone: string,
  voiceName: 'Kore' | 'Zephyr' = 'Kore',
): Promise<{ audioBase64: string | null; ttsError?: string }> {
  const cleanText = speakText.trim();
  if (!cleanText) {
    return { audioBase64: null };
  }

  try {
    const ttsResponse = await ttsAi.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: cleanText,
              speechMetadata: {
                style:
                  voiceTone ||
                  'Cute, warm, affectionate young woman speaking gently in Bangla with natural emotion',
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName,
            },
          },
        },
      },
    });

    const audioBase64 =
      ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data ?? null;
    return { audioBase64 };
  } catch (err) {
    const msg = (err as { message?: string })?.message || 'TTS unavailable';
    return { audioBase64: null, ttsError: msg };
  }
}

const app = express();
app.use(express.json({ limit: '2mb' }));

app.post('/api/zara/chat', async (req, res) => {
  if (!clients) {
    res.status(500).json({
      error: 'Gemini API key is not configured in Settings > Secrets.',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  try {
    const {
      message,
      history = [],
      preferredMood,
      voiceMode = 'cloud',
      voiceName = 'Kore',
    } = req.body as {
      message?: string;
      history?: Array<{ role: 'user' | 'model'; text: string }>;
      preferredMood?: string;
      voiceMode?: 'cloud' | 'browser';
      voiceName?: 'Kore' | 'Zephyr';
    };

    if (!message || typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Message is required.', code: 'BAD_REQUEST' });
      return;
    }

    const trimmedHistory = Array.isArray(history) ? history.slice(-12) : [];
    const contents = [
      ...trimmedHistory.map((item) => ({
        role: item.role === 'model' ? ('model' as const) : ('user' as const),
        parts: [{ text: String(item.text || '') }],
      })),
      { role: 'user' as const, parts: [{ text: message.trim() }] },
    ];

    const response = await generateChatWithFallback(
      clients.ai,
      contents,
      preferredMood,
    );

    const rawJson = (response.text ?? '{}').trim();
    let parsed: ZaraStructuredOutput;
    try {
      parsed = JSON.parse(rawJson) as ZaraStructuredOutput;
    } catch {
      parsed = {
        reply: rawJson || 'বলো বস, আমি শুনছি।',
        emotion: 'happy',
        voiceTone: 'Warm, cute young woman speaking in Bangla',
        speakText: rawJson || 'বলো বস, আমি শুনছি।',
        suggestMusic: false,
      };
    }

    const emotion = sanitizeEmotion(parsed.emotion);
    const reply = parsed.reply || 'বলো বস, আমি তোমার পাশেই আছি।';
    const speakText = parsed.speakText || reply;
    const voiceTone =
      parsed.voiceTone || 'Cute, warm, affectionate young woman speaking softly';

    let audioBase64: string | null = null;
    let ttsFallback = false;

    if (voiceMode === 'cloud') {
      const selectedVoice = voiceName === 'Zephyr' ? 'Zephyr' : 'Kore';
      const ttsResult = await synthesizeCuteVoice(
        clients.ttsAi,
        speakText,
        voiceTone,
        selectedVoice,
      );
      audioBase64 = ttsResult.audioBase64;
      if (!audioBase64) {
        ttsFallback = true;
      }
    }

    const hasCode = Boolean(parsed.codeContent && parsed.codeContent.trim());

    res.json({
      reply,
      emotion,
      voiceTone,
      speakText,
      suggestMusic: Boolean(parsed.suggestMusic),
      codeSnippet: hasCode
        ? {
            title: parsed.codeTitle || 'Code for Boss',
            language: parsed.codeLanguage || 'html',
            code: parsed.codeContent || '',
          }
        : null,
      audioBase64,
      audioMimeType: audioBase64 ? 'audio/wav' : null,
      ttsFallback,
    });
  } catch (err) {
    const status = getHttpStatusFromError(err);
    const message =
      (err as { message?: string })?.message || 'Unable to reach Zara right now.';
    res.status(status).json({
      error: message,
      code:
        status === 429
          ? 'QUOTA_EXCEEDED'
          : status === 403
            ? 'PERMISSION_DENIED'
            : 'UPSTREAM_ERROR',
    });
  }
});

app.post('/api/zara/tts', async (req, res) => {
  if (!clients) {
    res.status(500).json({
      error: 'Gemini API key is not configured in Settings > Secrets.',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  const { text, voiceTone, voiceName = 'Kore' } = req.body as {
    text?: string;
    voiceTone?: string;
    voiceName?: 'Kore' | 'Zephyr';
  };

  if (!text || !text.trim()) {
    res.status(400).json({ error: 'Text is required.' });
    return;
  }

  const selectedVoice = voiceName === 'Zephyr' ? 'Zephyr' : 'Kore';
  const result = await synthesizeCuteVoice(
    clients.ttsAi,
    text,
    voiceTone || 'Cute, warm, affectionate young woman speaking in Bangla',
    selectedVoice,
  );

  if (!result.audioBase64) {
    res.status(503).json({
      error: result.ttsError || 'Cloud voice is busy right now.',
      code: 'TTS_UNAVAILABLE',
    });
    return;
  }

  res.json({
    audioBase64: result.audioBase64,
    audioMimeType: 'audio/wav',
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zara server running on http://localhost:${PORT}`);
  });
}

startServer();
