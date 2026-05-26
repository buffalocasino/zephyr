import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

const OLLAMA_HOST = 'http://172.23.128.1:11434';

export const GET: RequestHandler = async () => {
	try {
		const res = await fetch(`${OLLAMA_HOST}/api/tags`);
		if (!res.ok) return json({ error: res.statusText }, { status: res.status });
		const data = await res.json();
		return json(data, {
			headers: { 'Access-Control-Allow-Origin': '*' }
		});
	} catch (e) {
		return json({ error: 'Ollama unavailable' }, { status: 502 });
	}
};
