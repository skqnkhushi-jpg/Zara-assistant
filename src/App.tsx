import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Mic,
  MicOff,
  Music,
  Pause,
  Play,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import ZaraAvatar, { EMOTION_META } from './components/ZaraAvatar';
import CodeCard from './components/CodeCard';
import type {
  ChatMessage,
  VoiceMode,
  VoicePreset,
  ZaraApiResponse,
  ZaraEmotion,
} from './types/zara';
import {
  ComfortMusicPlayer,
  playWavBase64WithLipSync,
  speakWithCuteBrowserVoice,
  stopZaraSpeech,
} from './utils/voiceEngine';

type SectionTab = 'studio' | 'moods' | 'codelab';

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionResultEvent {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
    };
  };
}

const STARTER_PROMPTS: Array<{ label: string; prompt: string }> = [
  {
    label: 'মন খারাপ, কথা বলো',
    prompt: 'জারা, আজ মনটা একটু খারাপ লাগছে বস, আমার সাথে একটু কথা বলো।',
  },
  {
    label: 'HTML প্রোফাইল কার্ড',
    prompt: 'বসের জন্য আধুনিক ডিজাইনের একটা সুন্দর HTML প্রোফাইল কার্ড তৈরি করে দাও।',
  },
  {
    label: 'মিষ্টি গল্প শোনাও',
    prompt: 'জারা, অবসর সময়ে শোনার জন্য ছোট্ট আর মিষ্টি একটা গল্প বলো তো।',
  },
  {
    label: 'তুমি কেমন আছো?',
    prompt: 'হ্যালো জারা, আজকে তোমার মুড কেমন? আমাকে একটু আদর করে ডাকো তো!',
  },
];

const MOOD_CHOICES: Array<{ id: ZaraEmotion; label: string }> = [
  { id: 'happy', label: 'Happy' },
  { id: 'loving', label: 'Loving' },
  { id: 'playful', label: 'Playful' },
  { id: 'caring', label: 'Caring' },
  { id: 'shy', label: 'Shy' },
  { id: 'excited', label: 'Excited' },
  { id: 'coding', label: 'Coding' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<SectionTab>('studio');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [emotion, setEmotion] = useState<ZaraEmotion>('happy');
  const [preferredMood, setPreferredMood] = useState<ZaraEmotion | undefined>(undefined);
  const [isListening, setIsListening] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [speechLevel, setSpeechLevel] = useState(0);

  const [voiceMode, setVoiceMode] = useState<VoiceMode>('cloud');
  const [voicePreset, setVoicePreset] = useState<VoicePreset>('Kore');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [micLang, setMicLang] = useState<'bn-BD' | 'en-US'>('bn-BD');

  const [isPlayingMusic, setIsPlayingMusic] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    lastPrompt?: string;
  } | null>(null);
  const [micSupported, setMicSupported] = useState(true);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const musicPlayerRef = useRef<ComfortMusicPlayer | null>(null);
  const sendMessageRef = useRef<(textOverride?: string) => void>(() => {});

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  useEffect(() => {
    musicPlayerRef.current = new ComfortMusicPlayer();
    return () => {
      musicPlayerRef.current?.stop();
      stopZaraSpeech();
    };
  }, []);

  useEffect(() => {
    if (isPlayingMusic) {
      musicPlayerRef.current?.start();
    } else {
      musicPlayerRef.current?.stop();
    }
  }, [isPlayingMusic]);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setMicSupported(false);
      return;
    }

    const rec = new SpeechRec();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = micLang;

    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      setIsListening(false);
      if (transcript.trim()) {
        sendMessageRef.current(transcript.trim());
      }
    };

    rec.onerror = () => {
      setIsListening(false);
    };

    rec.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = rec;

    return () => {
      try {
        rec.stop();
      } catch {
        // ignore cleanup stop errors
      }
    };
  }, [micLang]);

  const speakMessage = useCallback(
    async (msg: ChatMessage, forceCloudFetch = false) => {
      const textToRead = msg.speakText || msg.content;
      const msgEmotion = msg.emotion || 'happy';

      if (speakingMessageId === msg.id && isSpeaking) {
        stopZaraSpeech(
          (lvl) => setSpeechLevel(lvl),
          () => {
            setIsSpeaking(false);
            setSpeakingMessageId(null);
          },
        );
        return;
      }

      const callbacks = {
        onStart: () => {
          setIsSpeaking(true);
          setSpeakingMessageId(msg.id);
        },
        onLevel: (lvl: number) => setSpeechLevel(lvl),
        onEnd: () => {
          setIsSpeaking(false);
          setSpeakingMessageId(null);
          setSpeechLevel(0);
        },
      };

      if (msg.audioBase64 && voiceMode === 'cloud') {
        const played = await playWavBase64WithLipSync(
          msg.audioBase64,
          msg.audioMimeType || 'audio/wav',
          callbacks,
        );
        if (played) return;
      }

      if (forceCloudFetch && voiceMode === 'cloud') {
        try {
          const res = await fetch('/api/zara/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: textToRead,
              voiceTone: msg.voiceTone,
              voiceName: voicePreset,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              audioBase64?: string;
              audioMimeType?: string;
            };
            if (data.audioBase64) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === msg.id
                    ? {
                        ...m,
                        audioBase64: data.audioBase64,
                        audioMimeType: data.audioMimeType || 'audio/wav',
                      }
                    : m,
                ),
              );
              const played = await playWavBase64WithLipSync(
                data.audioBase64,
                data.audioMimeType || 'audio/wav',
                callbacks,
              );
              if (played) return;
            }
          }
        } catch {
          // fall back seamlessly to browser cute voice
        }
      }

      speakWithCuteBrowserVoice(textToRead, msgEmotion, callbacks);
    },
    [isSpeaking, speakingMessageId, voiceMode, voicePreset],
  );

  const handleSendMessage = useCallback(
    async (textOverride?: string) => {
      const promptText = (textOverride ?? input).trim();
      if (!promptText || isThinking) return;

      setErrorBanner(null);
      if (!textOverride) {
        setInput('');
      }

      stopZaraSpeech(
        (lvl) => setSpeechLevel(lvl),
        () => {
          setIsSpeaking(false);
          setSpeakingMessageId(null);
        },
      );

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: promptText,
        createdAt: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };

      const historyPayload = messages.map((m) => ({
        role: m.role === 'user' ? ('user' as const) : ('model' as const),
        text: m.content,
      }));

      setMessages((prev) => [...prev, userMsg]);
      setIsThinking(true);

      try {
        const res = await fetch('/api/zara/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: promptText,
            history: historyPayload,
            preferredMood,
            voiceMode,
            voiceName: voicePreset,
          }),
        });

        const data = (await res.json()) as ZaraApiResponse & {
          error?: string;
          code?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || `Request failed (${res.status})`);
        }

        const assistantMsg: ChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply,
          speakText: data.speakText,
          voiceTone: data.voiceTone,
          emotion: data.emotion,
          codeSnippet: data.codeSnippet,
          audioBase64: data.audioBase64,
          audioMimeType: data.audioMimeType,
          createdAt: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        };

        setEmotion(data.emotion);
        setMessages((prev) => [...prev, assistantMsg]);

        if (data.suggestMusic) {
          setIsPlayingMusic(true);
        }

        if (autoSpeak) {
          if (data.audioBase64 && voiceMode === 'cloud') {
            await playWavBase64WithLipSync(
              data.audioBase64,
              data.audioMimeType || 'audio/wav',
              {
                onStart: () => {
                  setIsSpeaking(true);
                  setSpeakingMessageId(assistantMsg.id);
                },
                onLevel: (lvl) => setSpeechLevel(lvl),
                onEnd: () => {
                  setIsSpeaking(false);
                  setSpeakingMessageId(null);
                  setSpeechLevel(0);
                },
              },
            );
          } else {
            speakWithCuteBrowserVoice(
              data.speakText || data.reply,
              data.emotion,
              {
                onStart: () => {
                  setIsSpeaking(true);
                  setSpeakingMessageId(assistantMsg.id);
                },
                onLevel: (lvl) => setSpeechLevel(lvl),
                onEnd: () => {
                  setIsSpeaking(false);
                  setSpeakingMessageId(null);
                  setSpeechLevel(0);
                },
              },
            );
          }
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to reach Zara right now. Please try again.';
        setErrorBanner({ message: msg, lastPrompt: promptText });
      } finally {
        setIsThinking(false);
      }
    },
    [autoSpeak, input, isThinking, messages, preferredMood, voiceMode, voicePreset],
  );

  useEffect(() => {
    sendMessageRef.current = handleSendMessage;
  }, [handleSendMessage]);

  const toggleListening = () => {
    if (!recognitionRef.current) return;

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    stopZaraSpeech(
      (lvl) => setSpeechLevel(lvl),
      () => {
        setIsSpeaking(false);
        setSpeakingMessageId(null);
      },
    );

    try {
      setIsListening(true);
      recognitionRef.current.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleClearChat = () => {
    stopZaraSpeech(
      (lvl) => setSpeechLevel(lvl),
      () => {
        setIsSpeaking(false);
        setSpeakingMessageId(null);
      },
    );
    setMessages([]);
    setIsPlayingMusic(false);
    setErrorBanner(null);
    setEmotion('happy');
    setPreferredMood(undefined);
  };

  const handleSelectMood = (moodId: ZaraEmotion) => {
    setEmotion(moodId);
    setPreferredMood(moodId);
  };

  const emotionInfo = EMOTION_META[emotion];
  const visibleMessages =
    activeTab === 'codelab'
      ? messages.filter((m) => m.codeSnippet || m.role === 'user')
      : messages;

  return (
    <div className="min-h-screen bg-[#0E0D11] text-[#F7F3EE] flex flex-col">
      {/* Three-Zone Top Bar */}
      <header className="sticky top-0 z-40 h-14 border-b border-white/8 bg-[#0E0D11]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('studio');
            }}
            className="font-display text-2xl font-semibold tracking-tight text-[#F7F3EE] whitespace-nowrap shrink-0"
          >
            Zara
          </a>

          <nav
            aria-label="Workspace views"
            className="flex items-center gap-6 text-sm font-medium"
          >
            {(
              [
                { id: 'studio', label: 'Companion' },
                { id: 'moods', label: 'Emotions' },
                { id: 'codelab', label: 'Code Lab' },
              ] as const
            ).map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#FB7185] ${
                    isActive
                      ? 'border-[#FB7185] text-[#F7F3EE]'
                      : 'border-transparent text-[#A9A09A] hover:text-[#F7F3EE]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handleClearChat}
            className="min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium bg-[#1B1822] hover:bg-[#25212E] border border-white/10 text-[#F7F3EE] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#FB7185]"
          >
            New Chat
          </button>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 lg:py-8 flex flex-col lg:flex-row gap-8 lg:items-start">
        {/* Left Emotional Presence Stage */}
        <aside className="w-full lg:w-[390px] xl:w-[420px] shrink-0 rounded-2xl bg-[#16141B] border border-white/8 p-6 flex flex-col items-center">
          <ZaraAvatar
            emotion={emotion}
            isListening={isListening}
            isSpeaking={isSpeaking}
            isThinking={isThinking}
            speechLevel={speechLevel}
          />

          {/* Clean Unboxed Emotion Readout */}
          <div className="mt-5 text-center space-y-1">
            <div className="flex items-center justify-center gap-2 text-xs font-medium text-[#BFB6AE]">
              <span style={{ color: emotionInfo.accent }}>{emotionInfo.label}</span>
              <span aria-hidden="true">·</span>
              <span>
                {isThinking
                  ? 'Thinking for Boss'
                  : isListening
                    ? 'Listening closely'
                    : isSpeaking
                      ? 'Speaking to Boss'
                      : 'Ready for Boss'}
              </span>
            </div>
            <p className="text-sm text-[#F7F3EE]/90 font-medium">
              {emotionInfo.bangla}
            </p>
          </div>

          {/* Live Voice Waveform Bars */}
          <div
            className="mt-4 h-7 flex items-center justify-center gap-1.5"
            aria-hidden="true"
          >
            {[0.45, 0.75, 1, 0.85, 0.65, 0.9, 0.5].map((weight, idx) => {
              const activeLevel = isSpeaking
                ? Math.max(0.22, speechLevel * weight)
                : isListening
                  ? 0.35 + ((idx % 3) * 0.18)
                  : 0.14;
              return (
                <motion.span
                  key={idx}
                  className="w-1 rounded-full"
                  style={{ backgroundColor: emotionInfo.accent }}
                  animate={{
                    scaleY: activeLevel,
                    opacity: isSpeaking || isListening ? 0.95 : 0.25,
                  }}
                  transition={{ duration: 0.1 }}
                >
                  <span className="block h-6 w-1" />
                </motion.span>
              );
            })}
          </div>

          <div className="w-full h-px bg-white/8 my-5" />

          {/* Voice Engine Controls */}
          <div className="w-full space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#A9A09A]">Voice Engine</span>
              <button
                type="button"
                onClick={() => setAutoSpeak((v) => !v)}
                className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium bg-[#1F1C26] hover:bg-[#282430] text-[#E5DDD5] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                {autoSpeak ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-[#FB7185]" />
                    <span>Auto Voice On</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-[#A9A09A]" />
                    <span>Muted</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0E0D11] border border-white/6">
              <button
                type="button"
                onClick={() => setVoiceMode('cloud')}
                className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  voiceMode === 'cloud'
                    ? 'bg-[#25212E] text-[#F7F3EE]'
                    : 'text-[#A9A09A] hover:text-[#F7F3EE]'
                }`}
              >
                Cute AI Voice
              </button>
              <button
                type="button"
                onClick={() => setVoiceMode('browser')}
                className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  voiceMode === 'browser'
                    ? 'bg-[#25212E] text-[#F7F3EE]'
                    : 'text-[#A9A09A] hover:text-[#F7F3EE]'
                }`}
              >
                Unlimited Free
              </button>
            </div>

            {voiceMode === 'cloud' && (
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0E0D11] border border-white/6">
                <button
                  type="button"
                  onClick={() => setVoicePreset('Kore')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    voicePreset === 'Kore'
                      ? 'bg-[#FB7185]/18 text-[#FDA4AF]'
                      : 'text-[#A9A09A] hover:text-[#F7F3EE]'
                  }`}
                >
                  Kore · Sweet
                </button>
                <button
                  type="button"
                  onClick={() => setVoicePreset('Zephyr')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    voicePreset === 'Zephyr'
                      ? 'bg-[#FB7185]/18 text-[#FDA4AF]'
                      : 'text-[#A9A09A] hover:text-[#F7F3EE]'
                  }`}
                >
                  Zephyr · Bubbly
                </button>
              </div>
            )}

            {/* Emotion Selector (always visible on Emotions tab or desktop) */}
            <div
              className={`${activeTab === 'moods' ? 'block' : 'hidden lg:block'} pt-2 border-t border-white/8`}
            >
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-medium text-[#A9A09A]">
                  Zara Mood Tone
                </span>
                {preferredMood && (
                  <button
                    type="button"
                    onClick={() => setPreferredMood(undefined)}
                    className="text-xs text-[#FB7185] hover:underline"
                  >
                    Auto
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MOOD_CHOICES.map((m) => {
                  const selected = emotion === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSelectMood(m.id)}
                      className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        selected
                          ? 'bg-[#FB7185] text-[#140B10]'
                          : 'bg-[#1F1C26] text-[#D1C8C0] hover:bg-[#2A2633]'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Built-in Comfort Melody Control */}
            <div className="pt-2 border-t border-white/8 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[#1F1C26] flex items-center justify-center shrink-0">
                  <Music className="w-4 h-4 text-[#FB7185]" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#F7F3EE] truncate">
                    Comfort Melody
                  </p>
                  <p className="text-[11px] text-[#A9A09A] truncate">
                    Soft chords for Boss
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPlayingMusic((v) => !v)}
                className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium bg-[#1F1C26] hover:bg-[#2A2633] border border-white/8 text-[#F7F3EE] flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {isPlayingMusic ? (
                  <>
                    <Pause className="w-3.5 h-3.5 text-[#FB7185]" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 text-[#FB7185]" />
                    <span>Play</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </aside>

        {/* Right Conversation & Code Workspace */}
        <section className="flex-1 min-w-0 w-full flex flex-col min-h-[540px] lg:h-[calc(100vh-112px)] rounded-2xl bg-[#16141B] border border-white/8 overflow-hidden">
          {/* Conversation Scroll Area */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-6 scrollbar-thin">
            {visibleMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-8 px-2">
                <h1 className="font-display text-2xl sm:text-4xl font-medium text-[#F7F3EE] max-w-xl text-balance leading-snug">
                  বলো বস, আজ তোমার মন কেমন আছে?
                </h1>
                <p className="mt-3 text-sm sm:text-base text-[#A9A09A] max-w-lg leading-relaxed">
                  আমি জারা। তোমার সাথে গল্প করতে, মন খারাপ হলে পাশে থাকতে, কিংবা তোমার জন্য কোড লিখতে সবসময় প্রস্তুত।
                </p>

                <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-xl">
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => handleSendMessage(item.prompt)}
                      className="min-h-[48px] px-4 py-3 rounded-xl bg-[#1F1C26] hover:bg-[#292533] border border-white/8 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#FB7185]"
                    >
                      <span className="block text-sm font-medium text-[#F7F3EE]">
                        {item.label}
                      </span>
                      <span className="block text-xs text-[#A9A09A] mt-0.5 truncate">
                        {item.prompt}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {visibleMessages.map((msg) => {
                  const isZara = msg.role === 'assistant';
                  const msgEmotion = msg.emotion ? EMOTION_META[msg.emotion] : null;
                  const isThisSpeaking = speakingMessageId === msg.id && isSpeaking;

                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18 }}
                      className={`flex ${isZara ? 'justify-start' : 'justify-end'}`}
                    >
                      <div
                        className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3.5 border ${
                          isZara
                            ? 'bg-[#1D1A24] border-white/8 text-[#F7F3EE]'
                            : 'bg-[#2A2230] border-white/10 text-[#F7F3EE]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-4 mb-1.5 text-xs text-[#A9A09A]">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#E5DDD5]">
                              {isZara ? 'Zara' : 'Boss'}
                            </span>
                            {isZara && msgEmotion && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span style={{ color: msgEmotion.accent }}>
                                  {msgEmotion.label}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>{msg.createdAt}</span>
                          </div>

                          {isZara && (
                            <button
                              type="button"
                              onClick={() => speakMessage(msg, true)}
                              className="min-h-[32px] px-2.5 py-1 rounded-md hover:bg-white/8 text-xs font-medium text-[#E5DDD5] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                            >
                              {isThisSpeaking ? (
                                <>
                                  <Square className="w-3 h-3 text-[#FB7185]" />
                                  <span>Stop</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="w-3.5 h-3.5 text-[#FB7185]" />
                                  <span>Listen</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        <p className="text-[15px] leading-relaxed whitespace-pre-wrap text-[#F7F3EE]">
                          {msg.content}
                        </p>

                        {msg.codeSnippet && <CodeCard snippet={msg.codeSnippet} />}
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            )}

            {isThinking && (
              <div className="flex justify-start">
                <div className="rounded-2xl px-4 py-3 bg-[#1D1A24] border border-white/8 text-xs text-[#BFB6AE]">
                  Zara is thinking for Boss...
                </div>
              </div>
            )}

            {errorBanner && (
              <div className="rounded-xl border border-[#FB7185]/35 bg-[#2A1820] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs sm:text-sm text-[#FECDD3]">
                  <span className="font-medium">Zara couldn't reach Gemini: </span>
                  <span>{errorBanner.message}</span>
                </div>
                {errorBanner.lastPrompt && (
                  <button
                    type="button"
                    onClick={() => handleSendMessage(errorBanner.lastPrompt)}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium bg-[#FB7185] text-[#140B10] flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Bottom Composer (Thumb Zone Friendly) */}
          <div className="border-t border-white/8 bg-[#131118] px-4 sm:px-5 py-3.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="flex items-center gap-2.5"
            >
              {micSupported && (
                <button
                  type="button"
                  onClick={toggleListening}
                  aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                  className={`min-h-[46px] min-w-[46px] rounded-xl flex items-center justify-center transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#FB7185] ${
                    isListening
                      ? 'bg-[#FB7185] text-[#140B10]'
                      : 'bg-[#1F1C26] hover:bg-[#2A2633] text-[#F7F3EE] border border-white/8'
                  }`}
                >
                  {isListening ? (
                    <MicOff className="w-5 h-5" />
                  ) : (
                    <Mic className="w-5 h-5" />
                  )}
                </button>
              )}

              {micSupported && (
                <button
                  type="button"
                  onClick={() =>
                    setMicLang((prev) => (prev === 'bn-BD' ? 'en-US' : 'bn-BD'))
                  }
                  className="min-h-[46px] px-2.5 rounded-xl bg-[#1F1C26] hover:bg-[#2A2633] border border-white/8 text-xs font-mono text-[#D1C8C0] whitespace-nowrap shrink-0"
                  title="Switch microphone language"
                >
                  {micLang === 'bn-BD' ? 'BN' : 'EN'}
                </button>
              )}

              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="বলো বস, কী জানতে চাও..."
                className="flex-1 min-w-0 min-h-[46px] px-4 rounded-xl bg-[#1F1C26] border border-white/8 text-sm text-[#F7F3EE] placeholder:text-[#8E8580] focus:outline-none focus:border-[#FB7185] transition-colors"
              />

              <button
                type="submit"
                disabled={isThinking || !input.trim()}
                className="min-h-[46px] px-4 sm:px-5 rounded-xl bg-[#FB7185] hover:bg-[#F43F5E] disabled:opacity-45 disabled:hover:bg-[#FB7185] text-[#140B10] font-semibold text-sm flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-white"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
