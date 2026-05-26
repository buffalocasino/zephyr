<script lang="ts">
	import { onMount } from 'svelte';
	import type { MemoryEntry } from '$lib/memory/sources';

	interface MemStats {
		total: number;
		bySource: Record<string, number>;
		byType: Record<string, number>;
		topConcepts: { concept: string; count: number }[];
		recents: MemoryEntry[];
	}

	let stats = $state<MemStats | null>(null);
	let loading = $state(true);
	let error = $state('');

	async function load() {
		loading = true;
		error = '';
		try {
			const r = await fetch('/api/memory');
			if (!r.ok) throw new Error(`HTTP ${r.status}`);
			const data = await r.json();
			const mems: MemoryEntry[] = data.memories ?? [];

			// Build stats
			const bySource: Record<string, number> = {};
			const byType: Record<string, number> = {};
			const conceptCounts: Record<string, number> = {};

			for (const m of mems) {
				bySource[m.source] = (bySource[m.source] || 0) + 1;
				byType[m.type] = (byType[m.type] || 0) + 1;
				for (const c of (m.concepts || [])) {
					conceptCounts[c] = (conceptCounts[c] || 0) + 1;
				}
			}

			const topConcepts = Object.entries(conceptCounts)
				.sort((a, b) => b[1] - a[1])
				.slice(0, 20)
				.map(([concept, count]) => ({ concept, count }));

			const recents = [...mems]
				.sort((a, b) => b.updatedAt - a.updatedAt)
				.slice(0, 8);

			stats = {
				total: mems.length,
				bySource,
				byType,
				topConcepts,
				recents
			};
		} catch (e: unknown) {
			error = String(e);
		}
		loading = false;
	}

	const SOURCE_COLORS: Record<string, string> = {
		mnemosyne: '#c9a84c',
		brain: '#4c9dc9',
		session: '#4cc99d',
		user: '#9d4cc9',
		agentmemory: '#c94c4c',
		agent: '#c94c4c'
	};

	const TYPE_COLORS: Record<string, string> = {
		fact: '#c9a84c',
		preference: '#4c9dc9',
		pattern: '#4cc99d',
		architecture: '#9d4cc9',
		bug: '#c94c4c',
		workflow: '#4cc9c9',
		note: '#888888'
	};

	function barWidth(val: number, max: number): string {
		return `${Math.round((val / max) * 100)}%`;
	}

	onMount(load);
</script>

<div class="analytics-view">
	<header>
		<h2>Memory Analytics</h2>
		<button class="btn-gold" onclick={load}>↻ Refresh</button>
	</header>

	{#if loading}
		<div class="loading">Loading…</div>
	{:else if error}
		<div class="error">Failed to load: {error}</div>
	{:else if stats}
		<div class="stats-grid">
			<!-- Total -->
			<div class="stat-card big">
				<div class="stat-number">{stats.total.toLocaleString()}</div>
				<div class="stat-label">Total Memories</div>
			</div>

			<!-- By Source -->
			<div class="stat-card">
				<div class="card-title">By Source</div>
				{#each Object.entries(stats.bySource) as [src, count]}
					{@const max = Math.max(...Object.values(stats.bySource))}
					<div class="bar-row">
						<span class="bar-label">
							<span class="dot" style="background:{SOURCE_COLORS[src] ?? '#888'}"></span>
							{src}
						</span>
						<span class="bar-val">{count}</span>
					</div>
					<div class="bar-track">
						<div class="bar-fill" style="width:{barWidth(count, max)};background:{SOURCE_COLORS[src] ?? '#888'}"></div>
					</div>
				{/each}
			</div>

			<!-- By Type -->
			<div class="stat-card">
				<div class="card-title">By Type</div>
				{#each Object.entries(stats.byType) as [type, count]}
					{@const max = Math.max(...Object.values(stats.byType))}
					<div class="bar-row">
						<span class="bar-label">
							<span class="dot" style="background:{TYPE_COLORS[type] ?? '#888'}"></span>
							{type}
						</span>
						<span class="bar-val">{count}</span>
					</div>
					<div class="bar-track">
						<div class="bar-fill" style="width:{barWidth(count, max)};background:{TYPE_COLORS[type] ?? '#888'}"></div>
					</div>
				{/each}
			</div>

			<!-- Top Concepts -->
			<div class="stat-card concepts-card">
				<div class="card-title">Top Concepts</div>
				<div class="concepts-wrap">
					{#each stats.topConcepts as {concept, count}}
						{@const max = stats.topConcepts[0].count}
						<div
							class="concept-chip"
							style="opacity:{0.3 + (count / max) * 0.7}"
						>
							<span class="chip-text">{concept}</span>
							<span class="chip-count">{count}</span>
						</div>
					{/each}
				</div>
			</div>

			<!-- Recent Memories -->
			<div class="stat-card recents-card">
				<div class="card-title">Recent Memories</div>
				{#each stats.recents as m}
					<div class="recent-row">
						<div class="recent-left">
							<span class="recent-type" style="color:{TYPE_COLORS[m.type] ?? '#888'}">{m.type}</span>
							<span class="recent-title">{m.title || m.content.slice(0, 50)}…</span>
						</div>
						<span class="recent-date">{new Date(m.updatedAt).toLocaleDateString()}</span>
					</div>
				{/each}
			</div>
		</div>
	{/if}
</div>

<style>
	.analytics-view {
		max-width: 1000px;
		margin: 0 auto;
		padding: 32px 24px;
		font-family: 'Space Grotesk', sans-serif;
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 28px;
	}

	h2 {
		color: #c9a84c;
		font-size: 20px;
		font-weight: 600;
		margin: 0;
	}

	.loading, .error {
		color: #666;
		text-align: center;
		padding: 60px;
	}

	.error { color: #c94c4c; }

	.stats-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 16px;
	}

	.stat-card {
		background: #12121a;
		border: 1px solid #1e1e2e;
		border-radius: 12px;
		padding: 20px;
	}

	.stat-card.big {
		grid-column: 1 / -1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding: 36px;
	}

	.stat-number {
		color: #c9a84c;
		font-size: 52px;
		font-weight: 700;
		line-height: 1;
	}

	.stat-label {
		color: #555;
		font-size: 12px;
		text-transform: uppercase;
		letter-spacing: 0.1em;
		margin-top: 8px;
	}

	.card-title {
		color: #888;
		font-size: 11px;
		text-transform: uppercase;
		letter-spacing: 0.1em;
		font-weight: 600;
		margin-bottom: 16px;
	}

	.bar-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 4px;
	}

	.bar-label {
		display: flex;
		align-items: center;
		gap: 7px;
		color: #999;
		font-size: 12px;
	}

	.dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		flex-shrink: 0;
	}

	.bar-val {
		color: #c8c0b0;
		font-size: 12px;
		font-weight: 600;
	}

	.bar-track {
		height: 3px;
		background: #1a1a24;
		border-radius: 2px;
		margin-bottom: 10px;
		overflow: hidden;
	}

	.bar-fill {
		height: 100%;
		border-radius: 2px;
		transition: width 0.4s ease;
	}

	/* Concepts */
	.concepts-card { grid-column: 1 / -1; }

	.concepts-wrap {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.concept-chip {
		background: #1a1a24;
		border: 1px solid #2a2a3a;
		border-radius: 20px;
		padding: 5px 12px;
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.chip-text {
		color: #aaa;
		font-size: 12px;
	}

	.chip-count {
		color: #c9a84c;
		font-size: 10px;
		font-weight: 700;
	}

	/* Recents */
	.recents-card { grid-column: 1 / -1; }

	.recent-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 8px 0;
		border-bottom: 1px solid #1a1a24;
	}

	.recent-row:last-child { border-bottom: none; }

	.recent-left {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
	}

	.recent-type {
		font-size: 10px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		flex-shrink: 0;
		width: 80px;
	}

	.recent-title {
		color: #888;
		font-size: 12px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.recent-date {
		color: #444;
		font-size: 10px;
		flex-shrink: 0;
		margin-left: 12px;
	}

	/* Button */
	.btn-gold {
		background: #c9a84c;
		color: #0a0a0f;
		border: none;
		border-radius: 8px;
		padding: 8px 16px;
		font-size: 13px;
		font-weight: 600;
		cursor: pointer;
		font-family: inherit;
	}

	.btn-gold:hover { background: #d4b560; }
</style>
