<script lang="ts">
  import { onMount } from 'svelte';
  import { chatStore } from '$lib/stores/chat.svelte';
  import { modelStore } from '$lib/stores/model.svelte';
  import { queueStore } from '$lib/stores/queue.svelte';
  import { hermes } from '$lib/api/hermes';
  import { settingsStore } from '$lib/stores/settings.svelte';
  import VoiceRecorder from './VoiceRecorder.svelte';

  let inputValue = $state('');
  let inputEl: HTMLTextAreaElement;
  let messagesEl: HTMLDivElement;
  let ttsAudio: HTMLAudioElement | null = null;
  let ttsAudioUrl: string | null = null;
  let ttsEnabled = $state(true);
  let streamingContent = $state('');
  let streamingEl = $state<HTMLDivElement | undefined>(undefined);
  let activeTools = $state<string[]>([]);

  async function playTTS(text: string) {
    if (!ttsEnabled) return;
    try {
      chatStore.setAudioPlaying(true);
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice: settingsStore.selectedVoice })
      });
      if (res.status === 204 || res.status >= 400 || !res.headers.get('Content-Type')?.includes('audio')) {
        chatStore.setAudioPlaying(false);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if (ttsAudio) { ttsAudio.pause(); ttsAudio.src = ''; if (ttsAudioUrl) URL.revokeObjectURL(ttsAudioUrl); }
      ttsAudioUrl = url;
      ttsAudio = new Audio(url);
      ttsAudio.onended = () => { chatStore.setAudioPlaying(false); if (ttsAudioUrl) URL.revokeObjectURL(ttsAudioUrl); ttsAudioUrl = null; };
      ttsAudio.onerror = () => { chatStore.setAudioPlaying(false); if (ttsAudioUrl) URL.revokeObjectURL(ttsAudioUrl); ttsAudioUrl = null; };
      await ttsAudio.play();
    } catch { chatStore.setAudioPlaying(false); }
  }

  function stopAudio() {
    if (ttsAudio) { ttsAudio.pause(); ttsAudio.src = ''; }
    if (ttsAudioUrl) { URL.revokeObjectURL(ttsAudioUrl); ttsAudioUrl = null; }
    chatStore.setAudioPlaying(false);
  }

  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function getTitle(msgs: { role: string; content: string }[]): string {
    const first = msgs.find(m => m.role === 'user');
    if (!first) return 'New session';
    return first.content.slice(0, 55) + (first.content.length > 55 ? '…' : '');
  }

  async function processQueue() {
    const head = queueStore.shift();
    if (!head) return;

    const sessionId = queueStore.currentSessionId || generateId();
    chatStore.setSessionId(sessionId);
    chatStore.addMessage({ role: 'user', content: head.content, timestamp: Date.now() });
    chatStore.setLoading(true);
    chatStore.setError(null);
    streamingContent = '';
    activeTools = [];
    scrollToBottom();

    try {
      let fullResponse = '';
      // Pass selected model + endpoint to hermes
      const stream = hermes.chatStream(
        head.content,
        sessionId,
        modelStore.modelId,
        modelStore.getEndpoint()
      );
      for await (const chunk of stream) {
        if (chunk.token) {
          fullResponse += chunk.token;
          streamingContent = fullResponse;
          scrollToBottom();
        }
        if (chunk.toolCalls) activeTools = [...activeTools, ...chunk.toolCalls.map((t: { name: string }) => t.name)];
        if (chunk.done && chunk.sessionId) chatStore.setSessionId(chunk.sessionId);
      }

      chatStore.addMessage({ role: 'assistant', content: fullResponse, timestamp: Date.now() });
      streamingContent = '';
      activeTools = [];
      queueStore.setCurrentSession(sessionId);
      queueStore.updateSession(sessionId, {
        title: getTitle([...chatStore.messages]),
        messages: chatStore.messages
      });
      await hermes.saveSession(sessionId, getTitle(chatStore.messages), chatStore.messages);
      if (fullResponse) playTTS(fullResponse);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      chatStore.setError(`Hermes unreachable: ${msg}`);
      streamingContent = '';
      activeTools = [];
    } finally {
      chatStore.setLoading(false);
      if (queueStore.hasPending) processQueue();
      scrollToBottom();
    }
  }

  async function send() {
    const text = inputValue.trim();
    if (!text) return;
    inputValue = '';
    queueStore.enqueue(text);
    if (!chatStore.loading) processQueue();
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      if (streamingEl) streamingEl.scrollIntoView({ behavior: 'smooth', block: 'end' });
      else if (messagesEl) messagesEl.scrollTop = messagesEl.scrollHeight;
    });
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  function handleTranscript(text: string) {
    inputValue = text;
    send();
  }

  function clearPending() { queueStore.clearPending(); }

  function autoResize() {
    if (inputEl) {
      inputEl.style.height = 'auto';
      inputEl.style.height = Math.min(inputEl.scrollHeight, 140) + 'px';
    }
  }

  function handleModelChange(e: Event) {
    const val = (e.target as HTMLSelectElement).value;
    // If it's an ollama model, switch provider
    const isOllama = modelStore.availableModels.some(m => m.id === val && m.provider === 'ollama');
    if (isOllama) modelStore.setProvider('ollama');
    else modelStore.setProvider('hermes');
    modelStore.setModel(val);
  }

  onMount(() => {
    inputEl?.focus();
    ttsEnabled = settingsStore.ttsEnabled;
    modelStore.fetchAll();
  });

  $effect(() => {
    ttsEnabled = settingsStore.ttsEnabled;
  });
</script>

<!-- Ambient background -->
<div class="bg-scene" aria-hidden="true">
  <div class="orb orb-1"></div>
  <div class="orb orb-2"></div>
  <div class="orb orb-3"></div>
  <div class="grid-overlay"></div>
</div>

<div class="chat-view">
  <!-- Topbar: model selector + queue status -->
  <div class="topbar">
    <div class="model-pill glass">
      <span class="provider-dot" class:ollama={modelStore.provider === 'ollama'} class:hermes={modelStore.provider === 'hermes'}></span>
      <select
        value={modelStore.modelId}
        onchange={handleModelChange}
        class="model-select"
        title={modelStore.provider === 'ollama' ? 'Local Ollama model' : 'Hermes cloud model'}
      >
        {#each modelStore.availableModels as m}
          <option value={m.id}>
            {m.provider === 'ollama' ? '📱 ' : '☁️ '}{m.id}
          </option>
        {/each}
      </select>
      {#if modelStore.loading}
        <span class="model-loading">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="spin">
            <circle cx="12" cy="12" r="10"/>
          </svg>
        </span>
      {:else}
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <polyline points="6 9 12 15 18 9"/>
        </svg>
      {/if}
    </div>

    <div class="queue-status" class:active={queueStore.hasPending}>
      {#if chatStore.loading}
        <span class="status-dot processing"></span>
        <span class="status-label">thinking…</span>
      {:else if queueStore.hasPending}
        <span class="status-dot queued"></span>
        <span class="status-label">{queueStore.pendingCount} queued</span>
        <button class="clear-btn" onclick={clearPending}>clear</button>
      {:else}
        <span class="status-dot ready"></span>
        <span class="status-label muted">ready</span>
      {/if}
    </div>
  </div>

  <!-- Messages -->
  <div class="messages" bind:this={messagesEl}>
    {#if chatStore.messages.length === 0 && !streamingContent}
      <div class="welcome-state">
        <div class="welcome-logo">
          <svg width="64" height="64" viewBox="0 0 64 64">
            <defs>
              <linearGradient id="wg" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%"   stop-color="#e8c66a"/>
                <stop offset="50%"  stop-color="#c9a84c"/>
                <stop offset="100%" stop-color="#b8943f"/>
              </linearGradient>
              <filter id="wglow">
                <feGaussianBlur stdDeviation="2" result="blur"/>
                <feFlood flood-color="#c9a84c" flood-opacity="0.5"/>
                <feComposite in2="blur" operator="in"/>
                <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
            </defs>
            <path d="M18,18 L46,18 C48,18 49,20 48,22 L24,40 C22,42 19,42 18,40 L15,34"
                  fill="none" stroke="url(#wg)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" filter="url(#wglow)"/>
            <circle cx="32" cy="46" r="1.5" fill="#c9a84c" opacity="0.7">
              <animate attributeName="cy" values="46;50;46" dur="1.5s" repeatCount="indefinite"/>
              <animate attributeName="opacity" values="0.7;0;0.7" dur="1.5s" repeatCount="indefinite"/>
            </circle>
          </svg>
        </div>
        <h1 class="welcome-title">Zephyr</h1>
        <p class="welcome-sub">Your ambient AI, always ready</p>

        <div class="suggestions">
          {#each [
            { icon: '💡', text: 'Explain quantum entanglement simply' },
            { icon: '📝', text: 'Help me write a project brief' },
            { icon: '🌙', text: 'Give me a 2-minute mindfulness break' },
            { icon: '🛒', text: 'I need to remember milk and eggs' }
          ] as s, i}
            <button
              class="suggestion-chip"
              style="animation-delay: {i * 60}ms"
              onclick={() => { inputValue = s.text; send(); }}
            >
              <span class="chip-icon">{s.icon}</span>
              <span class="chip-text">{s.text}</span>
            </button>
          {/each}
        </div>
      </div>
    {/if}

    {#each chatStore.messages as msg, i}
      <div class="message-wrap {msg.role}" style="animation-delay: {Math.min(i * 25, 200)}ms">
        <div class="avatar {msg.role}">
          {#if msg.role === 'assistant'}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path d="M12 2L15 8L22 9L17 14L18 21L12 18L6 21L7 14L2 9L9 8Z" fill="var(--gold)" stroke="none"/>
            </svg>
          {:else}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
              <circle cx="12" cy="7" r="4"/>
            </svg>
          {/if}
        </div>
        <div class="message-content">
          <div class="bubble {msg.role}">
            {#each msg.content.split('\n') as line}
              {#if line.trim()}
                <p class="line">{line}</p>
              {:else}
                <br/>
              {/if}
            {/each}
          </div>
          <div class="meta">
            <span class="role-name">{msg.role === 'user' ? 'You' : modelStore.modelId}</span>
            {#if msg.timestamp}
              <span class="ts">{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            {/if}
          </div>
        </div>
      </div>
    {/each}

    {#if streamingContent}
      <div class="message-wrap assistant streaming" bind:this={streamingEl}>
        <div class="avatar assistant">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path d="M12 2L15 8L22 9L17 14L18 21L12 18L6 21L7 14L2 9L9 8Z" fill="var(--gold)" stroke="none"/>
          </svg>
        </div>
        <div class="message-content">
          <div class="bubble assistant">
            {#each streamingContent.split('\n') as line}
              {#if line.trim()}
                <p class="line">{line}</p>
              {:else}
                <br/>
              {/if}
            {/each}
            <span class="cursor" aria-hidden="true">▊</span>
          </div>
          {#if activeTools.length}
            <div class="tool-strip">
              {#each activeTools as t}
                <span class="tool-badge">{t}</span>
              {/each}
            </div>
          {/if}
        </div>
      </div>
    {/if}

    {#if chatStore.loading && !streamingContent}
      <div class="message-wrap assistant">
        <div class="avatar assistant">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path d="M12 2L15 8L22 9L17 14L18 21L12 18L6 21L7 14L2 9L9 8Z" fill="var(--gold)" stroke="none"/>
          </svg>
        </div>
        <div class="message-content">
          <div class="bubble assistant loading">
            <div class="loading-dots"><span></span><span></span><span></span></div>
          </div>
        </div>
      </div>
    {/if}

    {#if chatStore.error}
      <div class="error-glass">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/>
          <line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
        <span>{chatStore.error}</span>
      </div>
    {/if}
  </div>

  <!-- Queue drawer -->
  {#if queueStore.hasPending && !chatStore.loading}
    <div class="queue-drawer fade-in">
      <div class="qd-header">
        <span class="qd-icon">📮</span>
        <span>{queueStore.pendingCount} pending</span>
        <button class="qd-clear" onclick={clearPending}>clear all</button>
      </div>
      {#each queueStore.pending as item, i}
        <div class="qd-item">
          <span class="qd-num">{i + 1}</span>
          <span class="qd-text">{item.content.slice(0, 70)}{item.content.length > 70 ? '…' : ''}</span>
          <button class="qd-remove" onclick={() => queueStore.removeFromQueue(item.id)}>✕</button>
        </div>
      {/each}
    </div>
  {/if}

  <!-- Input bar -->
  <div class="input-area">
    {#if chatStore.audioPlaying}
      <div class="audio-bar glass">
        <div class="audio-wave" aria-hidden="true">
          <span></span><span></span><span></span><span></span><span></span>
        </div>
        <span class="audio-label">speaking…</span>
        <button class="audio-stop" onclick={stopAudio}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>
        </button>
        <button class="audio-mute" onclick={() => { ttsEnabled = !ttsEnabled; }} title={ttsEnabled ? 'Mute' : 'Unmute'}>
          {#if ttsEnabled}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
            </svg>
          {:else}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
              <line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>
            </svg>
          {/if}
        </button>
      </div>
    {/if}

    <div class="input-row">
      <button
        class="icon-btn tts-btn"
        class:on={ttsEnabled}
        onclick={() => ttsEnabled = !ttsEnabled}
        title={ttsEnabled ? 'Voice output on' : 'Voice output off'}
        aria-label="Toggle voice output"
      >
        {#if ttsEnabled}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
          </svg>
        {:else}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
            <line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>
          </svg>
        {/if}
      </button>

      <VoiceRecorder ontranscript={handleTranscript} />

      <div class="input-wrap">
        <textarea
          bind:this={inputEl}
          bind:value={inputValue}
          onkeydown={handleKeydown}
          oninput={autoResize}
          placeholder="Ask anything…"
          rows="1"
          class="chat-input"
          disabled={chatStore.loading}
          aria-label="Message input"
        ></textarea>
      </div>

      <button
        class="send-btn"
        class:ready={inputValue.trim().length > 0}
        onclick={send}
        disabled={!inputValue.trim() || chatStore.loading}
        aria-label="Send message"
      >
        {#if chatStore.loading}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="spin">
            <circle cx="12" cy="12" r="10" stroke-dasharray="30 60"/>
          </svg>
        {:else}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <line x1="22" y1="2" x2="11" y2="13"/>
            <polygon points="22 2 15 22 11 13 2 9 22 2"/>
          </svg>
        {/if}
      </button>
    </div>
  </div>
</div>

<style>
  /* Background scene */
  .bg-scene {
    position: fixed;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    overflow: hidden;
  }

  .orb {
    position: absolute;
    border-radius: 50%;
    filter: blur(80px);
    opacity: 0.12;
    animation: orb-float 8s ease-in-out infinite;
  }
  .orb-1 {
    width: 400px; height: 400px;
    background: radial-gradient(circle, #c9a84c 0%, transparent 70%);
    top: -100px; left: -80px;
    animation-delay: 0s; animation-duration: 9s;
  }
  .orb-2 {
    width: 300px; height: 300px;
    background: radial-gradient(circle, #8a7034 0%, transparent 70%);
    bottom: 10%; right: -60px;
    animation-delay: -3s; animation-duration: 11s;
  }
  .orb-3 {
    width: 200px; height: 200px;
    background: radial-gradient(circle, #e8c66a 0%, transparent 70%);
    top: 40%; left: 40%;
    animation-delay: -6s; animation-duration: 14s;
    opacity: 0.07;
  }

  .grid-overlay {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(rgba(201,168,76,0.03) 1px, transparent 1px),
      linear-gradient(90deg, rgba(201,168,76,0.03) 1px, transparent 1px);
    background-size: 48px 48px;
  }

  /* Chat view */
  .chat-view {
    display: flex;
    flex-direction: column;
    height: 100%;
    height: 100dvh;
    position: relative;
    z-index: 1;
  }

  /* Topbar */
  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 20px;
    flex-shrink: 0;
    border-bottom: 1px solid var(--border);
    background: var(--bg-glass);
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
  }

  .model-pill {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px 6px 8px;
    border-radius: 20px;
    border: 1px solid var(--border);
    cursor: pointer;
    transition: border-color 0.2s;
  }
  .model-pill:hover { border-color: var(--border-bright); }

  .provider-dot {
    width: 8px; height: 8px;
    border-radius: 50%;
    background: var(--gold-dim);
    flex-shrink: 0;
    transition: background 0.3s, box-shadow 0.3s;
  }
  .provider-dot.ollama { background: #4ade80; box-shadow: 0 0 6px rgba(74,222,128,0.5); }
  .provider-dot.hermes { background: var(--gold); box-shadow: 0 0 6px var(--gold-glow); }

  .model-select {
    background: none;
    border: none;
    color: var(--text-primary);
    font-size: 13px;
    font-family: var(--font-main);
    cursor: pointer;
    padding-right: 4px;
    appearance: none;
    max-width: 160px;
  }
  .model-select option { background: var(--bg-surface); }

  .model-loading { display: flex; align-items: center; color: var(--text-muted); }

  .queue-status {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 12px;
    color: var(--text-muted);
    font-family: var(--font-mono);
  }
  .queue-status.active { color: var(--gold); }

  .status-dot {
    width: 7px; height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
  }
  .status-dot.ready { background: var(--text-muted); opacity: 0.4; }
  .status-dot.queued { background: var(--gold); animation: pulse-gold 2s ease-in-out infinite; }
  .status-dot.processing { background: #4ade80; animation: pulse-gold 1.2s ease-in-out infinite; }

  .status-label { font-size: 12px; }
  .status-label.muted { opacity: 0.5; }

  .clear-btn {
    background: none;
    border: 1px solid var(--border);
    color: var(--text-muted);
    font-size: 10px;
    padding: 2px 8px;
    border-radius: 8px;
    cursor: pointer;
    font-family: var(--font-mono);
    transition: all 0.15s;
  }
  .clear-btn:hover { border-color: var(--gold-dim); color: var(--gold); }

  /* Messages */
  .messages {
    flex: 1;
    overflow-y: auto;
    padding: 24px 20px;
    display: flex;
    flex-direction: column;
    gap: 20px;
    scroll-behavior: smooth;
  }

  /* Welcome state */
  .welcome-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
    flex: 1;
    padding: 40px 20px;
    text-align: center;
    animation: fadeUp 0.6s var(--ease-out) forwards;
  }

  .welcome-logo {
    animation: orb-float 6s ease-in-out infinite;
    filter: drop-shadow(0 0 20px rgba(201,168,76,0.4));
  }

  .welcome-title {
    font-size: 36px;
    font-weight: 800;
    letter-spacing: -0.02em;
    background: linear-gradient(135deg, #e8c66a 0%, #c9a84c 40%, #e8c66a 100%);
    background-size: 200% auto;
    -webkit-background-clip: text;
    background-clip: text;
    -webkit-text-fill-color: transparent;
    animation: shimmer 4s linear infinite;
  }

  .welcome-sub { font-size: 15px; color: var(--text-muted); margin-top: -4px; }

  .suggestions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: center;
    margin-top: 12px;
    max-width: 480px;
  }

  .suggestion-chip {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 9px 16px;
    background: var(--bg-surface);
    border: 1px solid var(--border);
    border-radius: 24px;
    color: var(--text-secondary);
    font-size: 13px;
    cursor: pointer;
    transition: all 0.2s var(--ease-out);
    animation: fadeUp 0.4s var(--ease-out) both;
    opacity: 0;
  }
  .suggestion-chip:hover {
    border-color: var(--gold-dim);
    color: var(--text-primary);
    background: var(--bg-elevated);
    transform: translateY(-2px);
  }
  .chip-icon { font-size: 14px; }
  .chip-text { white-space: nowrap; }

  /* Message bubbles */
  .message-wrap {
    display: flex;
    align-items: flex-end;
    gap: 10px;
    animation: fadeUp 0.3s var(--ease-out) both;
    opacity: 0;
  }
  .message-wrap.user   { flex-direction: row-reverse; }
  .message-wrap.assistant { flex-direction: row; }

  .avatar {
    width: 32px; height: 32px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    border: 1px solid var(--border);
  }
  .avatar.assistant { background: var(--gold-glow2); border-color: var(--border-bright); }
  .avatar.user { background: var(--bg-elevated); color: var(--text-muted); }

  .message-content {
    display: flex;
    flex-direction: column;
    gap: 5px;
    max-width: min(72%, 440px);
  }
  .message-wrap.user .message-content { align-items: flex-end; }
  .message-wrap.assistant .message-content { align-items: flex-start; }

  .bubble {
    padding: 12px 16px;
    border-radius: 18px;
    font-size: 15px;
    line-height: 1.6;
    white-space: pre-wrap;
    word-break: break-word;
  }
  .bubble.assistant {
    background: var(--bg-surface);
    border: 1px solid var(--border);
    border-top-left-radius: 6px;
  }
  .bubble.user {
    background: linear-gradient(135deg, #c9a84c 0%, #b8943f 100%);
    color: #0a0908;
    border-bottom-right-radius: 6px;
    font-weight: 500;
    box-shadow: 0 4px 16px rgba(201,168,76,0.2);
  }
  .bubble .line { margin: 0; }
  .bubble.loading { display: flex; align-items: center; padding: 14px 20px; }

  .loading-dots { display: flex; gap: 5px; }
  .loading-dots span {
    width: 6px; height: 6px;
    border-radius: 50%;
    background: var(--gold);
    animation: pulse-ring 1.2s ease-in-out infinite;
  }
  .loading-dots span:nth-child(2) { animation-delay: 0.2s; }
  .loading-dots span:nth-child(3) { animation-delay: 0.4s; }

  .cursor {
    display: inline-block;
    color: var(--gold);
    animation: blink 0.8s step-end infinite;
    margin-left: 1px;
  }
  @keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }

  .tool-strip { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 4px; }
  .tool-badge {
    font-size: 10px; padding: 2px 8px;
    border-radius: 6px;
    background: var(--gold-glow);
    color: var(--gold);
    border: 1px solid var(--border);
    font-family: var(--font-mono);
  }

  .meta { display: flex; align-items: center; gap: 8px; padding: 0 4px; }
  .role-name { font-size: 11px; color: var(--text-muted); font-weight: 500; }
  .ts { font-size: 10px; color: var(--text-muted); opacity: 0.6; font-family: var(--font-mono); }

  /* Error */
  .error-glass {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 16px;
    background: rgba(232,128,128,0.1);
    border: 1px solid rgba(232,128,128,0.25);
    border-radius: 12px;
    color: #e88080;
    font-size: 13px;
    animation: fadeUp 0.3s ease;
  }

  /* Queue drawer */
  .queue-drawer {
    margin: 0 20px;
    background: var(--bg-surface);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 12px 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    flex-shrink: 0;
  }
  .qd-header {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    color: var(--gold);
    font-family: var(--font-mono);
    padding-bottom: 6px;
    border-bottom: 1px solid var(--border);
  }
  .qd-icon { font-size: 14px; }
  .qd-clear { margin-left: auto; background: none; border: none; color: var(--text-muted); font-size: 11px; cursor: pointer; font-family: var(--font-mono); }
  .qd-clear:hover { color: var(--text-primary); }
  .qd-item { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--text-secondary); }
  .qd-num { font-family: var(--font-mono); color: var(--gold-dim); width: 16px; flex-shrink: 0; }
  .qd-text { flex: 1; }
  .qd-remove { background: none; border: none; color: var(--text-muted); cursor: pointer; font-size: 10px; padding: 2px 4px; border-radius: 4px; opacity: 0.6; flex-shrink: 0; }
  .qd-remove:hover { opacity: 1; color: var(--text-primary); }

  /* Input area */
  .input-area {
    padding: 12px 16px calc(12px + env(safe-area-inset-bottom));
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .audio-bar {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 14px;
    border-radius: 12px;
    border: 1px solid var(--border-bright);
  }

  .audio-wave { display: flex; align-items: center; gap: 2px; height: 16px; }
  .audio-wave span {
    width: 2px; background: var(--gold); border-radius: 2px;
    animation: audio-bar 0.8s ease-in-out infinite alternate;
  }
  .audio-wave span:nth-child(1) { height: 40%; animation-delay: 0s; }
  .audio-wave span:nth-child(2) { height: 80%; animation-delay: 0.1s; }
  .audio-wave span:nth-child(3) { height: 60%; animation-delay: 0.2s; }
  .audio-wave span:nth-child(4) { height: 100%; animation-delay: 0.3s; }
  .audio-wave span:nth-child(5) { height: 50%; animation-delay: 0.4s; }
  @keyframes audio-bar { 0% { transform: scaleY(0.4); } 100% { transform: scaleY(1); } }

  .audio-label { font-size: 12px; color: var(--gold); font-family: var(--font-mono); flex: 1; }
  .audio-stop, .audio-mute { background: none; border: none; color: var(--text-muted); cursor: pointer; padding: 4px; border-radius: 6px; display: flex; transition: color 0.15s; }
  .audio-stop:hover, .audio-mute:hover { color: var(--text-primary); }

  .input-row { display: flex; align-items: flex-end; gap: 8px; }

  .icon-btn {
    width: 42px; height: 42px;
    border-radius: 12px;
    border: 1px solid var(--border);
    background: var(--bg-surface);
    color: var(--text-muted);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    transition: all 0.2s var(--ease-out);
  }
  .icon-btn:hover { border-color: var(--border-bright); color: var(--text-primary); background: var(--bg-elevated); }
  .icon-btn.tts-btn.on { border-color: var(--gold-dim); color: var(--gold); background: var(--gold-glow2); }

  .input-wrap { flex: 1; position: relative; }

  .chat-input {
    width: 100%;
    background: var(--bg-surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    color: var(--text-primary);
    font-size: 15px;
    font-family: var(--font-main);
    line-height: 1.5;
    padding: 11px 16px;
    resize: none;
    outline: none;
    overflow-y: hidden;
    transition: border-color 0.2s, box-shadow 0.2s;
    min-height: 44px;
    max-height: 140px;
  }
  .chat-input::placeholder { color: var(--text-muted); }
  .chat-input:focus { border-color: var(--gold-dim); box-shadow: 0 0 0 3px var(--gold-glow); }
  .chat-input:disabled { opacity: 0.5; cursor: not-allowed; }

  .send-btn {
    width: 44px; height: 44px;
    border-radius: 14px;
    border: none;
    background: var(--bg-elevated);
    color: var(--text-muted);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    transition: all 0.2s var(--ease-out);
  }
  .send-btn.ready {
    background: linear-gradient(135deg, var(--gold) 0%, var(--gold-dim) 100%);
    color: #0a0908;
    box-shadow: 0 4px 16px rgba(201,168,76,0.3);
  }
  .send-btn.ready:hover { transform: scale(1.05); box-shadow: 0 6px 20px rgba(201,168,76,0.4); }
  .send-btn.ready:active { transform: scale(0.96); }
  .send-btn:disabled { opacity: 0.4; cursor: not-allowed; transform: none !important; }

  /* Animations */
  @keyframes orb-float {
    0%, 100% { transform: translateY(0) scale(1); }
    50%       { transform: translateY(-12px) scale(1.05); }
  }
  @keyframes shimmer {
    0%   { background-position: -200% center; }
    100% { background-position: 200% center; }
  }
  @keyframes fadeUp {
    from { opacity: 0; transform: translateY(14px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes pulse-gold {
    0%, 100% { box-shadow: 0 0 0 0 var(--gold-glow); }
    50%       { box-shadow: 0 0 16px 5px var(--gold-glow); }
  }
  @keyframes pulse-ring {
    0%   { transform: scale(1);    opacity: 0.8; }
    100% { transform: scale(1.6);  opacity: 0; }
  }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>