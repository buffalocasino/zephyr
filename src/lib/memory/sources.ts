// Memory source aggregator — pulls from Mnemosyne REST + brain filesystem + agentmemory MCP
// NOTE: Brain filesystem reads are handled server-side via /api/memory.
// This file is browser-safe and must NOT import fs or child_process.

export interface MemoryEntry {
	id: string;
	content: string;
	title: string;
	source: 'mnemosyne' | 'brain' | 'agentmemory' | 'session';
	type: string;
	concepts: string[];
	connections: string[];
	strength: number;
	updatedAt: string;
	filePath?: string;
}

// Browser-safe constants
// mnemosyne/agentmemory URLs are local network IPs — browser fetches them directly
// On Vercel these will fail gracefully (try/catch returns [])

const MNEMOSYNE_URL = 'http://172.23.128.1:3113';
const AGENTMEMORY_KEY = 'trevor-hermes-memory-2026';

async function fetchMnemosyne(): Promise<MemoryEntry[]> {
	try {
		const res = await fetch(`${MNEMOSYNE_URL}/memories?limit=500`, {
			headers: { 'Authorization': `Bearer ${AGENTMEMORY_KEY}` }
		});
		if (!res.ok) return [];
		const data = await res.json() as { memories?: unknown[] };
		const raw: unknown[] = data.memories ?? [];

		return raw
			.filter((m: unknown) => {
				const mem = m as Record<string, unknown>;
				return mem.isLatest === true;
			})
			.map((m: unknown) => {
				const mem = m as Record<string, unknown>;
				const id = String(mem.id ?? '');
				const content = String(mem.content ?? '');
				const title = String(mem.title ?? content.slice(0, 80));
				const concepts = (mem.concepts as string[] ?? []).map(String);
				const connections = (mem.relatedIds as string[] ?? []).map(String);
				const strength = Number(mem.strength ?? 5);
				const updatedAt = String(mem.updatedAt ?? '');
				const type = String(mem.type ?? 'fact');
				return { id, content, title, source: 'mnemosyne' as const, type, concepts, connections, strength, updatedAt };
			});
	} catch {
		return [];
	}
}

async function fetchAgentMemory(): Promise<MemoryEntry[]> {
	// agentmemory MCP runs as stdio bridge — also has REST at the same port
	// Try Windows host IP (WSL -> Windows), fall back to localhost (if agentmemory running in WSL)
	const urls = ['http://172.23.128.1:3113', 'http://localhost:3113'];
	let lastError: unknown;
	for (const baseUrl of urls) {
		try {
			const res = await fetch(`${baseUrl}/memories?limit=500`, {
				headers: { 'Authorization': `Bearer ${AGENTMEMORY_KEY}` }
			});
			if (!res.ok) continue;
			const data = await res.json() as { memories?: unknown[] };
			const raw: unknown[] = data.memories ?? [];
			return raw
				.filter((m: unknown) => {
					const mem = m as Record<string, unknown>;
					return mem.isLatest === true;
				})
				.map((m: unknown) => {
					const mem = m as Record<string, unknown>;
					const id = `agentmem:${String(mem.id ?? '')}`;
					const content = String(mem.content ?? '');
					const title = String(mem.title ?? content.slice(0, 80));
					const concepts = (mem.concepts as string[] ?? []).map(String);
					const connections = (mem.relatedIds as string[] ?? []).map(String);
					const strength = Number(mem.strength ?? 5);
					const updatedAt = String(mem.updatedAt ?? '');
					const type = String(mem.type ?? 'fact');
					return { id, content, title, source: 'agentmemory' as const, type, concepts, connections, strength, updatedAt };
				});
		} catch (e) {
			lastError = e;
		}
	}
	console.warn('[memory/sources] agentmemory unavailable:', lastError);
	return [];
}

async function fetchBrainFromServer(): Promise<MemoryEntry[]> {
	// Brain filesystem reads are handled server-side via /api/memory
	// This avoids any fs imports in the browser bundle
	try {
		const res = await fetch('/api/memory?source=brain&limit=500');
		if (!res.ok) return [];
		const data = await res.json() as { memories?: MemoryEntry[] };
		return data.memories ?? [];
	} catch {
		return [];
	}
}

export async function fetchAllMemorySources(): Promise<MemoryEntry[]> {
	const [mnemo, agentmem, brain] = await Promise.all([
		fetchMnemosyne(),
		fetchAgentMemory(),
		fetchBrainFromServer(),
	]);

	// Deduplicate by first 120 chars of content
	const seen = new Set<string>();
	const all: MemoryEntry[] = [];
	for (const m of [...mnemo, ...agentmem, ...brain]) {
		const key = m.content.slice(0, 120).toLowerCase();
		if (!seen.has(key)) {
			seen.add(key);
			all.push(m);
		}
	}

	// Sort: strongest first, then newest
	all.sort((a, b) => b.strength - a.strength || new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
	return all;
}
