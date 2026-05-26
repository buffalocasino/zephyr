<script lang="ts">
	import { onMount } from 'svelte';
	import type { MemoryEntry } from '$lib/memory/sources';

	interface Props {
		entries: MemoryEntry[];
		onNodeClick?: (entry: MemoryEntry) => void;
	}

	let { entries, onNodeClick }: Props = $props();

	let svgEl: SVGSVGElement;
	let selectedEntry = $state<MemoryEntry | null>(null);
	let width = $state(800);
	let height = $state(600);

	// D3 forces — imported lazily
	let d3: typeof import('d3') | null = null;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let simulation: any = null;

	const TYPE_COLORS: Record<string, string> = {
		fact: '#c9a84c',
		preference: '#4c9dc9',
		pattern: '#4cc99d',
		architecture: '#9d4cc9',
		bug: '#c94c4c',
		workflow: '#4cc9c9',
		note: '#888888',
	};

	function nodeColor(e: MemoryEntry): string {
		const base = TYPE_COLORS[e.type] ?? '#666666';
		return e.source === 'mnemosyne' ? base : base + '88';
	}

	function nodeRadius(e: MemoryEntry): number {
		return 5 + (e.strength / 10) * 12;
	}

	async function initGraph() {
		if (!svgEl || entries.length === 0) return;

		d3 = await import('d3');
		const svg = d3.select(svgEl);
		svg.selectAll('*').remove();

		const rect = svgEl.parentElement!.getBoundingClientRect();
		width = rect.width || 800;
		height = rect.height || 600;

		// Nodes & edges
		type SimNode = MemoryEntry & d3.SimulationNodeDatum;
		type SimLink = { source: SimNode; target: SimNode };

		const nodes: SimNode[] = entries.map(n => ({ ...n }));
		const nodeMap = new Map(nodes.map(n => [n.id, n]));

		const links: SimLink[] = [];
		for (const n of nodes) {
			for (const rid of n.connections) {
				const target = nodeMap.get(rid);
				if (target) links.push({ source: n, target });
			}
		}

		// Canvas for glow
		const defs = svg.append('defs');
		const filter = defs.append('filter').attr('id', 'glow').attr('x', '-50%').attr('y', '-50%').attr('width', '200%').attr('height', '200%');
		filter.append('feGaussianBlur').attr('stdDeviation', '3').attr('result', 'blur');
		const merge = filter.append('feMerge');
		merge.append('feMergeNode').attr('in', 'blur');
		merge.append('feMergeNode').attr('in', 'SourceGraphic');

		// Zoom
		const g = svg.append('g');
		svg.call(d3.zoom<SVGSVGElement, unknown>().scaleExtent([0.3, 3]).on('zoom', (event) => {
			g.attr('transform', event.transform);
		}) as never);

		// Edges
		g.append('g').selectAll('line')
			.data(links)
			.join('line')
			.attr('stroke', '#2a2a3a')
			.attr('stroke-width', 1)
			.attr('stroke-opacity', 0.6);

		// Nodes
		const nodeGs = g.append('g').selectAll<SVGGElement, SimNode>('g.node')
			.data(nodes)
			.join('g')
			.attr('class', 'node')
			.style('cursor', 'pointer')
			.call(d3.drag<SVGGElement, SimNode>().on('start', (event, d) => {
				if (!event.active) simulation?.alphaTarget(0.3).restart();
				d.fx = d.x; d.fy = d.y;
			}).on('drag', (event, d) => {
				d.fx = event.x; d.fy = event.y;
			}).on('end', (event, d) => {
				if (!event.active) simulation?.alphaTarget(0);
				d.fx = null; d.fy = null;
			}) as never);

		nodeGs.append('circle')
			.attr('r', (d: SimNode) => nodeRadius(d))
			.attr('fill', (d: SimNode) => nodeColor(d))
			.attr('filter', 'url(#glow)')
			.attr('stroke', '#0a0a0f')
			.attr('stroke-width', 1.5);

		nodeGs.append('title').text((d: SimNode) => d.title);

		nodeGs.on('click', (_event, d: SimNode) => {
			selectedEntry = d as MemoryEntry;
			onNodeClick?.(d as MemoryEntry);
		});

		// Labels for important nodes
		nodeGs.filter((d: SimNode) => d.strength >= 6)
			.append('text')
			.attr('dy', (d: SimNode) => nodeRadius(d) + 12)
			.attr('text-anchor', 'middle')
			.attr('fill', '#e0d8c8')
			.attr('font-size', '10px')
			.attr('opacity', 0.7)
			.text((d: SimNode) => (d.title || '').slice(0, 20));

		// Simulation
		simulation = d3.forceSimulation(nodes as d3.SimulationNodeDatum[])
			.force('link', d3.forceLink(links).id((d: d3.SimulationNodeDatum) => (d as SimNode).id).distance(80).strength(0.4))
			.force('charge', d3.forceManyBody().strength(-120))
			.force('center', d3.forceCenter(width / 2, height / 2))
			.force('collide', d3.forceCollide((d: d3.SimulationNodeDatum) => nodeRadius(d as SimNode) + 8));
	}

	$effect(() => {
		if (entries.length > 0 && svgEl) {
			initGraph();
		}
	});

	onMount(() => {
		const ro = new ResizeObserver(() => { if (entries.length > 0) initGraph(); });
		if (svgEl?.parentElement) ro.observe(svgEl.parentElement);
		return () => { ro.disconnect(); simulation?.stop(); };
	});
</script>

<div class="graph-wrap">
	<svg bind:this={svgEl} {width} {height}></svg>
	{#if selectedEntry}
		<div class="detail-panel">
			<button class="close-btn" onclick={() => selectedEntry = null}>×</button>
			<div class="detail-type" style="color: {TYPE_COLORS[selectedEntry.type] ?? '#888'}">{selectedEntry.type}</div>
			<div class="detail-title">{selectedEntry.title || 'Untitled'}</div>
			<div class="detail-meta">
				<span>{selectedEntry.source}</span>
				<span>strength: {selectedEntry.strength}</span>
				<span>{new Date(selectedEntry.updatedAt).toLocaleDateString()}</span>
			</div>
			<div class="detail-content">{selectedEntry.content.slice(0, 500)}{selectedEntry.content.length > 500 ? '…' : ''}</div>
			{#if selectedEntry.concepts.length > 0}
				<div class="detail-concepts">
					{#each selectedEntry.concepts as c}
						<span class="concept-tag">{c}</span>
					{/each}
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	.graph-wrap {
		position: relative;
		width: 100%;
		height: 100%;
		background: #0a0a0f;
		overflow: hidden;
	}
	svg {
		width: 100%;
		height: 100%;
		display: block;
	}
	.detail-panel {
		position: absolute;
		right: 0;
		top: 0;
		bottom: 0;
		width: 320px;
		background: rgba(18, 18, 26, 0.97);
		border-left: 1px solid #1e1e2e;
		padding: 20px 16px;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.close-btn {
		position: absolute;
		top: 12px;
		right: 12px;
		background: none;
		border: none;
		color: #666;
		font-size: 22px;
		cursor: pointer;
		line-height: 1;
	}
	.close-btn:hover { color: #c9a84c; }
	.detail-type {
		font-size: 11px;
		text-transform: uppercase;
		letter-spacing: 0.1em;
		font-weight: 600;
	}
	.detail-title {
		font-size: 15px;
		font-weight: 600;
		color: #e0d8c8;
		line-height: 1.3;
	}
	.detail-meta {
		display: flex;
		gap: 10px;
		font-size: 11px;
		color: #666;
		flex-wrap: wrap;
	}
	.detail-content {
		font-size: 13px;
		color: #aaa;
		line-height: 1.5;
		flex: 1;
	}
	.detail-concepts {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.concept-tag {
		background: #1e1e2e;
		border: 1px solid #2a2a3a;
		border-radius: 12px;
		padding: 3px 10px;
		font-size: 11px;
		color: #8888cc;
	}
</style>
