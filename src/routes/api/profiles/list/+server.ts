import type { RequestHandler } from './$types';
import { execSync } from 'child_process';
import { readdirSync, statSync } from 'fs';
import { join } from 'path';

const HERMES_PROFILES = '/home/trevo/.hermes/profiles';

export const GET: RequestHandler = async () => {
	try {
		const names = execSync(`ls -1 ${HERMES_PROFILES}`, { encoding: 'utf8' })
			.trim()
			.split('\n')
			.filter(Boolean);

		const profiles = names.map(name => {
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
				const memDir = readdirSync(memPath);
				memoryCount = memDir.filter(f => !f.starts('.')).length;
			} catch { /* */ }

			try {
				const skillsPath = join(p, 'skills');
				const skillsDir = readdirSync(skillsPath);
				skillsCount = skillsDir.filter(f => !f.starts('.')).length;
			} catch { /* */ }

			return { name, path: p, isDefault: name === 'default', created, memoryCount, skillsCount };
		});

		return new Response(JSON.stringify(profiles), {
			headers: {
				'Content-Type': 'application/json',
				'Access-Control-Allow-Origin': '*'
			}
		});
	} catch (e) {
		return new Response(JSON.stringify({ error: 'Failed to list profiles' }), {
			status: 500,
			headers: {
				'Content-Type': 'application/json',
				'Access-Control-Allow-Origin': '*'
			}
		});
	}
};
