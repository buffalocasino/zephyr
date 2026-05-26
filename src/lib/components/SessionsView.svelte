<script lang="ts">
	import { onMount } from 'svelte';
	import { hermes } from '$lib/api/hermes';
	import { chatStore } from '$lib/stores/chat.svelte';
	import { uiStore } from '$lib/stores/ui.svelte';

	let sessions = $state<{ id: string; title: string; created_at: number; updated_at: number }[]>([]);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let deleteConfirm = $state<string | null>(null);
	let searchQuery = $state('');
	let renameId = $state<string | null>(null);
	let renameValue = $state('');

	let sortedSessions = $derived([...sessions].sort((a, b) => b.updated_at - a.updated_at));
	let filteredSessions = $derived(
		searchQuery.trim()
			? sortedSessions.filter(s => (s.title || 'Untitled').toLowerCase().includes(searchQuery.toLowerCase()))
			: sortedSessions
	);

	async function loadSessions() {
		loading = true;
		error = null;
		try { sessions = await hermes.getSessions(); }
		catch (e: unknown) { error = e instanceof Error ? e.message : String(e); }
		finally { loading = false; }
	}

	async function resumeSession(id: string) {
		try {
			const data = await hermes.getSession(id);
			if (!data) { error = 'Session not found'; return; }
			chatStore.setMessages(data.messages.map(m => ({ ...m, timestamp: m.timestamp ?? Date.now() })));
			chatStore.setSessionId(id);
			uiStore.setView('chat');
		} catch (e: unknown) { error = e instanceof Error ? e.message : String(e); }
	}

	function confirmDelete(id: string) {
		deleteConfirm = id;
		setTimeout(() => { if (deleteConfirm === id) deleteConfirm = null; }, 3000);
	}

	function deleteSession(id: string) {
		hermes.deleteSession(id);
		sessions = sessions.filter(s => s.id !== id);
		deleteConfirm = null;
	}

	function newSession() {
		chatStore.clear();
		uiStore.setView('chat');
	}

	function startRename(session: { id: string; title: string }) {
		renameId = session.id;
		renameValue = session.title || '';
	}

	function cancelRename() { renameId = null; renameValue = ''; }

	async function commitRename(id: string) {
		if (!renameValue.trim()) { cancelRename(); return; }
		try {
			const data = await hermes.getSession(id);
			if (data) {
				hermes.saveSession(id, renameValue.trim(), data.messages);
				sessions = sessions.map(s => s.id === id ? { ...s, title: renameValue.trim() } : s);
			}
		} catch { /* noop */ }
		cancelRename();
	}

	function handleRenameKeydown(e: KeyboardEvent, id: string) {
		if (e.key === 'Enter') { e.preventDefault(); commitRename(id); }
		else if (e.key === 'Escape') cancelRename();
	}

	function timeAgo(ts: number): string {
		const diff = Date.now() - ts;
		if (diff < 60000) return 'just now';
		if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
		if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
		if (diff < 604800000) return `${Math.floor(diff / 86400000)}d ago`;
		return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
	}

	function absoluteDate(ts: number): string {
		return new Date(ts).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
	}

	onMount(loadSessions);
</script>

<div class="sessions-view">
	<div class="sessions-hero">
		<div class="hero-text">
			<h1 class="hero-title">Sessions</h1>
			<p class="hero-sub">{sessions.length} saved conversation{sessions.length !== 1 ? 's' : ''}</p>
		</div>
		<button class="new-btn" onclick={newSession}>
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
				<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
			</svg>
			New Chat
		</button>
	</div>

	<div class="search-wrap">
		<svg class="search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
			<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
		</svg>
		<input class="search-input" type="text" placeholder="Search conversations…" bind:value={searchQuery}/>
		{#if searchQuery}
			<button class="search-clear" onclick={() => searchQuery = ''}>
				<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
					<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
				</svg>
			</button>
		{/if}
	</div>

	{#if loading}
		<div class="state">
			<div class="loading-orb">
				<div class="orb-ring"></div>
				<div class="orb-core"></div>
			</div>
			<span>Loading sessions…</span>
		</div>
	{:else if error}
		<div class="state error">
			<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/>
				<line x1="12" y1="16" x2="12.01" y2="16"/>
			</svg>
			{error}
		</div>
	{:else if filteredSessions.length === 0}
		<div class="empty-state">
			{#if searchQuery}
				<div class="empty-icon">🔍</div>
				<p>No sessions match "<strong>{searchQuery}</strong>"</p>
			{:else}
				<div class="empty-icon">
					<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" opacity="0.4">
						<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
					</svg>
				</div>
				<p>No sessions yet</p>
				<span>Start a conversation and it'll appear here</span>
			{/if}
		</div>
	{:else}
		<div class="sessions-list">
			{#each filteredSessions as s, i (s.id)}
				<div class="session-card" class:confirm={deleteConfirm === s.id} style="animation-delay: {i * 30}ms">
					<button class="session-main" onclick={() => resumeSession(s.id)}>
						<div class="session-icon">
							<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
								<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
							</svg>
						</div>
						<div class="session-info">
							{#if renameId === s.id}
								<input
									class="rename-input"
									type="text"
									bind:value={renameValue}
									onblur={() => commitRename(s.id)}
									onkeydown={(e) => handleRenameKeydown(e, s.id)}
									autofocus
								/>
							{:else}
								<div class="session-title" ondblclick={() => startRename(s)} title="Double-click to rename">
									{s.title || 'Untitled'}
								</div>
							{/if}
							<div class="session-meta">
								<span class="session-date" title={absoluteDate(s.updated_at)}>{timeAgo(s.updated_at)}</span>
							</div>
						</div>
						<svg class="chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<polyline points="9 18 15 12 9 6"/>
						</svg>
					</button>
					{#if deleteConfirm === s.id}
						<button class="delete-confirm" onclick={() => deleteSession(s.id)}>
							<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
							</svg>
							Delete
						</button>
					{:else}
						<button class="delete-btn" onclick={() => confirmDelete(s.id)} title="Delete session">
							<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
							</svg>
						</button>
					{/if}
				</div>
			{/each}
		</div>
		{#if searchQuery}
			<div class="search-count">{filteredSessions.length} session{filteredSessions.length !== 1 ? 's' : ''} found</div>
		{/if}
	{/if}
</div>

<style>
	.sessions-view {
		height: 100%;
		overflow-y: auto;
		padding: 32px 24px 48px;
	}

	@media (max-width: 768px) {
		.sessions-view {
			height: calc(100dvh - 56px - env(safe-area-inset-top));
			padding: 24px 16px 32px;
		}
	}

	.sessions-hero {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		margin-bottom: 28px;
		gap: 16px;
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

	.new-btn {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 10px 20px;
		background: linear-gradient(135deg, var(--gold) 0%, var(--gold-dim) 100%);
		color: #0a0908;
		border: none;
		border-radius: 14px;
		font-size: 14px;
		font-weight: 700;
		cursor: pointer;
		flex-shrink: 0;
		box-shadow: 0 4px 16px rgba(201,168,76,0.25);
		transition: all 0.2s var(--ease-out);
	}
	.new-btn:hover { transform: translateY(-2px); box-shadow: 0 8px 24px rgba(201,168,76,0.35); }
	.new-btn:active { transform: scale(0.97); }

	.search-wrap {
		position: relative;
		display: flex;
		align-items: center;
		margin-bottom: 20px;
		animation: fadeUp 0.4s var(--ease-out) 0.05s both;
	}

	.search-icon {
		position: absolute;
		left: 14px;
		color: var(--text-muted);
		pointer-events: none;
	}

	.search-input {
		width: 100%;
		padding: 12px 40px 12px 40px;
		background: var(--bg-surface);
		border: 1px solid var(--border);
		border-radius: 14px;
		color: var(--text-primary);
		font-size: 14px;
		outline: none;
		transition: border-color 0.2s, box-shadow 0.2s;
		box-sizing: border-box;
	}
	.search-input:focus {
		border-color: var(--gold-dim);
		box-shadow: 0 0 0 3px var(--gold-glow);
	}
	.search-input::placeholder { color: var(--text-muted); }

	.search-clear {
		position: absolute;
		right: 12px;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 24px; height: 24px;
		border: none;
		background: var(--bg-elevated);
		color: var(--text-muted);
		cursor: pointer;
		border-radius: 6px;
		transition: color 0.15s;
	}
	.search-clear:hover { color: var(--text-primary); }

	.state {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 16px;
		padding: 80px 20px;
		color: var(--text-muted);
		font-size: 14px;
	}

	.state.error { color: #e88080; }

	.loading-orb {
		position: relative;
		width: 40px; height: 40px;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.orb-core {
		width: 12px; height: 12px;
		border-radius: 50%;
		background: var(--gold);
		box-shadow: 0 0 10px var(--gold-glow);
		animation: pulse 1.2s ease-in-out infinite;
	}
	.orb-ring {
		position: absolute;
		inset: 0;
		border-radius: 50%;
		border: 1.5px solid var(--gold-dim);
		animation: spin 2s linear infinite;
	}
	@keyframes pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.15); } }
	@keyframes spin { to { transform: rotate(360deg); } }

	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
		padding: 80px 20px;
		text-align: center;
		animation: fadeUp 0.4s var(--ease-out) forwards;
	}

	.empty-icon { font-size: 48px; opacity: 0.5; }

	.empty-state p {
		font-size: 16px;
		color: var(--text-secondary);
		font-weight: 500;
	}
	.empty-state p strong { color: var(--text-primary); }

	.empty-state span {
		font-size: 13px;
		color: var(--text-muted);
	}

	.sessions-list {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.session-card {
		display: flex;
		align-items: center;
		gap: 4px;
		background: var(--bg-surface);
		border: 1px solid var(--border);
		border-radius: 14px;
		transition: border-color 0.2s, box-shadow 0.2s, transform 0.2s;
		animation: fadeUp 0.3s var(--ease-out) both;
		opacity: 0;
	}

	.session-card:hover {
		border-color: var(--border-bright);
		transform: translateX(2px);
		box-shadow: 0 4px 20px rgba(0,0,0,0.2);
	}

	.session-card.confirm { border-color: rgba(220,50,50,0.4); }

	.session-main {
		display: flex;
		align-items: center;
		gap: 14px;
		flex: 1;
		padding: 14px 16px;
		background: transparent;
		border: none;
		cursor: pointer;
		text-align: left;
		color: var(--text-primary);
		min-width: 0;
	}

	.session-icon {
		width: 44px; height: 44px;
		border-radius: 12px;
		background: var(--gold-glow2);
		border: 1px solid var(--border);
		color: var(--gold);
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		transition: background 0.2s;
	}

	.session-card:hover .session-icon {
		background: var(--gold-glow);
		border-color: var(--border-bright);
	}

	.session-info { flex: 1; min-width: 0; }

	.session-title {
		font-size: 15px;
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		cursor: text;
		transition: color 0.15s;
	}
	.session-title:hover { color: var(--gold); }

	.rename-input {
		width: 100%;
		background: var(--bg-elevated);
		border: 1px solid var(--gold);
		border-radius: 6px;
		color: var(--text-primary);
		font-size: 15px;
		font-weight: 600;
		padding: 2px 8px;
		outline: none;
		box-sizing: border-box;
	}

	.session-meta { display: flex; align-items: center; gap: 8px; margin-top: 3px; }

	.session-date {
		font-size: 12px;
		color: var(--text-muted);
		cursor: default;
	}

	.chevron { color: var(--text-muted); flex-shrink: 0; transition: color 0.15s; }
	.session-card:hover .chevron { color: var(--gold); }

	.delete-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 36px; height: 36px;
		margin-right: 10px;
		border-radius: 10px;
		border: none;
		background: transparent;
		color: var(--text-muted);
		cursor: pointer;
		transition: background 0.15s, color 0.15s;
		flex-shrink: 0;
	}
	.delete-btn:hover { background: rgba(220,50,50,0.15); color: #e88080; }

	.delete-confirm {
		display: flex;
		align-items: center;
		gap: 5px;
		margin-right: 10px;
		padding: 6px 12px;
		border-radius: 10px;
		border: 1px solid rgba(220,50,50,0.4);
		background: rgba(220,50,50,0.1);
		color: #e88080;
		font-size: 12px;
		font-weight: 600;
		cursor: pointer;
		flex-shrink: 0;
		transition: background 0.15s;
	}
	.delete-confirm:hover { background: rgba(220,50,50,0.2); }

	.search-count {
		text-align: center;
		font-size: 12px;
		color: var(--text-muted);
		margin-top: 16px;
		font-family: var(--font-mono);
	}

	@keyframes fadeUp {
		from { opacity: 0; transform: translateY(12px); }
		to   { opacity: 1; transform: translateY(0); }
	}
</style>