<script lang="ts">
	import { onMount } from 'svelte';
	import { GATEWAY_URL } from '$lib/api/hermes';
	import { chatStore } from '$lib/stores/chat.svelte';
	import { notificationStore } from '$lib/stores/notifications.svelte';
	import { settingsStore } from '$lib/stores/settings.svelte';
	import { TTS_VOICES } from '$lib/api/constants';
	import { voiceStore } from '$lib/stores/voice.svelte';

	let connected = $state(false);
	let checking = $state(true);
	let notifPermission = $state<NotificationPermission>('default');
	let lastConnected = $state<number | null>(null);

	let ttsEnabled = $state(true);
	let pushEnabled = $state(false);
	let selectedVoice = $state('Chloe');
	let voiceMode = $state<'tap' | 'hold' | 'live'>('tap');

	const voices = TTS_VOICES as unknown as string[];

	async function requestNotifPermission() {
		const result = await Notification.requestPermission();
		notifPermission = result;
		if (result === 'granted') {
			const { subscribePush } = await import('$lib/api/push');
			const sub = await subscribePush();
			notificationStore.setSubscription(sub);
		}
	}

	async function checkStatus() {
		checking = true;
		try {
			const res = await fetch(`${GATEWAY_URL}/health`);
			const data = await res.json();
			connected = data.status === 'ok';
			if (connected) lastConnected = Date.now();
		} catch { connected = false; }
		finally { checking = false; }
	}

	function clearChat() {
		chatStore.clear();
		localStorage.removeItem('zephyr_sessions');
	}

	function exportSessions() {
		const data = localStorage.getItem('zephyr_sessions');
		if (!data) return;
		const blob = new Blob([data], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `zephyr-sessions-${new Date().toISOString().slice(0,10)}.json`;
		a.click();
		URL.revokeObjectURL(url);
	}

	onMount(() => {
		checkStatus();
		const interval = setInterval(checkStatus, 10000);
		settingsStore.load();
		ttsEnabled = settingsStore.ttsEnabled;
		selectedVoice = settingsStore.selectedVoice;
		pushEnabled = settingsStore.pushEnabled;
		voiceMode = voiceStore.mode;
		notifPermission = Notification.permission;
		return () => clearInterval(interval);
	});

	function saveSettings() {
		settingsStore.setTtsEnabled(ttsEnabled);
		settingsStore.setSelectedVoice(selectedVoice as any);
		settingsStore.setPushEnabled(pushEnabled);
		settingsStore.save();
		voiceStore.setMode(voiceMode);
	}

	function formatTime(ts: number): string {
		return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
	}
</script>

<div class="settings-view">
	<!-- Header -->
	<div class="settings-hero">
		<h1 class="hero-title">Settings</h1>
		<p class="hero-sub">Configure your Zephyr experience</p>
	</div>

	<!-- Connection -->
	<section class="section" style="animation-delay: 0ms">
		<div class="section-label">Connection</div>
		<div class="card">
			<div class="status-row">
				<div class="status-indicator" class:connected>
					<div class="status-ring"></div>
					<div class="status-core"></div>
				</div>
				<div class="status-text">
					<span class="status-label" class:on={connected}>
						{checking ? 'Checking…' : connected ? 'Hermes Online' : 'Hermes Offline'}
					</span>
					{#if lastConnected}
						<span class="last-seen">Last seen {formatTime(lastConnected)}</span>
					{/if}
				</div>
				<button class="refresh-btn" onclick={checkStatus} disabled={checking}>
					<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class:spin={checking}>
						<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/>
						<path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
					</svg>
				</button>
			</div>
			<div class="gateway-row">
				<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<circle cx="12" cy="12" r="10"/>
					<line x1="2" y1="12" x2="22" y2="12"/>
					<path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
				</svg>
				<span class="gateway-url">{GATEWAY_URL}</span>
			</div>
		</div>
	</section>

	<!-- Voice -->
	<section class="section" style="animation-delay: 60ms">
		<div class="section-label">Voice Output</div>
		<div class="card">
			<div class="row">
				<div class="row-left">
					<span class="row-icon">
						<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
							<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
							<path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
						</svg>
					</span>
					<span class="row-label">Speak responses</span>
				</div>
				<label class="toggle">
					<input type="checkbox" bind:checked={ttsEnabled} onchange={saveSettings}/>
					<span class="slider"></span>
				</label>
			</div>
			<div class="row">
				<div class="row-left">
					<span class="row-icon">
						<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
							<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
							<path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
							<line x1="12" y1="19" x2="12" y2="23"/>
							<line x1="8" y1="23" x2="16" y2="23"/>
						</svg>
					</span>
					<span class="row-label">Voice</span>
				</div>
				<select bind:value={selectedVoice} onchange={saveSettings} class="select">
					{#each voices as v}<option value={v}>{v}</option>{/each}
				</select>
			</div>
			<div class="row">
				<div class="row-left">
					<span class="row-icon">
						<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
							<path d="M12 2a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
							<path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
							<line x1="12" y1="19" x2="12" y2="23"/>
							<line x1="8" y1="23" x2="16" y2="23"/>
						</svg>
					</span>
					<span class="row-label">Input mode</span>
				</div>
				<select bind:value={voiceMode} onchange={saveSettings} class="select">
					<option value="tap">Tap to talk</option>
					<option value="hold">Hold to talk</option>
					<option value="live">Live mode ✦</option>
				</select>
			</div>
			{#if voiceMode === 'live'}
				<div class="info-strip">
					<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
					</svg>
					Hermes listens continuously — auto-sends after each silence.
				</div>
			{/if}
		</div>
	</section>

	<!-- Notifications -->
	<section class="section" style="animation-delay: 120ms">
		<div class="section-label">Notifications</div>
		<div class="card">
			<div class="row">
				<div class="row-left">
					<span class="row-icon">
						<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
							<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
							<path d="M13.73 21a2 2 0 0 1-3.46 0"/>
						</svg>
					</span>
					<span class="row-label">Push notifications</span>
				</div>
				<label class="toggle">
					<input type="checkbox" bind:checked={pushEnabled} onchange={saveSettings}/>
					<span class="slider"></span>
				</label>
			</div>
			<div class="row">
				<div class="row-left">
					<span class="row-icon">
						<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
							<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
							<path d="M7 11V7a5 5 0 0 1 10 0v4"/>
						</svg>
					</span>
					<span class="row-label">Permission</span>
				</div>
				<span class="perm-badge" class:granted={notifPermission === 'granted'} class:denied={notifPermission === 'denied'} class:default={notifPermission === 'default'}>
					{notifPermission === 'granted' ? 'Granted' : notifPermission === 'denied' ? 'Blocked' : notifPermission === 'default' ? 'Not set' : notifPermission}
				</span>
			</div>
			{#if notifPermission === 'denied'}
				<div class="warn-strip">
					<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
						<line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
					</svg>
					Blocked — reset in browser site settings.
				</div>
			{/if}
		</div>
		{#if pushEnabled && notifPermission === 'default'}
			<button class="action-btn" onclick={requestNotifPermission}>
				<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
					<path d="M13.73 21a2 2 0 0 1-3.46 0"/>
				</svg>
				Enable Notifications
			</button>
		{/if}
	</section>

	<!-- Data -->
	<section class="section" style="animation-delay: 180ms">
		<div class="section-label">Data</div>
		<div class="card">
			<div class="row">
				<div class="row-left">
					<span class="row-icon">
						<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
							<ellipse cx="12" cy="5" rx="9" ry="3"/>
							<path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/>
							<path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>
						</svg>
					</span>
					<span class="row-label">Saved sessions</span>
				</div>
				<span class="count-badge">{JSON.parse(localStorage.getItem('zephyr_sessions') || '[]').length}</span>
			</div>
		</div>
		<div class="btn-row">
			<button class="action-btn" onclick={exportSessions}>
				<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
					<polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
				</svg>
				Export
			</button>
			<button class="action-btn danger" onclick={clearChat}>
				<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
				</svg>
				Clear All
			</button>
		</div>
	</section>

	<!-- About -->
	<section class="section" style="animation-delay: 240ms">
		<div class="section-label">About</div>
		<div class="card about-card">
			<div class="about-logo">
				<svg width="36" height="36" viewBox="0 0 64 64">
					<defs>
						<linearGradient id="ag" x1="0%" y1="0%" x2="100%" y2="100%">
							<stop offset="0%" stop-color="#e8c66a"/>
							<stop offset="50%" stop-color="#c9a84c"/>
							<stop offset="100%" stop-color="#b8943f"/>
						</linearGradient>
					</defs>
					<path d="M18,18 L46,18 C48,18 49,20 48,22 L24,40 C22,42 19,42 18,40 L15,34"
						fill="none" stroke="url(#ag)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
				</svg>
			</div>
			<div class="about-info">
				<div class="about-name">Zephyr</div>
				<div class="about-version">v0.2.0 · SvelteKit + Hermes + MiMo TTS</div>
			</div>
		</div>
	</section>
</div>

<style>
	.settings-view {
		height: 100%;
		overflow-y: auto;
		padding: 32px 24px 60px;
	}

	@media (max-width: 768px) {
		.settings-view {
			height: calc(100dvh - 56px - env(safe-area-inset-top));
			padding: 24px 16px 40px;
		}
	}

	.settings-hero {
		margin-bottom: 32px;
		animation: fadeUp 0.4s var(--ease-out) forwards;
	}

	.hero-title {
		font-size: 32px;
		font-weight: 800;
		letter-spacing: -0.02em;
		background: linear-gradient(135deg, #e8c66a 0%, #c9a84c 50%, #e8c66a 100%);
		background-size: 200% auto;
		-webkit-background-clip: text;
		background-clip: text;
		-webkit-text-fill-color: transparent;
		animation: shimmer 4s linear infinite;
	}

	.hero-sub {
		font-size: 14px;
		color: var(--text-muted);
		margin-top: 4px;
	}

	@keyframes shimmer {
		0%   { background-position: -200% center; }
		100% { background-position: 200% center; }
	}

	.section {
		margin-bottom: 28px;
		animation: fadeUp 0.4s var(--ease-out) both;
	}

	.section-label {
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--gold-dim);
		margin-bottom: 10px;
		padding-left: 4px;
	}

	.card {
		background: var(--bg-surface);
		border: 1px solid var(--border);
		border-radius: 16px;
		overflow: hidden;
	}

	/* Status row */
	.status-row {
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 16px 18px;
		border-bottom: 1px solid var(--border);
	}

	.status-indicator {
		position: relative;
		width: 32px; height: 32px;
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}

	.status-core {
		width: 10px; height: 10px;
		border-radius: 50%;
		background: var(--text-muted);
		transition: background 0.4s, box-shadow 0.4s;
		position: relative;
		z-index: 2;
	}

	.status-ring {
		position: absolute;
		inset: 0;
		border-radius: 50%;
		border: 1.5px solid var(--border);
		transition: border-color 0.4s;
	}

	.status-indicator.connected .status-core {
		background: var(--gold);
		box-shadow: 0 0 10px var(--gold-glow);
	}
	.status-indicator.connected .status-ring {
		border-color: var(--gold-dim);
		animation: pulse-ring 2.5s ease-in-out infinite;
	}

	@keyframes pulse-ring {
		0%, 100% { transform: scale(1); opacity: 0.6; }
		50%       { transform: scale(1.5); opacity: 0; }
	}

	.status-text {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.status-label {
		font-size: 14px;
		font-weight: 600;
		color: var(--text-muted);
		transition: color 0.3s;
	}
	.status-label.on { color: var(--gold); }

	.last-seen {
		font-size: 11px;
		color: var(--text-muted);
		font-family: var(--font-mono);
	}

	.refresh-btn {
		width: 34px; height: 34px;
		border-radius: 10px;
		border: 1px solid var(--border);
		background: var(--bg-elevated);
		color: var(--text-muted);
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		transition: all 0.15s;
		flex-shrink: 0;
	}
	.refresh-btn:hover { border-color: var(--gold-dim); color: var(--gold); }
	.refresh-btn:disabled { opacity: 0.5; cursor: not-allowed; }

	@keyframes spin { to { transform: rotate(360deg); } }
	.spin { animation: spin 1s linear infinite; }

	.gateway-row {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 12px 18px;
		color: var(--text-muted);
		font-family: var(--font-mono);
		font-size: 12px;
	}

	.gateway-url { color: var(--gold-dim); }

	/* General rows */
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 13px 18px;
		border-bottom: 1px solid var(--border);
		gap: 12px;
	}
	.row:last-child { border-bottom: none; }

	.row-left {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.row-icon {
		color: var(--text-muted);
		display: flex;
		align-items: center;
	}

	.row-label {
		font-size: 14px;
		color: var(--text-secondary);
	}

	/* Toggle */
	.toggle {
		position: relative;
		width: 44px; height: 24px;
		cursor: pointer;
		flex-shrink: 0;
	}
	.toggle input { display: none; }
	.slider {
		position: absolute;
		inset: 0;
		background: var(--bg-elevated);
		border-radius: 12px;
		transition: background 0.2s;
	}
	.slider::after {
		content: '';
		position: absolute;
		width: 18px; height: 18px;
		left: 3px; top: 3px;
		background: var(--text-muted);
		border-radius: 50%;
		transition: transform 0.2s, background 0.2s;
	}
	.toggle input:checked + .slider { background: var(--gold-glow); }
	.toggle input:checked + .slider::after {
		transform: translateX(20px);
		background: var(--gold);
	}

	/* Select */
	.select {
		background: var(--bg-elevated);
		color: var(--text-primary);
		border: 1px solid var(--border);
		border-radius: 8px;
		padding: 6px 12px;
		font-size: 13px;
		font-family: inherit;
		outline: none;
		cursor: pointer;
		transition: border-color 0.15s;
	}
	.select:focus { border-color: var(--gold-dim); }

	/* Permission badge */
	.perm-badge {
		font-size: 12px;
		font-weight: 600;
		padding: 3px 10px;
		border-radius: 8px;
		font-family: var(--font-mono);
	}
	.perm-badge.granted { background: rgba(74,222,128,0.1); color: #80c880; border: 1px solid rgba(74,222,128,0.2); }
	.perm-badge.denied  { background: rgba(220,80,80,0.1);  color: #e88080;  border: 1px solid rgba(220,80,80,0.2); }
	.perm-badge.default { background: var(--bg-elevated); color: var(--text-muted); border: 1px solid var(--border); }

	/* Count badge */
	.count-badge {
		font-size: 12px;
		font-weight: 700;
		font-family: var(--font-mono);
		padding: 3px 10px;
		border-radius: 8px;
		background: var(--gold-glow);
		color: var(--gold);
		border: 1px solid var(--border);
	}

	/* Info / warning strips */
	.info-strip, .warn-strip {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 10px 18px;
		font-size: 12px;
		border-top: 1px solid var(--border);
	}
	.info-strip { color: var(--text-muted); background: var(--bg-base); }
	.warn-strip {
		color: #e8a050;
		background: rgba(220,160,50,0.08);
	}

	/* Action buttons */
	.btn-row {
		display: flex;
		gap: 8px;
		margin-top: 10px;
	}

	.action-btn {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 9px 16px;
		background: var(--bg-surface);
		color: var(--text-secondary);
		border: 1px solid var(--border);
		border-radius: 12px;
		font-size: 13px;
		font-weight: 500;
		cursor: pointer;
		transition: all 0.15s;
	}
	.action-btn:hover { border-color: var(--gold-dim); color: var(--gold); }
	.action-btn.danger:hover { border-color: rgba(220,50,50,0.4); color: #e88080; }

	/* About card */
	.about-card {
		display: flex;
		align-items: center;
		gap: 16px;
		padding: 16px 20px;
	}

	.about-logo {
		width: 52px; height: 52px;
		border-radius: 14px;
		background: var(--gold-glow2);
		border: 1px solid var(--border);
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		filter: drop-shadow(0 0 12px rgba(201,168,76,0.25));
	}

	.about-info { display: flex; flex-direction: column; gap: 4px; }

	.about-name {
		font-size: 18px;
		font-weight: 700;
		color: var(--gold);
	}

	.about-version {
		font-size: 12px;
		color: var(--text-muted);
		font-family: var(--font-mono);
	}

	@keyframes fadeUp {
		from { opacity: 0; transform: translateY(12px); }
		to   { opacity: 1; transform: translateY(0); }
	}
</style>