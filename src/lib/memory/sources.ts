// Memory source aggregator — pulls from Mnemosyne REST + brain filesystem + agentmemory MCP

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

// Windows host IP (WSL perspective) — agentmemory REST API
const MNEMOSYNE_URL = 'http://172.23.128.1:3113';
const BRAIN_DIR = '/home/trevo/brain';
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

async function readBrainFiles(dir: string, basePath: string = ''): Promise<MemoryEntry[]> {
	const entries: MemoryEntry[] = [];
	try {
		const { readdirSync, readFileSync, statSync } = await import('fs');
		const files = readdirSync(dir, { withFileTypes: true });
		for (const file of files) {
			const fullPath = `${dir}/${file.name}`;
			if (file.isDirectory()) {
				const sub = await readBrainFiles(fullPath, basePath || file.name);
				entries.push(...sub);
			} else if (file.name.endsWith('.md')) {
				try {
					const content = readFileSync(fullPath, 'utf-8');
					const body = content.replace(/^#.*\n/, '').trim();
					const id = `brain:${Buffer.from(fullPath).toString('base64').slice(0, 16)}`;
					const stat = statSync(fullPath);
					const updatedAt = stat.mtime.toISOString();
					const concepts = basePath
						? [basePath, ...file.name.replace('.md', '').split('-')]
						: [file.name.replace('.md', '')];
					entries.push({
						id,
						content: body.slice(0, 2000),
						title: body.split('\n')[0]?.replace(/^#*\s*/, '').slice(0, 80) || file.name,
						source: 'brain',
						type: 'note',
						concepts,
						connections: [],
						strength: 5,
						updatedAt,
						filePath: fullPath,
					});
				} catch { /* skip unreadable files */ }
			}
		}
	} catch { /* skip unreadable dirs */ }
	return entries;
}

export async function fetchAllMemorySources(): Promise<MemoryEntry[]> {
	const [mnemo, agentmem, brain] = await Promise.all([
		fetchMnemosyne(),
		fetchAgentMemory(),
		readBrainFiles(BRAIN_DIR),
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
