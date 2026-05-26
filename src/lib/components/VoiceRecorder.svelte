<!--
  VoiceRecorder — iOS-compatible voice input for Zephyr.
  Uses MediaRecorder API (works on iOS Safari 14.5+).
  Falls back to Web Speech API on desktop browsers that support it.

  Three modes (from settings store):
    tap   — press mic, speak, release to send
    hold  — hold mic, release to send
    live  — toggle on/off per press

  Emits 'transcript' event when speech is transcribed.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { voiceStore } from '$lib/stores/voice.svelte';

  interface Props {
    ontranscript?: (text: string) => void;
    disabled?: boolean;
  }

  let { ontranscript, disabled = false }: Props = $props();

  // ─── State ─────────────────────────────────────────────────────────────────────
  let mode = $derived(voiceStore.mode);
  let liveActive = $derived(voiceStore.liveActive);
  let recording = $derived(voiceStore.recording);
  let micAvailable = $state(true);
  let permissionDenied = $state(false);
  let errorMsg = $state('');

  // MediaRecorder state
  let mediaRecorder: MediaRecorder | null = null;
  let audioChunks: Blob[] = [];
  let micStream: MediaStream | null = null;

  // Web Speech fallback (desktop only)
  let recognition: SpeechRecognition | null = null;
  let transcribedText = $state('');
  let interimText = $state('');

  // ─── iOS detection ───────────────────────────────────────────────────────────
  const IS_IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);

  // ─── MediaRecorder helpers ──────────────────────────────────────────────────
  async function startMediaRecording() {
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      permissionDenied = true;
      errorMsg = 'Microphone access denied';
      return false;
    }

    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

    mediaRecorder = new MediaRecorder(micStream, mimeType ? { mimeType } : {});
    audioChunks = [];

    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) audioChunks.push(e.data);
    };

    mediaRecorder.onstop = async () => {
      const blob = new Blob(audioChunks, { type: mediaRecorder?.mimeType ?? 'audio/webm' });
      audioChunks = [];
      await sendToSTT(blob);
    };

    mediaRecorder.start();
    voiceStore.setRecording(true);
    voiceStore.setListening(true);
    return true;
  }

  function stopMediaRecording() {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
    }
    if (micStream) {
      micStream.getTracks().forEach(t => t.stop());
      micStream = null;
    }
    voiceStore.setRecording(false);
    voiceStore.setListening(false);
  }

  async function sendToSTT(blob: Blob) {
    console.log('[VoiceRecorder] sendToSTT called, blob size:', blob.size, 'type:', blob.type);
    const formData = new FormData();
    formData.append('media', blob, 'recording.webm');

    try {
      const res = await fetch('/api/stt', { method: 'POST', body: formData });
      console.log('[VoiceRecorder] STT response:', res.status);
      if (!res.ok) throw new Error(`STT API ${res.status}`);
      const data = await res.json();
      console.log('[VoiceRecorder] STT data:', JSON.stringify(data));
      const text = (data.text || '').trim();
      if (text) {
        ontranscript?.(text);
      } else if (data.error) {
        errorMsg = data.error;
      }
    } catch (e) {
      console.error('[VoiceRecorder] sendToSTT error:', e);
      errorMsg = e instanceof Error ? e.message : 'Transcription failed';
    }
  }

  // ─── Web Speech fallback (desktop) ──────────────────────────────────────────
  function initSpeechRecognition(): SpeechRecognition | null {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return null;
    const r = new SR();
    r.lang = 'en-US';
    r.continuous = false;
    r.interimResults = true;
    r.maxAlternatives = 1;
    return r;
  }

  function attachSRHandlers(r: SpeechRecognition) {
    r.onresult = (event) => {
      const results = Array.from(event.results);
      const finals = results.filter(r => r.isFinal);
      const inters = results.filter(r => !r.isFinal);
      if (finals.length > 0) transcribedText = finals.map(r => r[0].transcript).join(' ').trim();
      if (inters.length > 0) interimText = inters.map(r => r[0].transcript).join(' ');
    };

    r.onerror = (e) => {
      if (e.error === 'aborted') return;
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') permissionDenied = true;
      if (e.error !== 'no-speech') errorMsg = `Mic error: ${e.error}`;
      voiceStore.setRecording(false);
      voiceStore.setListening(false);
    };

    r.onend = () => {
      if (!voiceStore.recording) { voiceStore.setListening(false); return; }
      const text = transcribedText.trim();
      if (text) {
        transcribedText = '';
        interimText = '';
        ontranscript?.(text);
      }
      voiceStore.setRecording(false);
      voiceStore.setListening(false);
    };
  }

  function startSpeechRecognition() {
    if (!recognition) {
      recognition = initSpeechRecognition();
      if (!recognition) return;
      attachSRHandlers(recognition);
    }
    transcribedText = '';
    interimText = '';
    voiceStore.setRecording(true);
    voiceStore.setListening(true);
    try { recognition.start(); } catch { voiceStore.setRecording(false); voiceStore.setListening(false); }
  }

  function stopSpeechRecognition() {
    if (recognition) recognition.stop();
    const text = transcribedText.trim();
    if (text) { transcribedText = ''; interimText = ''; ontranscript?.(text); }
    voiceStore.setRecording(false);
    voiceStore.setListening(false);
  }

  // ─── Lifecycle ──────────────────────────────────────────────────────────────
  onMount(() => {
    if (IS_IOS) {
      // iOS: MediaRecorder is the primary path — always available
      micAvailable = true;
    } else {
      // Desktop: check if SpeechRecognition is available as fallback
      if (!initSpeechRecognition()) micAvailable = false;
    }

    return () => {
      if (mediaRecorder && mediaRecorder.state === 'recording') mediaRecorder.stop();
      if (micStream) micStream.getTracks().forEach(t => t.stop());
      if (recognition && recording) recognition.stop();
    };
  });

  // ─── User interactions ──────────────────────────────────────────────────────
  async function handleMicPress() {
    if (disabled) return;
    console.log('[VoiceRecorder] handleMicPress, IS_IOS:', IS_IOS, 'mode:', mode);
    errorMsg = '';
    permissionDenied = false;

    if (mode === 'live') {
      if (liveActive) {
        voiceStore.stopLive();
        if (IS_IOS) stopMediaRecording(); else stopSpeechRecognition();
      } else {
        voiceStore.toggleLive();
        if (IS_IOS) await startMediaRecording(); else startSpeechRecognition();
      }
    } else {
      // tap or hold mode
      if (IS_IOS) {
        await startMediaRecording();
      } else {
        startSpeechRecognition();
      }
    }
  }

  function handleMicRelease() {
    if (mode === 'hold' || mode === 'tap') {
      if (IS_IOS) stopMediaRecording(); else stopSpeechRecognition();
    }
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key === ' ' && !e.repeat && mode !== 'live') handleMicPress();
  }

  function handleKeyUp(e: KeyboardEvent) {
    if (e.key === ' ' && mode === 'hold') handleMicRelease();
  }

  // ─── Helpers ────────────────────────────────────────────────────────────────
  function ringColor() {
    if (recording) return 'var(--gold)';
    if (liveActive) return '#80c880';
    if (!micAvailable) return 'var(--text-muted)';
    return 'var(--text-muted)';
  }

  function ringClass() {
    if (recording && mode === 'live') return 'ring-live';
    if (recording) return 'ring-recording';
    if (liveActive) return 'ring-live-idle';
    return '';
  }
</script>

<svelte:window onkeydown={handleKeyDown} onkeyup={handleKeyUp} />

<div class="voice-recorder" class:disabled>
  <button
    class="mic-btn {ringClass()}"
    class:recording={recording}
    class:live={liveActive}
    disabled={disabled || !micAvailable}
    onclick={handleMicPress}
    onmouseup={handleMicRelease}
    onmouseleave={handleMicRelease}
    ontouchstart={handleMicPress}
    ontouchend={(e) => { e.preventDefault(); handleMicRelease(); }}
    ontouchcancel={handleMicRelease}
    title={liveActive ? 'Stop Live mode' : mode === 'live' ? 'Start Live mode' : 'Voice input'}
    aria-label={liveActive ? 'Stop Live mode' : 'Voice input'}
  >
    <span class="outer-ring" aria-hidden="true"></span>
    <svg class="mic-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
      <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
      <line x1="12" y1="19" x2="12" y2="23"/>
    </svg>
    {#if recording && mode !== 'live'}
      <span class="rec-dot" aria-hidden="true"></span>
    {/if}
  </button>

  {#if liveActive}
    <span class="live-badge" aria-live="polite">
      <span class="live-dot" aria-hidden="true"></span>
      Live
    </span>
  {/if}

  {#if interimText}
    <div class="interim-preview" aria-live="polite">
      {interimText}<span class="cursor" aria-hidden="true">▋</span>
    </div>
  {/if}

  {#if errorMsg || permissionDenied}
    <div class="recorder-error" role="alert">
      {permissionDenied ? 'Microphone access denied — check browser permissions' : errorMsg}
    </div>
  {/if}
</div>

<style>
  .voice-recorder {
    display: flex;
    align-items: center;
    gap: 10px;
    position: relative;
  }

  .mic-btn {
    position: relative;
    width: 48px;
    height: 48px;
    border-radius: 50%;
    border: 2px solid var(--border);
    background: var(--bg-elevated);
    color: var(--text-muted);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: border-color 0.2s, color 0.2s, background 0.2s;
    flex-shrink: 0;
    -webkit-tap-highlight-color: transparent;
  }

  .mic-btn:hover:not(:disabled) {
    border-color: var(--gold-dim);
    color: var(--gold);
    background: var(--bg-surface);
  }

  .mic-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .mic-btn.recording {
    border-color: var(--gold);
    color: var(--gold);
    background: rgba(201, 163, 76, 0.12);
  }

  .mic-btn.live {
    border-color: #80c880;
    color: #80c880;
    background: rgba(128, 200, 128, 0.08);
  }

  .outer-ring {
    position: absolute;
    inset: -4px;
    border-radius: 50%;
    border: 2px solid transparent;
    pointer-events: none;
  }

  .ring-recording .outer-ring {
    border-color: var(--gold);
    animation: pulse-ring 1.2s ease-in-out infinite;
  }

  .ring-live .outer-ring {
    border-color: var(--gold);
    animation: pulse-ring 1.2s ease-in-out infinite;
  }

  .ring-live-idle .outer-ring {
    border-color: #80c880;
    animation: pulse-ring-slow 2.5s ease-in-out infinite;
  }

  @keyframes pulse-ring {
    0% { transform: scale(1); opacity: 1; }
    50% { transform: scale(1.15); opacity: 0.5; }
    100% { transform: scale(1); opacity: 1; }
  }

  @keyframes pulse-ring-slow {
    0% { transform: scale(1); opacity: 0.6; }
    50% { transform: scale(1.1); opacity: 0.3; }
    100% { transform: scale(1); opacity: 0.6; }
  }

  .rec-dot {
    position: absolute;
    bottom: 5px;
    right: 5px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--gold);
    animation: blink 1s ease-in-out infinite;
  }

  @keyframes blink {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.3; }
  }

  .live-badge {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 12px;
    font-weight: 600;
    color: #80c880;
    letter-spacing: 0.05em;
    background: rgba(128, 200, 128, 0.1);
    padding: 4px 10px;
    border-radius: 12px;
    border: 1px solid rgba(128, 200, 128, 0.3);
  }

  .live-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #80c880;
    animation: blink 1.5s ease-in-out infinite;
  }

  .interim-preview {
    position: absolute;
    bottom: calc(100% + 8px);
    left: 50%;
    transform: translateX(-50%);
    background: var(--bg-surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 8px 14px;
    font-size: 13px;
    color: var(--text-muted);
    white-space: nowrap;
    max-width: 280px;
    overflow: hidden;
    text-overflow: ellipsis;
    pointer-events: none;
    z-index: 10;
  }

  .interim-preview .cursor {
    color: var(--gold);
    animation: blink 0.8s step-end infinite;
  }

  .recorder-error {
    font-size: 11px;
    color: #e88080;
    position: absolute;
    bottom: calc(100% + 8px);
    left: 50%;
    transform: translateX(-50%);
    white-space: nowrap;
  }
</style>