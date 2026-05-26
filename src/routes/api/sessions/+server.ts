import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import * as fs from 'fs';
import * as path from 'path';

const SESSIONS_DIR = path.join(process.cwd(), '.sessions');
const IS_VERCEL = process.env.VERCEL === 'true' || process.env.AWS_REGION !== undefined;

function ensureDir() {
	if (!fs.existsSync(SESSIONS_DIR)) {
		fs.mkdirSync(SESSIONS_DIR, { recursive: true });
	}
}

function sessionPath(id: string) {
	return path.join(SESSIONS_DIR, `${id}.json`);
}

export const GET: RequestHandler = async ({ url }) => {
	if (IS_VERCEL) {
		return json(sessionsFromLocalStorage(url), { headers: { 'Access-Control-Allow-Origin': '*' } });
	}
	ensureDir();
	const id = url.searchParams.get('id');

	if (id) {
		const file = sessionPath(id);
		if (!fs.existsSync(file)) return json({ error: 'not found' }, { status: 404 });
		const data = JSON.parse(fs.readFileSync(file, 'utf-8'));
		return json(data);
	}

	const files = fs.readdirSync(SESSIONS_DIR).filter(f => f.endsWith('.json'));
	const sessions = files
		.map(f => {
			try {
				const data = JSON.parse(fs.readFileSync(path.join(SESSIONS_DIR, f), 'utf-8'));
				return { id: data.id, title: data.title, created_at: data.created_at, updated_at: data.updated_at };
			} catch { return null; }
		})
		.filter(Boolean)
		.sort((a, b) => (b?.updated_at ?? 0) - (a?.updated_at ?? 0));

	return json(sessions);
};

export const POST: RequestHandler = async ({ request }) => {
	if (IS_VERCEL) {
		return json({ error: 'Session storage not available on cloud deployment' }, { status: 503 });
	}
	ensureDir();
	const body = await request.json();
	const { id, title, messages } = body;

	if (!id) return json({ error: 'id required' }, { status: 400 });

	const now = Date.now();
	const existing = fs.existsSync(sessionPath(id));
	let created_at = now;
	if (existing) {
		try {
			created_at = JSON.parse(fs.readFileSync(sessionPath(id), 'utf-8')).created_at;
		} catch { /* keep now */ }
	}
	const data = {
		id,
		title: title || 'Untitled',
		messages: messages || [],
		created_at,
		updated_at: now
	};

	fs.writeFileSync(sessionPath(id), JSON.stringify(data, null, 2));
	return json({ ok: true, id, updated_at: data.updated_at });
};

export const DELETE: RequestHandler = async ({ url }) => {
	if (IS_VERCEL) {
		return json({ error: 'Session storage not available on cloud deployment' }, { status: 503 });
	}
	const id = url.searchParams.get('id');
	if (!id) return json({ error: 'id required' }, { status: 400 });
	const file = sessionPath(id);
	if (fs.existsSync(file)) fs.unlinkSync(file);
	return json({ ok: true });
};

export const OPTIONS: RequestHandler = async () => {
	return new Response(null, {
		status: 204,
		headers: {
			'Access-Control-Allow-Origin': '*',
			'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
			'Access-Control-Allow-Headers': 'Content-Type, Authorization'
		}
	});
};

function sessionsFromLocalStorage(url: URL): unknown[] {
	const id = url.searchParams.get('id');
	if (id) return [];
	return [];
}