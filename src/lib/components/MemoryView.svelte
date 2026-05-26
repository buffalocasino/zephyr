<script lang="ts">
	import { onMount } from 'svelte';
	import { hermes } from '$lib/api/hermes';
	import { chatStore } from '$lib/stores/chat.svelte';
	import { fetchAllMemorySources, type MemoryEntry } from '$lib/memory/sources';
	import MemoryGraph from './MemoryGraph.svelte';
	import MemoryHeatmap from './MemoryHeatmap.svelte';

	type ViewMode = 'list' | 'graph' | 'heatmap';

	let memories = $state<MemoryEntry[]>([]);
	let loading = $state(true);
	let fetchError = $state<string | null>(null);
	let searchQuery = $state('');
	let viewMode = $state<ViewMode>('list');

	// Session features
	let queryResult = $state<string | null>(null);
	let querying = $state(false);
	let queryInput = $state('');
	let summarizing = $state(false);
	let contextSummary = $state<string | null>(null);

	// Save-to-memory
	let savingNote = $state(false);
	let noteInput = $state('');
	let noteSaved = $state(false);

	let selectedEntry = $state<MemoryEntry | null>(null);

	async function loadMemories() {
		loading = true;
		fetchError = null;
		try {
			memories = await fetchAllMemorySources();
		} catch (e: unknown) {
			fetchError = e instanceof Error ? e.message : 'Failed to load memories';
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		loadMemories();
	});

	async function saveNote() {
		const text = noteInput.trim();
		if (!text || savingNote) return;
		savingNote = true;
		noteSaved = false;
		try {
			const res = await fetch('/api/memory', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ content: text, type: 'note', concepts: [] })
			});
			if (res.ok) {
				noteInput = '';
				noteSaved = true;
				setTimeout(() => { noteSaved = false; }, 3000);
				await loadMemories(); // refresh list
			}
		} catch (e) {
			console.error('Failed to save note:', e);
		} finally {
			savingNote = false;
		}
	}

	async function saveLastAssistantMessage() {
		const msgs = chatStore.messages;
		const lastAssistant = [...msgs].reverse().find(m => m.role === 'assistant');
		if (!lastAssistant) return;
		noteInput = lastAssistant.content.slice(0, 500);
	}

	let filtered = $derived(
		searchQuery.trim()
			? memories.filter(m =>
				m.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
				m.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
				m.concepts.some(c => c.toLowerCase().includes(searchQuery.toLowerCase()))
			  )
			: memories
	);

	// Session query (kept)
	async function queryMemory() {
		const q = queryInput.trim();
		if (!q || querying) return;
		querying = true;
		queryResult = null;
		try {
			const res = await hermes.chat(`Search your memory for: ${q}. Return the relevant facts, or say "no results".`);
			queryResult = res.response;
		} catch (e: unknown) {
			queryResult = e instanceof Error ? e.message : 'Query failed';
		} finally {
			querying = false;
		}
	}

	async function generateSummary() {
		if (summarizing) return;
		summarizing = true;
		contextSummary = null;
		try {
			const msgs = chatStore.messages;
			if (msgs.length === 0) { contextSummary = 'No messages.'; return; }
			const context = msgs.map(m => `${m.role}: ${m.content}`).join('\n');
			const res = await hermes.chat(`Summarize concisely:\n\n${context.slice(0, 3000)}`);
			contextSummary = res.response;
		} catch (e: unknown) {
			contextSummary = e instanceof Error ? e.message : 'Failed';
		} finally {
			summarizing = false;
		}
	}

	function formatDuration(ms: number): string {
		if (ms < 60000) return '<1m';
		if (ms < 3600000) return `${Math.floor(ms / 60000)}m`;
		if (ms < 86400000) return `${Math.floor(ms / 3600000)}h`;
		return `${Math.floor(ms / 86400000)}d`;
	}

	const TYPE_COLORS: Record<string, string> = {
		fact: '#c9a84c', preference: '#4c9dc9', pattern: '#4cc99d',
		architecture: '#9d4cc9', bug: '#c94c4c', workflow: '#4cc9c9', note: '#888888',
	};
</script>

<div class="memory-view">
	<div class="memory-header">
		<h2>Memory</h2>
	</div>

	<!-- Session Summary -->
	<section class="section">
		<div class="context-stats">
			<div class="stat"><span class="stat-value">{chatStore.messageCount}</span><span class="stat-label">msgs</span></div>
			<div class="stat"><span class="stat-value">{chatStore.tokenEstimate}</span><span class="stat-label">tokens</span></div>
		</div>
		<button class="summarize-btn" onclick={generateSummary} disabled={summarizing || chatStore.messageCount === 0}>
			{summarizing ? 'Summarizing…' : 'Summarize Session'}
		</button>
		{#if contextSummary}<div class="summary-box">{contextSummary}</div>{/if}
	</section>

	<!-- Save to Memory -->
	<section class="section">
		<h3 class="section-label">Save to Memory</h3>
		<div class="save-row">
			<input
				type="text"
				bind:value={noteInput}
				placeholder="Save a fact, note, or insight…"
				class="save-input"
				onkeydown={(e) => e.key === 'Enter' && saveNote()}
			/>
			<button class="save-btn" onclick={saveNote} disabled={savingNote || !noteInput.trim()}>
				{#if savingNote}<span class="spinner"></span>{:else if noteSaved}✓{:else}Save{/if}
			</button>
		</div>
		{#if noteSaved}
			<div class="save-success">Saved to agentmemory.</div>
		{/if}
	</section>

	<!-- Query Memory -->
	<section class="section">
		<h3 class="section-label">Query Hermes</h3>
		<div class="query-row">
			<input type="text" bind:value={queryInput} onkeydown={(e) => e.key === 'Enter' && queryMemory()} placeholder="Ask about stored facts…" class="query-input"/>
			<button class="query-btn" onclick={queryMemory} disabled={querying || !queryInput.trim()}>
				{#if querying}<span class="spinner"></span>{:else}<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>{/if}
			</button>
		</div>
		{#if queryResult}<div class="query-result">{queryResult}</div>{/if}
	</section>

	<!-- Memory Explorer -->
	<section class="section explorer-section">
		<div class="explorer-header">
			<h3 class="section-label">
				{#if loading}
					<span class="spinner"></span> Loading memory graph…
				{:else if fetchError}
					⚠ {memories.length} memories
				{:else}
					{memories.length} memories · {filtered.length} shown
				{/if}
			</h3>
			<div class="view-tabs">
				<button class="tab-btn" class:active={viewMode === 'list'} onclick={() => viewMode = 'list'}>List</button>
				<button class="tab-btn" class:active={viewMode === 'graph'} onclick={() => viewMode = 'graph'}>Graph</button>
				<button class="tab-btn" class:active={viewMode === 'heatmap'} onclick={() => viewMode = 'heatmap'}>Heatmap</button>
			</div>
		</div>

		{#if viewMode === 'list'}
			<input type="text" bind:value={searchQuery} placeholder="Search memories, concepts…" class="search-input"/>
			{#if fetchError}
				<div class="error-msg">{fetchError}</div>
			{:else if loading}
				<div class="memory-cards">
					{#each Array(6) as _}
						<div class="mem-card skeleton"></div>
					{/each}
				</div>
			{:else if filtered.length === 0}
				<div class="empty-msg">No memories{searchQuery ? ' matching "' + searchQuery + '"' : ''}.</div>
			{:else}
				<div class="memory-cards">
					{#each filtered as m}
						<button class="mem-card" onclick={() => selectedEntry = m}>
							<div class="mem-card-top">
								<span class="mem-type" style="color: {TYPE_COLORS[m.type] ?? '#888'}">{m.type}</span>
								<span class="mem-source">{m.source}</span>
							</div>
							<div class="mem-title">{m.title || 'Untitled'}</div>
							<div class="mem-content">{m.content.slice(0, 140)}{m.content.length > 140 ? '…' : ''}</div>
							{#if m.concepts.length > 0}
								<div class="mem-concepts">
									{#each m.concepts.slice(0, 4) as c}<span class="concept-chip">{c}</span>{/each}
								</div>
							{/if}
							<div class="mem-foot">
								<span class="mem-strength" style="color: {TYPE_COLORS[m.type] ?? '#888'}">● strength {m.strength}</span>
								<span class="mem-date">{new Date(m.updatedAt).toLocaleDateString()}</span>
							</div>
						</button>
					{/each}
				</div>
			{/if}
		{:else if viewMode === 'graph'}
			{#if memories.length > 0}
				<MemoryGraph entries={filtered} onNodeClick={(e) => selectedEntry = e} />
			{:else}
				<div class="empty-msg">No data for graph view.</div>
			{/if}
		{:else if viewMode === 'heatmap'}
			{#if memories.length > 0}
				<MemoryHeatmap entries={filtered} />
			{:else}
				<div class="empty-msg">No data for heatmap view.</div>
			{/if}
		{/if}
	</section>

	{#if selectedEntry}
		<div class="detail-overlay" role="button" tabindex="-1" onclick={() => selectedEntry = null} onkeydown={() => selectedEntry = null}></div>
		<div class="detail-panel">
			<div class="detail-header">
				<div class="detail-type" style="color: {TYPE_COLORS[selectedEntry.type] ?? '#888'}">{selectedEntry.type} · {selectedEntry.source}</div>
				<button class="detail-close" onclick={() => selectedEntry = null}>×</button>
			</div>
			<div class="detail-title">{selectedEntry.title || 'Untitled'}</div>
			<div class="detail-content">{selectedEntry.content}</div>
			{#if selectedEntry.concepts.length > 0}
				<div class="detail-concepts">
					{#each selectedEntry.concepts as c}<span class="concept-chip">{c}</span>{/each}
				</div>
			{/if}
			<div class="detail-meta">strength: {selectedEntry.strength} · {new Date(selectedEntry.updatedAt).toLocaleString()}</div>
			{#if selectedEntry.filePath}
				<div class="detail-path">{selectedEntry.filePath}</div>
			{/if}
		</div>
	{/if}
</div>

<style>
.memory-view { height: 100%; overflow-y: auto; padding: 24px 20px; }

.explorer-section {
		display: flex;
		flex-direction: column;
		gap: 12px;
		height: calc(100% - 180px);
		min-height: 300px;
	}

	.explorer-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-shrink: 0;
	}

	.view-tabs { display: flex; gap: 4px; background: #111118; padding: 3px; border-radius: 10px; }
	.tab-btn {
		padding: 6px 14px;
		background: transparent;
		border: none;
		border-radius: 7px;
		color: #666;
		font-size: 12px;
		cursor: pointer;
		transition: background 0.15s, color 0.15s;
	}
	.tab-btn.active { background: #1e1e2e; color: #c9a84c; }
	.tab-btn:hover:not(.active) { color: #999; }

	.search-input {
		flex-shrink: 0;
		background: #111118;
		border: 1px solid #1e1e2e;
		border-radius: 8px;
		padding: 8px 14px;
		color: #e0d8c8;
		font-size: 13px;
		font-family: inherit;
		outline: none;
		width: 100%;
	}
	.search-input:focus { border-color: #c9a84c44; }

	.memory-cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
		gap: 10px;
		overflow-y: auto;
		flex: 1;
		align-content: start;
		padding-bottom: 20px;
	}

	.mem-card {
		background: #12121a;
		border: 1px solid #1e1e2e;
		border-radius: 12px;
		padding: 14px;
		text-align: left;
		cursor: pointer;
		transition: border-color 0.15s, transform 0.15s;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.mem-card:hover { border-color: #c9a84c66; transform: translateY(-1px); }
	.mem-card.skeleton { height: 140px; background: linear-gradient(90deg, #12121a 0%, #1a1a24 50%, #12121a 100%); background-size: 200%; animation: shimmer 1.4s infinite; }
	@keyframes wave { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }

	.mem-card-top { display: flex; justify-content: space-between; align-items: center; }
	.mem-type { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; }
	.mem-source { font-size: 10px; color: #444; }
	.mem-title { font-size: 13px; font-weight: 600; color: #c8c0b0; line-height: 1.3; }
	.mem-content { font-size: 12px; color: #666; line-height: 1.5; flex: 1; }
	.mem-concepts { display: flex; flex-wrap: wrap; gap: 4px; }
	.concept-chip {
		background: #1a1a24;
		border: 1px solid #2a2a3a;
		border-radius: 10px;
		padding: 2px 8px;
		font-size: 10px;
		color: #6a6a8a;
	}
	.mem-foot { display: flex; justify-content: space-between; font-size: 10px; color: #444; margin-top: 4px; }

	.empty-msg { color: #444; font-size: 14px; padding: 40px 0; text-align: center; }
	.error-msg { color: #c94c4c; font-size: 13px; padding: 12px; background: rgba(201,76,76,0.1); border-radius: 8px; }

	.detail-overlay {
		position: fixed; inset: 0;
		background: rgba(0,0,0,0.5);
		z-index: 49;
	}
	.detail-panel {
		position: fixed;
		right: 0; top: 0; bottom: 0;
		width: 380px;
		background: #101018ee;
		border-left: 1px solid #1e1e2e;
		padding: 20px;
		z-index: 50;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 10px;
		backdrop-filter: blur(20px);
	}
	.detail-header { display: flex; justify-content: space-between; align-items: center; }
	.detail-type { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; }
	.detail-close { background: none; border: none; color: #555; font-size: 24px; cursor: pointer; line-height: 1; }
	.detail-close:hover { color: #c9a84c; }
	.detail-title { font-size: 17px; font-weight: 600; color: #e0d8c8; line-height: 1.3; }
	.detail-content { font-size: 13px; color: #999; line-height: 1.6; flex: 1; white-space: pre-wrap; }
	.detail-concepts { display: flex; flex-wrap: wrap; gap: 5px; }
	.detail-meta { font-size: 11px; color: #444; }
	.detail-path { font-size: 10px; color: #333; font-family: monospace; word-break: break-all; }

	.memory-header { margin-bottom: 24px; }
	.memory-header h2 { font-size: 22px; font-weight: 700; }

	.section { margin-bottom: 24px; }
	.section-label {
		font-size: 11px; font-weight: 700; letter-spacing: 0.1em;
		text-transform: uppercase; color: var(--gold-dim); margin-bottom: 10px;
	}

	.context-stats { display: flex; gap: 16px; margin-bottom: 12px; }
	.stat { display: flex; flex-direction: column; align-items: center; gap: 2px; }
	.stat-value { font-size: 22px; font-weight: 700; color: var(--gold); }
	.stat-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--text-muted); }

	.summarize-btn {
		display: flex; align-items: center; gap: 8px;
		padding: 8px 16px;
		background: var(--bg-surface); border: 1px solid var(--border);
		border-radius: 10px; color: var(--text-primary); font-size: 13px;
		cursor: pointer; transition: border-color 0.15s;
	}
	.summarize-btn:hover:not(:disabled) { border-color: var(--gold-dim); }
	.summarize-btn:disabled { opacity: 0.5; cursor: not-allowed; }
	.summary-box {
		margin-top: 10px; padding: 12px 16px;
		background: var(--bg-surface); border: 1px solid var(--border);
		border-radius: 10px; font-size: 13px; line-height: 1.6; color: var(--text-primary);
	}

	.save-row { display: flex; gap: 8px; }
	.save-input {
		flex: 1;
		background: var(--bg-surface); border: 1px solid var(--border);
		border-radius: 10px; padding: 10px 14px;
		color: var(--text-primary); font-size: 14px;
		font-family: inherit; outline: none;
	}
	.save-input:focus { border-color: var(--gold-dim); }
	.save-input::placeholder { color: var(--text-muted); }
	.save-btn {
		padding: 10px 18px;
		background: var(--gold); color: #1a1a1a; border: none;
		border-radius: 10px; font-size: 13px; font-weight: 600;
		cursor: pointer; font-family: inherit;
		min-width: 64px; display: flex; align-items: center; justify-content: center;
	}
	.save-btn:disabled { background: var(--bg-elevated); color: var(--text-muted); cursor: not-allowed; }
	.save-success { font-size: 12px; color: #4cc99d; margin-top: 6px; }

	.query-row { display: flex; gap: 8px; }
	.query-input {
		flex: 1;
		background: var(--bg-surface); border: 1px solid var(--border);
		border-radius: 10px; padding: 10px 14px;
		color: var(--text-primary); font-size: 14px;
		font-family: inherit; outline: none;
	}
	.query-input:focus { border-color: var(--gold-dim); }
	.query-input::placeholder { color: var(--text-muted); }
	.query-btn {
		width: 40px; height: 40px;
		display: flex; align-items: center; justify-content: center;
		background: var(--gold); color: #1a1a1a; border: none;
		border-radius: 10px; cursor: pointer;
	}
	.query-btn:disabled { background: var(--bg-elevated); color: var(--text-muted); }
	.query-result {
		margin-top: 12px; padding: 14px 16px;
		background: var(--bg-surface); border: 1px solid var(--border);
		border-radius: 10px; font-size: 14px; line-height: 1.6; color: var(--text-primary);
	}

	.spinner {
		width: 14px; height: 14px;
		border: 2px solid transparent; border-top-color: currentColor;
		border-radius: 50%; animation: spin 0.6s linear infinite;
	}
	@keyframes spin { to { transform: rotate(360deg); } }
</style>
