import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

const OLLAMA_HOST = 'http://172.23.128.1:11434';

// Proxy Ollama requests to avoid CORS — server-side, no CORS restrictions
export const POST: RequestHandler = async ({ request }) => {
	const body = await request.json();
	const { model, messages, stream } = body;

	const ollamaRes = await fetch(`${OLLAMA_HOST}/api/chat`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ model, messages, stream: false }) // no streaming through proxy
	});

	if (!ollamaRes.ok) {
		const text = await ollamaRes.text();
		return json({ error: ollamaRes.statusText }, { status: ollamaRes.status });
	}

	const data = await ollamaRes.json();
	return json(data);
};