import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

const AGENTMEMORY_URL = 'http://172.23.128.1:3113';
const AGENTMEMORY_KEY = 'trevor-hermes-memory-2026';
const BRAIN_DIR = '/home/trevo/brain';
const IS_VERCEL = process.env.VERCEL === 'true' || process.env.AWS_REGION !== undefined;

export const GET: RequestHandler = async ({ url }) => {
	const limit = parseInt(url.searchParams.get('limit') || '500');

	try {
		// Fetch agentmemory (Windows host from WSL)
		const agentmem = await fetchAgentMemory(`${AGENTMEMORY_URL}/memories?limit=${limit}`);

		// Fetch brain filesystem (server-side only — can't do this from browser)
		const brain = await readBrainFiles(BRAIN_DIR);

		const all = [...agentmem, ...brain] as Array<{ content: string; strength: number; updatedAt: string }>;

		// Deduplicate by first 120 chars of content
		const seen = new Set<string>();
		const deduped: typeof all = [];
		for (const m of all) {
			const key = m.content.slice(0, 120).toLowerCase();
			if (!seen.has(key)) {
				seen.add(key);
				deduped.push(m);
			}
		}

		deduped.sort((a, b) => b.strength - a.strength ||
			new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

		return json({ memories: deduped, count: deduped.length }, {
			headers: { 'Access-Control-Allow-Origin': '*' }
		});
	} catch (e) {
		return json({ error: 'Failed to fetch memories', details: String(e) }, { status: 502 });
	}
};

export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = await request.json() as {
			content: string;
			type?: string;
			concepts?: string[];
			title?: string;
			source?: string;
		};

		const { content, type = 'note', concepts = [], title, source = 'mnemosyne' } = body;

		if (!content?.trim()) {
			return json({ error: 'content is required' }, { status: 400 });
		}

		if (source === 'brain') {
			const slug = title || content.slice(0, 60).replace(/[^a-z0-9]+/g, '-');
			const filename = `${BRAIN_DIR}/${slug}.md`;
			const fileContent = `# ${title || content.slice(0, 80)}\n\n${content}\n\n---\n*Saved from Zephyr on ${new Date().toISOString()}*`;
			try {
				const { writeFileSync } = await import('fs');
				writeFileSync(filename, fileContent, 'utf-8');
				return json({ ok: true, path: filename, id: `brain:${slug}` }, {
					headers: { 'Access-Control-Allow-Origin': '*' }
				});
			} catch (e) {
				return json({ error: 'Failed to write brain file', details: String(e) }, { status: 500 });
			}
		}

		// Default: save to agentmemory via REST API
		const res = await fetch(`${AGENTMEMORY_URL}/memories`, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'Authorization': `Bearer ${AGENTMEMORY_KEY}`
			},
			body: JSON.stringify({
				content,
				type,
				concepts,
				title,
				created_at: Date.now()
			})
		});

		if (!res.ok) {
			const err = await res.text();
			return json({ error: 'agentmemory save failed', details: err }, { status: res.status });
		}

		const saved = await res.json();
		return json({ ok: true, memory: saved }, {
			headers: { 'Access-Control-Allow-Origin': '*' }
		});
	} catch (e) {
		return json({ error: String(e) }, { status: 500 });
	}
};

// ─── Server-side helpers ───────────────────────────────────────────

async function fetchAgentMemory(url: string): Promise<unknown[]> {
	try {
		const res = await fetch(url, {
			headers: { 'Authorization': `Bearer ${AGENTMEMORY_KEY}` }
		});
		if (!res.ok) return [];
		const data = await res.json() as { memories?: unknown[] };
		return ((data.memories ?? []) as Record<string, unknown>[])
			.filter(m => m.isLatest === true)
			.map(m => {
				const id = String(m.id ?? '');
				const content = String(m.content ?? '');
				const memTitle = String(m.title ?? content.slice(0, 80));
				const memConcepts = ((m.concepts as string[]) ?? []).map(String);
				const connections = ((m.relatedIds as string[]) ?? []).map(String);
				const strength = Number(m.strength ?? 5);
				const updatedAt = String(m.updatedAt ?? '');
				const memType = String(m.type ?? 'fact');
				return { id, content, title: memTitle, source: 'agentmemory', type: memType, concepts: memConcepts, connections, strength, updatedAt };
			});
	} catch {
		return [];
	}
}

async function readBrainFiles(dir: string): Promise<unknown[]> {
	const { readdirSync, readFileSync, statSync } = await import('fs');
	const entries: unknown[] = [];
	try {
		const files = readdirSync(dir, { withFileTypes: true });
		for (const file of files) {
			const fullPath = `${dir}/${file.name}`;
			if (file.isDirectory()) {
				try {
					const sub = await readBrainFiles(fullPath);
					entries.push(...sub);
				} catch { /* skip unreadable dirs */ }
			} else if (file.name.endsWith('.md')) {
				try {
					const content = readFileSync(fullPath, 'utf-8');
					const body = content.replace(/^#.*\n/, '').trim();
					const stat = statSync(fullPath);
					const id = `brain:${Buffer.from(fullPath).toString('base64').slice(0, 16)}`;
					entries.push({
						id,
						content: body.slice(0, 2000),
						title: body.split('\n')[0]?.replace(/^#*\s*/, '').slice(0, 80) || file.name,
						source: 'brain',
						type: 'note',
						concepts: [file.name.replace('.md', '')],
						connections: [],
						strength: 5,
						updatedAt: stat.mtime.toISOString(),
						filePath: fullPath
					});
				} catch { /* skip unreadable files */ }
			}
		}
	} catch { /* skip unreadable dirs */ }
	return entries;
}
