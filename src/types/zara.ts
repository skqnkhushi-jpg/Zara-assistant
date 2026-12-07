export type ZaraEmotion =
  | 'happy'
  | 'loving'
  | 'playful'
  | 'caring'
  | 'sad'
  | 'excited'
  | 'shy'
  | 'coding';

export type VoiceMode = 'cloud' | 'browser';
export type VoicePreset = 'Kore' | 'Zephyr';

export interface CodeSnippet {
  title: string;
  language: string;
  code: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  speakText?: string;
  voiceTone?: string;
  emotion?: ZaraEmotion;
  codeSnippet?: CodeSnippet | null;
  audioBase64?: string | null;
  audioMimeType?: string | null;
  createdAt: string;
}

export interface ZaraApiResponse {
  reply: string;
  emotion: ZaraEmotion;
  voiceTone: string;
  speakText: string;
  suggestMusic: boolean;
  codeSnippet: CodeSnippet | null;
  audioBase64: string | null;
  audioMimeType: string | null;
  ttsFallback?: boolean;
}
