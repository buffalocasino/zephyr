import type { RequestHandler } from './$types';

const GATEWAY_URL = 'http://127.0.0.1:8642';

export const TTS_VOICES = [
  'Chloe',   // en-GB-SoniaNeural
  'Mia',     // en-US-AriaNeural
  'Emma',    // en-GB-EmmaNeural
  'Grace',   // en-AU-NatashaNeural
  'Arthur',  // en-GB-RyanNeural
  'Frank',   // en-US-BrianNeural
  'Milo',    // en-US-EricNeural
  'Dean'     // en-US-AndrewNeural
] as const;

export type Voice = (typeof TTS_VOICES)[number];

/**
 * Get available TTS voices from the TTS provider
 */
export async function getVoices() {
  const res = await fetch(`${GATEWAY_URL}/api/tts/voices`, {
    headers: { 'Content-Type': 'application/json' }
  });
  if (!res.ok) {
    // Fallback to defaults if no voices endpoint
    return { voices: TTS_VOICES };
  }
  return res.json();
}

/**
 * Get TTS audio for a text snippet with optional voice
 */
export async function getTTS(
  text: string,
  options?: {
    voice?: Voice;
    format?: 'wav' | 'mp3' | 'ogg';
  }
) {
  const body: { text; voice; format } = {
    text,
    voice: options?.voice,
    format: options?.format || 'wav'
  };

  const res = await fetch(`${GATEWAY_URL}/api/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  if (!res.ok) return { ok: false, status: res.status, error: await res.text() };

  return { ok: true, headers: res.headers, blob: await res.blob() };
}

/**
 * Preview a single voice by saying a short sound
 */
export async function previewVoice(voice: Voice) {
  return getTTS('Ahem...', { voice, format: 'wav' });
}

/**
 * Play audio for a text, handling the blob and cleanup
 */
export async function playTTS(
  text: string,
  voice: Voice = 'Chloe',
  el: HTMLAudioElement | null
) {
  const { ok, blob, error } = await getTTS(text, { voice });
  
  if (!ok) {
    console.error('TTS playback failed:', error);
    return { success: false, error };
  }

  const url = URL.createObjectURL(blob);
  if (el) {
    el.pause();
    URL.revokeObjectURL(el.src);
  }
  const audio = new Audio(url);
  
  audio.onended = audio.onerror = () => {
    chatStore.setAudioPlaying(false);
    if (el) URL.revokeObjectURL(url);
  };

  return { success: true, audio };
}