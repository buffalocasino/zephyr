import type { RequestHandler } from './$types';
import { execSync } from 'child_process';
import { readdirSync, statSync } from 'fs';
import { join } from 'path';

const HERMES_PROFILES = '/home/trevo/.hermes/profiles';
const IS_VERCEL = process.env.VERCEL === 'true' || process.env.AWS_REGION !== undefined;

function json(data: unknown, init?: ResponseInit): Response {
	return new Response(JSON.stringify(data), {
		...init,
		headers: {
			'Content-Type': 'application/json',
			'Access-Control-Allow-Origin': '*',
			...(init?.headers as Record<string, string> | undefined)
		}
	});
}

export const GET: RequestHandler = async () => {
	if (IS_VERCEL) {
		return json({ error: 'Profiles not available on cloud deployment' }, { status: 503 });
	}
	try {
		const raw = execSync(`ls -1 ${HERMES_PROFILES}`, { encoding: 'utf8' });
		const names = raw.trim().split('\n').filter(Boolean);

		const profiles = names.map((name: string) => {
			const p = join(HERMES_PROFILES, name);
			let created = '';
			let memoryCount = 0;
			let skillsCount = 0;

			try {
				const stat = statSync(p);
				created = stat.birthtime.toLocaleDateString();
			} catch { /* */ }

			try {
				const memPath = join(p, 'memories');
				const items = readdirSync(memPath) as string[];
				memoryCount = items.filter((f: string) => f.startsWith('.') === false).length;
			} catch { /* */ }

			try {
				const skillsPath = join(p, 'skills');
				const items = readdirSync(skillsPath) as string[];
				skillsCount = items.filter((f: string) => f.startsWith('.') === false).length;
			} catch { /* */ }

			return { name, path: p, isDefault: name === 'default', created, memoryCount, skillsCount };
		});

		return json(profiles);
	} catch {
		return json({ error: 'Failed to list profiles' }, { status: 500 });
	}
};

export const POST: RequestHandler = async ({ request }) => {
	if (IS_VERCEL) {
		return json({ error: 'Profiles not available on cloud deployment' }, { status: 503 });
	}
	try {
		const { name } = await request.json() as { name?: string };
		if (!name || !/^[a-z0-9-]+$/.test(name)) {
			return json({ error: 'Invalid profile name' }, { status: 400 });
		}
		execSync(`cp -r "${HERMES_PROFILES}/default" "${HERMES_PROFILES}/${name}"`, { encoding: 'utf8' });
		return json({ ok: true, name });
	} catch {
		return json({ error: 'Failed to create profile' }, { status: 500 });
	}
};

export const DELETE: RequestHandler = async ({ request }) => {
	if (IS_VERCEL) {
		return json({ error: 'Profiles not available on cloud deployment' }, { status: 503 });
	}
	try {
		const name = request.url.includes('name=')
			? new URL(request.url).searchParams.get('name')
			: null;
		if (!name || name === 'default') {
			return json({ error: 'Cannot delete default profile' }, { status: 400 });
		}
		execSync(`rm -rf "${HERMES_PROFILES}/${name}"`, { encoding: 'utf8' });
		return json({ ok: true });
	} catch {
		return json({ error: 'Failed to delete profile' }, { status: 500 });
	}
};
