<script lang="ts">
	import type { MemoryEntry } from '$lib/memory/sources';

	interface Props {
		entries: MemoryEntry[];
	}

	let { entries }: Props = $props();

	// Bucket memories by primary concept
	let conceptBuckets = $derived(() => {
		const buckets = new Map<string, { entries: MemoryEntry[]; newest: string; strength: number }>();
		for (const e of entries) {
			const key = e.concepts[0] || 'uncategorized';
			const existing = buckets.get(key);
			if (existing) {
				existing.entries.push(e);
				if (e.updatedAt > existing.newest) existing.newest = e.updatedAt;
				existing.strength += e.strength;
			} else {
				buckets.set(key, { entries: [e], newest: e.updatedAt, strength: e.strength });
			}
		}
		return [...buckets.entries()]
			.map(([topic, data]) => ({
				topic,
				count: data.entries.length,
				newest: data.newest,
				strength: data.strength,
				avgStrength: data.strength / data.entries.length,
				types: [...new Set(data.entries.map(e => e.type))]
			}))
			.sort((a, b) => b.count - a.count);
	});

	let maxCount = $derived(Math.max(...conceptBuckets().map(b => b.count), 1));

	function heatColor(count: number): string {
		const t = count / maxCount;
		// Cold (dark) → Hot (gold) gradient
		if (t < 0.15) return '#1a1a28';
		if (t < 0.3) return '#2a2218';
		if (t < 0.5) return '#4a3820';
		if (t < 0.7) return '#8a6020';
		if (t < 0.85) return '#c08030';
		return '#c9a84c';
	}

	function recencyColor(newest: string): string {
		const age = Date.now() - new Date(newest).getTime();
		const days = age / 86400000;
		if (days < 1) return '#4cc99d';
		if (days < 7) return '#4c9dc9';
		if (days < 30) return '#9d4cc9';
		return '#444';
	}

	let hovered = $state<string | null>(null);
</script>

<div class="heatmap-wrap">
	<div class="heatmap-header">
		<span>{entries.length} memories · {conceptBuckets().length} topics</span>
	</div>
	<div class="heatmap-grid">
		{#each conceptBuckets() as bucket}
			<div
				class="heatmap-cell"
				class:hovered={hovered === bucket.topic}
				style="background: {heatColor(bucket.count)};"
				role="button"
				tabindex="0"
				onmouseenter={() => hovered = bucket.topic}
				onmouseleave={() => hovered = null}
				onfocus={() => hovered = bucket.topic}
				onblur={() => hovered = null}
			>
				<div class="cell-topic">{bucket.topic}</div>
				<div class="cell-count">{bucket.count}</div>
				<div class="cell-strength">
					<div class="strength-bar" style="width: {(bucket.avgStrength / 10) * 100}%;"></div>
				</div>
				<div class="cell-recency" style="background: {recencyColor(bucket.newest)};"></div>
			</div>
		{/each}
	</div>
	{#if hovered}
		{@const hov = conceptBuckets().find(b => b.topic === hovered)}
		{#if hov}
			<div class="heatmap-tooltip">
				<strong>{hov.topic}</strong>
				<span>{hov.count} memories</span>
				<span>avg strength: {hov.avgStrength.toFixed(1)}</span>
				<span>newest: {new Date(hov.newest).toLocaleDateString()}</span>
				<div class="tooltip-types">{hov.types.join(', ')}</div>
			</div>
		{/if}
	{/if}
</div>

<style>
	.heatmap-wrap {
		height: 100%;
		display: flex;
		flex-direction: column;
		background: #0a0a0f;
		padding: 16px;
		gap: 14px;
		overflow: hidden;
	}
	.heatmap-header {
		font-size: 12px;
		color: #555;
		padding-left: 4px;
	}
	.heatmap-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(80px, 1fr));
		gap: 4px;
		flex: 1;
		overflow-y: auto;
		align-content: start;
	}
	.heatmap-cell {
		border-radius: 8px;
		padding: 10px 8px 8px;
		display: flex;
		flex-direction: column;
		gap: 4px;
		position: relative;
		transition: transform 0.15s, filter 0.15s;
		cursor: default;
		overflow: hidden;
	}
	.heatmap-cell.hovered {
		transform: scale(1.08);
		filter: brightness(1.3);
		z-index: 2;
	}
	.cell-topic {
		font-size: 10px;
		font-weight: 600;
		color: #c8c0b0;
		text-overflow: ellipsis;
		overflow: hidden;
		white-space: nowrap;
	}
	.cell-count {
		font-size: 18px;
		font-weight: 700;
		color: #e8e0c8;
		line-height: 1;
	}
	.cell-strength {
		height: 3px;
		background: rgba(255,255,255,0.1);
		border-radius: 2px;
		overflow: hidden;
	}
	.strength-bar {
		height: 100%;
		background: linear-gradient(90deg, #c9a84c, #e8c060);
		border-radius: 2px;
		transition: width 0.3s;
	}
	.cell-recency {
		position: absolute;
		top: 6px;
		right: 6px;
		width: 6px;
		height: 6px;
		border-radius: 50%;
	}
	.heatmap-tooltip {
		position: fixed;
		bottom: 20px;
		left: 50%;
		transform: translateX(-50%);
		background: rgba(18, 18, 26, 0.98);
		border: 1px solid #2a2a3a;
		border-radius: 10px;
		padding: 12px 18px;
		display: flex;
		align-items: center;
		gap: 16px;
		font-size: 12px;
		color: #aaa;
		pointer-events: none;
		white-space: nowrap;
	}
	.heatmap-tooltip strong {
		color: #c9a84c;
		font-size: 14px;
	}
	.heatmap-tooltip .tooltip-types {
		color: #6a6a8a;
		font-size: 11px;
	}
</style>
