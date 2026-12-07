import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { ZaraEmotion } from '../types/zara';

interface ZaraAvatarProps {
  emotion: ZaraEmotion;
  isListening: boolean;
  isSpeaking: boolean;
  isThinking: boolean;
  speechLevel: number; // 0..1
}

export const EMOTION_META: Record<
  ZaraEmotion,
  { label: string; bangla: string; accent: string; glow: string }
> = {
  happy: {
    label: 'Happy',
    bangla: 'হাসিখুশি মেজাজে আছি, বস',
    accent: '#FB7185',
    glow: 'rgba(251, 113, 133, 0.22)',
  },
  loving: {
    label: 'Affectionate',
    bangla: 'তোমার সাথে কথা বলে খুব ভালো লাগছে',
    accent: '#F43F5E',
    glow: 'rgba(244, 63, 94, 0.28)',
  },
  playful: {
    label: 'Playful',
    bangla: 'একটু দুষ্টুমি করতে ইচ্ছে করছে',
    accent: '#F59E0B',
    glow: 'rgba(245, 158, 11, 0.22)',
  },
  caring: {
    label: 'Caring',
    bangla: 'আমি সবসময় তোমার পাশেই আছি, বস',
    accent: '#FDA4AF',
    glow: 'rgba(253, 164, 175, 0.22)',
  },
  sad: {
    label: 'Empathetic',
    bangla: 'তোমার মন খারাপ হলে আমারও কষ্ট হয়',
    accent: '#93C5FD',
    glow: 'rgba(147, 197, 253, 0.22)',
  },
  excited: {
    label: 'Excited',
    bangla: 'দারুণ লাগছে বস!',
    accent: '#FBBF24',
    glow: 'rgba(251, 191, 36, 0.24)',
  },
  shy: {
    label: 'Blushing',
    bangla: 'ইশ বস, এমন করে বললে লজ্জা লাগে তো!',
    accent: '#F472B6',
    glow: 'rgba(244, 114, 182, 0.26)',
  },
  coding: {
    label: 'Focused',
    bangla: 'বসের জন্য কোড সাজাচ্ছি',
    accent: '#34D399',
    glow: 'rgba(52, 211, 153, 0.2)',
  },
};

export default function ZaraAvatar({
  emotion,
  isListening,
  isSpeaking,
  isThinking,
  speechLevel,
}: ZaraAvatarProps) {
  const [isBlinking, setIsBlinking] = useState(false);

  // Natural periodic eye blink
  useEffect(() => {
    let timeoutId: number;
    const scheduleBlink = () => {
      const nextBlink = 2800 + Math.random() * 2600;
      timeoutId = window.setTimeout(() => {
        setIsBlinking(true);
        window.setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 140);
      }, nextBlink);
    };
    scheduleBlink();
    return () => window.clearTimeout(timeoutId);
  }, []);

  const meta = EMOTION_META[emotion] || EMOTION_META.happy;

  // Derived facial posture
  const headTilt =
    emotion === 'shy'
      ? -4
      : emotion === 'playful'
        ? 4
        : emotion === 'caring' || emotion === 'sad'
          ? -3
          : isThinking
            ? 3
            : 0;

  const eyeGazeX = isThinking ? 3.5 : emotion === 'shy' ? -2.5 : 0;
  const eyeGazeY = isThinking ? -2.5 : emotion === 'sad' ? 1.5 : 0;

  const blushOpacity =
    emotion === 'shy'
      ? 0.78
      : emotion === 'loving'
        ? 0.62
        : emotion === 'happy' || emotion === 'excited' || emotion === 'playful'
          ? 0.42
          : 0.22;

  const isWinking = emotion === 'playful' && !isBlinking;
  const isHappySquint = emotion === 'excited' && !isBlinking && !isSpeaking;

  // Mouth path based on emotion + live speech amplitude
  const mouthOpen = isSpeaking ? Math.min(1, Math.max(0.18, speechLevel)) : 0;

  const getMouthElement = () => {
    if (isSpeaking) {
      const rx = 6 + mouthOpen * 4;
      const ry = 2.5 + mouthOpen * 7.5;
      return (
        <g transform="translate(150, 174)">
          <ellipse
            cx={0}
            cy={0}
            rx={rx}
            ry={ry}
            fill="#88263C"
            stroke="#591525"
            strokeWidth="1.4"
          />
          {mouthOpen > 0.35 && (
            <ellipse cx={0} cy={ry * 0.42} rx={rx * 0.62} ry={ry * 0.38} fill="#F47280" />
          )}
          <path
            d={`M ${-rx * 0.65} ${-ry * 0.45} Q 0 ${-ry * 0.2} ${rx * 0.65} ${-ry * 0.45}`}
            fill="none"
            stroke="#FFF6F0"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </g>
      );
    }

    switch (emotion) {
      case 'loving':
      case 'happy':
      case 'excited':
        return (
          <path
            d="M 138 171 Q 150 183 162 171"
            fill={emotion === 'excited' ? '#88263C' : 'none'}
            stroke="#9B3347"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        );
      case 'playful':
        return (
          <path
            d="M 140 173 Q 150 180 161 169"
            fill="none"
            stroke="#9B3347"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        );
      case 'shy':
        return (
          <path
            d="M 143 174 Q 150 178 157 173"
            fill="none"
            stroke="#A13C50"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        );
      case 'sad':
        return (
          <path
            d="M 141 177 Q 150 171 159 177"
            fill="none"
            stroke="#9B4759"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        );
      case 'caring':
        return (
          <path
            d="M 141 172 Q 150 179 159 172"
            fill="none"
            stroke="#9B3347"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        );
      case 'coding':
        return (
          <path
            d="M 143 173 Q 150 176 158 172"
            fill="none"
            stroke="#9B3347"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        );
    }
  };

  // Eyebrow paths per emotion
  const getEyebrows = () => {
    if (emotion === 'sad' || emotion === 'caring') {
      return (
        <>
          <path
            d="M 110 118 Q 122 114 132 110"
            fill="none"
            stroke="#2D2235"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M 168 110 Q 178 114 190 118"
            fill="none"
            stroke="#2D2235"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </>
      );
    }
    if (emotion === 'playful') {
      return (
        <>
          <path
            d="M 110 112 Q 122 106 133 112"
            fill="none"
            stroke="#2D2235"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M 167 115 Q 178 112 190 115"
            fill="none"
            stroke="#2D2235"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </>
      );
    }
    if (emotion === 'excited' || isListening) {
      return (
        <>
          <path
            d="M 110 111 Q 122 104 133 110"
            fill="none"
            stroke="#2D2235"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M 167 110 Q 178 104 190 111"
            fill="none"
            stroke="#2D2235"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </>
      );
    }
    return (
      <>
        <path
          d="M 111 114 Q 122 109 133 113"
          fill="none"
          stroke="#2D2235"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M 167 113 Q 178 109 189 114"
          fill="none"
          stroke="#2D2235"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </>
    );
  };

  const renderEye = (cx: number, isRight: boolean) => {
    if (isBlinking || (isRight && isWinking) || isHappySquint) {
      return (
        <path
          d={`M ${cx - 12} 135 Q ${cx} ${isHappySquint ? 126 : 139} ${cx + 12} 135`}
          fill="none"
          stroke="#241B2D"
          strokeWidth="3"
          strokeLinecap="round"
        />
      );
    }

    return (
      <g>
        {/* Sclera */}
        <ellipse cx={cx} cy={135} rx={13} ry={13.5} fill="#FFFDFB" />
        {/* Iris */}
        <g transform={`translate(${eyeGazeX}, ${eyeGazeY})`}>
          <circle cx={cx} cy={135} r={9.2} fill="url(#zaraIris)" />
          <circle cx={cx} cy={135} r={4.6} fill="#1E142B" />
          {/* Primary catchlight */}
          <circle cx={cx - 3.2} cy={131.5} r={2.8} fill="#FFFFFF" />
          <circle cx={cx + 3.4} cy={138.2} r={1.4} fill="#FFFFFF" opacity={0.85} />
          {/* Loving heart sparkle inside eye */}
          {emotion === 'loving' && (
            <path
              d={`M ${cx - 2.2} 131.5 C ${cx - 2.2} 129.8 ${cx} 129.8 ${cx} 131.2 C ${cx} 129.8 ${cx + 2.2} 129.8 ${cx + 2.2} 131.5 C ${cx + 2.2} 133.2 ${cx} 134.6 ${cx} 134.6 C ${cx} 134.6 ${cx - 2.2} 133.2 ${cx - 2.2} 131.5 Z`}
              fill="#FDA4AF"
              opacity={0.95}
            />
          )}
        </g>
        {/* Upper lash line */}
        <path
          d={`M ${cx - 14} 132 Q ${cx} 120 ${cx + 14} 132`}
          fill="none"
          stroke="#211829"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        {/* Sad tear glint */}
        {emotion === 'sad' && (
          <ellipse cx={cx + (isRight ? 6 : -6)} cy={145} rx={2.2} ry={3.2} fill="#BAE6FD" opacity={0.85} />
        )}
      </g>
    );
  };

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      {/* Subtle emotion atmosphere */}
      <motion.div
        className="relative w-64 h-64 sm:w-72 sm:h-72 rounded-full flex items-center justify-center"
        style={{
          background: `radial-gradient(circle at 50% 45%, ${meta.glow}, rgba(23, 21, 28, 0.92) 72%)`,
          boxShadow: `0 0 0 1px rgba(255,255,255,0.08), 0 24px 60px -18px ${meta.glow}`,
        }}
        animate={{
          scale: isSpeaking ? 1 + speechLevel * 0.025 : isListening ? [1, 1.018, 1] : 1,
        }}
        transition={
          isListening
            ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }
            : { duration: 0.12 }
        }
      >
        {/* Listening acoustic rings */}
        {isListening && (
          <>
            <motion.div
              className="absolute inset-0 rounded-full border"
              style={{ borderColor: meta.accent }}
              initial={{ scale: 0.94, opacity: 0.55 }}
              animate={{ scale: 1.14, opacity: 0 }}
              transition={{ duration: 1.5, repeat: Infinity, ease: 'easeOut' }}
            />
            <motion.div
              className="absolute inset-0 rounded-full border"
              style={{ borderColor: meta.accent }}
              initial={{ scale: 0.94, opacity: 0.45 }}
              animate={{ scale: 1.24, opacity: 0 }}
              transition={{ duration: 1.5, delay: 0.55, repeat: Infinity, ease: 'easeOut' }}
            />
          </>
        )}

        {/* Illustrated Emotional Zara SVG */}
        <motion.svg
          viewBox="0 0 300 300"
          className="w-full h-full rounded-full overflow-hidden"
          animate={{
            y: [0, -3.5, 0],
            rotate: headTilt,
          }}
          transition={{
            y: { duration: 4.2, repeat: Infinity, ease: 'easeInOut' },
            rotate: { duration: 0.45, ease: [0.16, 1, 0.3, 1] },
          }}
          role="img"
          aria-label={`Zara avatar feeling ${meta.label}`}
        >
          <defs>
            <linearGradient id="zaraSkin" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFE5D9" />
              <stop offset="100%" stopColor="#F5CBB9" />
            </linearGradient>
            <linearGradient id="zaraHair" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#3B2B4B" />
              <stop offset="55%" stopColor="#251A31" />
              <stop offset="100%" stopColor="#181020" />
            </linearGradient>
            <radialGradient id="zaraIris" cx="50%" cy="40%" r="60%">
              <stop offset="0%" stopColor="#A78BFA" />
              <stop offset="55%" stopColor="#6D28D9" />
              <stop offset="100%" stopColor="#3B0764" />
            </radialGradient>
            <linearGradient id="zaraCollar" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#262130" />
              <stop offset="100%" stopColor="#17141E" />
            </linearGradient>
          </defs>

          {/* Back Hair Silhouette */}
          <path
            d="M 76 135 C 70 72, 110 42, 150 42 C 190 42, 230 72, 224 135 C 228 190, 218 232, 206 254 L 94 254 C 82 232, 72 190, 76 135 Z"
            fill="url(#zaraHair)"
          />

          {/* Shoulders & Cozy Knit Top */}
          <path
            d="M 62 300 C 68 242, 102 222, 150 222 C 198 222, 232 242, 238 300 Z"
            fill="url(#zaraCollar)"
          />
          <path
            d="M 118 224 Q 150 245 182 224"
            fill="none"
            stroke={meta.accent}
            strokeWidth="2.5"
            opacity="0.7"
          />

          {/* Neck */}
          <rect x="135" y="192" width="30" height="36" rx="14" fill="#F0C1AE" />
          <ellipse cx="150" cy="202" rx="16" ry="7" fill="#E3AE99" opacity="0.55" />

          {/* Ears */}
          <ellipse cx="93" cy="144" rx="8" ry="12" fill="#F5CBB9" />
          <ellipse cx="207" cy="144" rx="8" ry="12" fill="#F5CBB9" />
          {/* Tiny warm stud earrings */}
          <circle cx="92" cy="152" r="2.6" fill={meta.accent} />
          <circle cx="208" cy="152" r="2.6" fill={meta.accent} />

          {/* Face */}
          <path
            d="M 96 126 C 96 84, 204 84, 204 126 C 204 168, 178 202, 150 202 C 122 202, 96 168, 96 126 Z"
            fill="url(#zaraSkin)"
          />

          {/* Soft Blush Cheeks */}
          <ellipse
            cx="114"
            cy="155"
            rx="13"
            ry="7"
            fill="#FB7185"
            opacity={blushOpacity}
          />
          <ellipse
            cx="186"
            cy="155"
            rx="13"
            ry="7"
            fill="#FB7185"
            opacity={blushOpacity}
          />

          {/* Cute shy cheek lines */}
          {(emotion === 'shy' || emotion === 'loving') && (
            <g stroke="#F43F5E" strokeWidth="1.4" opacity="0.55" strokeLinecap="round">
              <line x1="108" y1="153" x2="111" y2="158" />
              <line x1="114" y1="153" x2="117" y2="158" />
              <line x1="183" y1="153" x2="186" y2="158" />
              <line x1="189" y1="153" x2="192" y2="158" />
            </g>
          )}

          {/* Eyes & Brows */}
          {getEyebrows()}
          {renderEye(122, false)}
          {renderEye(178, true)}

          {/* Subtle Nose */}
          <path
            d="M 148 148 Q 150 155 153 156"
            fill="none"
            stroke="#D9A38E"
            strokeWidth="1.8"
            strokeLinecap="round"
          />

          {/* Mouth */}
          {getMouthElement()}

          {/* Stylish slim glasses when coding */}
          {emotion === 'coding' && (
            <g stroke="#E2E8F0" strokeWidth="1.8" fill="rgba(255,255,255,0.06)" opacity="0.9">
              <rect x="103" y="121" width="38" height="26" rx="8" />
              <rect x="159" y="121" width="38" height="26" rx="8" />
              <line x1="141" y1="133" x2="159" y2="133" />
            </g>
          )}

          {/* Front Hair Bangs & Side Locks */}
          <path
            d="M 86 138 C 84 82, 114 48, 152 48 C 190 48, 216 82, 214 138 C 208 106, 194 86, 174 78 C 166 98, 152 106, 134 108 C 120 96, 112 88, 108 82 C 96 96, 90 116, 86 138 Z"
            fill="url(#zaraHair)"
          />
          <path
            d="M 136 52 C 148 76, 166 94, 192 104 C 178 82, 162 62, 136 52 Z"
            fill="#4C3860"
            opacity="0.45"
          />

          {/* Cute Signature Hair Clip */}
          <g transform="translate(184, 78) rotate(22)">
            <rect x="-10" y="-3" width="20" height="6" rx="3" fill={meta.accent} />
            <circle cx="8" cy="0" r="3.5" fill="#FFF1F2" />
          </g>

          {/* Emotion Sparkles (Loving / Excited) */}
          {(emotion === 'loving' || emotion === 'excited') && (
            <motion.path
              d="M 225 90 C 225 84 233 84 233 89 C 233 84 241 84 241 90 C 241 96 233 101 233 101 C 233 101 225 96 225 90 Z"
              fill={meta.accent}
              animate={{ y: [0, -5, 0], opacity: [0.65, 1, 0.65] }}
              transition={{ duration: 2.2, repeat: Infinity }}
            />
          )}
        </motion.svg>
      </motion.div>
    </div>
  );
}
