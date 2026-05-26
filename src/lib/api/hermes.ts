const GATEWAY_URL = import.meta.env.VITE_GATEWAY_URL || '/api/gateway';

export interface Message {
	role: 'user' | 'assistant' | 'system' | 'tool';
	content: string;
	timestamp?: number;
	toolCalls?: { name: string; args?: string }[];
	audioUrl?: string; // for user voice clips
}

export interface ChatResponse {
	id: string;
	choices: { message: { role: string; content: string }; finish_reason: string }[];
}

// hermes.voice SSE event payload
export interface VoiceEvent {
	audio_url: string;
}

async function fetch_json(path: string, options?: RequestInit): Promise<unknown> {
	const res = await fetch(`${GATEWAY_URL}${path}`, {
		...options,
		headers: {
			'Content-Type': 'application/json',
			'Authorization': 'Bearer hermes-zephyr-2026',
			...options?.headers
		}
	});
	if (!res.ok) {
		const text = await res.text().catch(() => res.statusText);
		throw new Error(`${res.status} ${res.statusText}: ${text}`);
	}
	return res.json();
}

export const hermes = {
	status: () =>
		fetch_json('/v1/models') as Promise<{ data: { id: string }[] }>,

	chat: async (message: string, sessionId?: string): Promise<{ response: string; session_id: string }> => {
		const headers: Record<string, string> = {};
		if (sessionId) headers['X-Hermes-Session-Id'] = sessionId;

		const body = {
			model: 'hermes-agent',
			messages: [{ role: 'user', content: message }],
			stream: false
		};

		const data = await fetch_json('/v1/chat/completions', {
			method: 'POST',
			headers,
			body: JSON.stringify(body)
		}) as ChatResponse;

		const content = data.choices[0]?.message?.content ?? '';
		const sessId = data.id || sessionId || 'default';

		return { response: content, session_id: sessId };
	},

	chatStream: async function* (
		message: string,
		sessionId?: string,
		modelOverride?: string,
		endpointOverride?: string
	): AsyncGenerator<{ token?: string; done?: boolean; toolCalls?: { name: string; args?: string }[]; sessionId?: string; audioUrl?: string }> {
		const isOllama = endpointOverride?.includes('172.23.128.1');
		const endpoint = endpointOverride || GATEWAY_URL;
		const model = modelOverride || 'hermes-agent';

		// Ollama has restrictive CORS — don't send Hermes-auth headers or X-Hermes-Session-Id
		// directly from the browser. Use a proxy endpoint instead.
		const headers: Record<string, string> = {
			'Content-Type': 'application/json'
		};
		if (!isOllama) {
			headers['Authorization'] = 'Bearer hermes-zephyr-2026';
			if (sessionId) headers['X-Hermes-Session-Id'] = sessionId;
		}

		// Detect if this is a local Ollama model (stream supported)
		const isStreamableModel = modelOverride
			&& !modelOverride.includes('nomic') // nomic is embedding only
			&& (modelOverride.startsWith('gemma') || modelOverride.startsWith('qwen') ||
				modelOverride.startsWith('nexus') || modelOverride.startsWith('alibilge') || false);

		if (isOllama && isStreamableModel) {
			// Ollama streaming — ALWAYS use server-side proxy, never call Ollama directly from browser
			// CORS prevents direct browser→Ollama from mobile/remote clients
			try {
				const res = await fetch('/api/ollama/chat', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						model: model,
						messages: [{ role: 'user', content: message }],
						stream: true
					})
				});

				if (!res.ok) throw new Error(`Chat ${res.status}`);
				if (!res.body) throw new Error('No stream');

				const reader = res.body.getReader();
				const decoder = new TextDecoder();
				let buffer = '';
				let sessId = sessionId || 'default';

				while (true) {
					const { done, value } = await reader.read();
					if (done) break;

					buffer += decoder.decode(value, { stream: true });
					const lines = buffer.split('\n');
					buffer = lines.pop() || '';

					for (const line of lines) {
						const trimmed = line.trim();
						if (!trimmed || trimmed === '[DONE]') {
							if (trimmed === '[DONE]') { yield { done: true, sessionId: sessId }; return; }
							continue;
						}
						// Ollama streaming format: {"model":"...","created_at":"...","message":{"role":"assistant","content":"..."},"done":false}
						try {
							const chunk = JSON.parse(trimmed);
							if (chunk.message?.content) yield { token: chunk.message.content };
							if (chunk.done) { yield { done: true, sessionId: sessId }; return; }
						} catch { /* skip */ }
					}
				}
				yield { done: true, sessionId: sessId };
				return;
			} catch (streamErr) {
				// CORS or network error — fall through to proxy
				console.warn('Ollama direct failed, trying proxy:', streamErr);
			}
		}

		// Non-streaming fallback (Hermes gateway or Ollama via Zephyr proxy)
		// For /api/ollama → /api/ollama/chat; for /api/gateway → /api/gateway/v1/chat/completions
		const isProxyOllama = endpoint === '/api/ollama';
		const chatPath = isProxyOllama ? '/chat' : '/v1/chat/completions';
		const res = await fetch(`${endpoint}${chatPath}`, {
			method: 'POST',
			headers,
			body: JSON.stringify({
				model,
				messages: [{ role: 'user', content: message }],
				stream: false
			})
		});

		if (!res.ok) throw new Error(`Chat ${res.status}`);
		const data = await res.json() as ChatResponse;

		// Support both OpenAI format (choices[0].message.content) and Ollama format (message.content)
		const content = data.choices?.[0]?.message?.content ?? (data as unknown as { message?: { content?: string } }).message?.content ?? '';
		const sessId = (data as unknown as { id?: string }).id || sessionId || 'default';

		// Yield tokens word-by-word for typewriter effect
		const words = content.split(' ');
		for (let i = 0; i < words.length; i++) {
			yield { token: words[i] + (i < words.length - 1 ? ' ' : '') };
		}
		yield { done: true, sessionId: sessId };
	},

	sendMessage: (message: string, sessionId?: string) =>
		hermes.chat(message, sessionId),

	// Sessions — server-persisted with localStorage fallback
	getSessions: async (): Promise<{ id: string; title: string; created_at: number; updated_at: number }[]> => {
		try {
			const res = await fetch('/api/sessions', { headers: { 'Authorization': 'Bearer hermes-zephyr-2026' } });
			if (res.ok) return await res.json();
		} catch { /* fall through to localStorage */ }
		const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('zephyr_sessions') : null;
		return stored ? JSON.parse(stored) : [];
	},

	getSession: async (id: string): Promise<{ id: string; title: string; messages: Message[]; created_at: number; updated_at: number } | null> => {
		try {
			const res = await fetch(`/api/sessions?id=${encodeURIComponent(id)}`, { headers: { 'Authorization': 'Bearer hermes-zephyr-2026' } });
			if (res.ok) return await res.json();
		} catch { /* fall through */ }
		const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('zephyr_sessions') : null;
		const sessions: { id: string; title: string; messages: Message[]; created_at: number; updated_at: number }[] = stored ? JSON.parse(stored) : [];
		return sessions.find(s => s.id === id) ?? null;
	},

	saveSession: async (id: string, title: string, messages: Message[]) => {
		const now = Date.now();
		// Save to server
		try {
			await fetch('/api/sessions', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer hermes-zephyr-2026' },
				body: JSON.stringify({ id, title, messages })
			});
		} catch { /* non-fatal */ }
		// Keep localStorage in sync as fallback
		if (typeof localStorage === 'undefined') return;
		const stored = localStorage.getItem('zephyr_sessions');
		const sessions: { id: string; title: string; messages: Message[]; created_at: number; updated_at: number }[] = stored ? JSON.parse(stored) : [];
		const idx = sessions.findIndex(s => s.id === id);
		if (idx >= 0) {
			sessions[idx] = { ...sessions[idx], title, messages, updated_at: now };
		} else {
			sessions.push({ id, title, messages, created_at: now, updated_at: now });
		}
		localStorage.setItem('zephyr_sessions', JSON.stringify(sessions));
	},

	deleteSession: async (id: string) => {
		try {
			await fetch(`/api/sessions?id=${encodeURIComponent(id)}`, {
				method: 'DELETE',
				headers: { 'Authorization': 'Bearer hermes-zephyr-2026' }
			});
		} catch { /* non-fatal */ }
		if (typeof localStorage === 'undefined') return;
		const stored = localStorage.getItem('zephyr_sessions');
		const sessions: { id: string }[] = stored ? JSON.parse(stored) : [];
		localStorage.setItem('zephyr_sessions', JSON.stringify(sessions.filter(s => s.id !== id)));
	},

	tts: async (text: string): Promise<string | null> => {
		try {
			const res = await fetch('/api/tts', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ text, voice: 'Chloe' })
			});
			if (!res.ok) return null;
			const blob = await res.blob();
			return URL.createObjectURL(blob);
		} catch {
			return null;
		}
	},

	persistNote: async (text: string): Promise<void> => {
		await fetch_json('/v1/memory/notes', {
			method: 'POST',
			body: JSON.stringify({ text, created_at: Date.now() })
		});
	},

	runSlashCommand: async (command: string, sessionId?: string): Promise<{ ok: boolean; output: string; error?: string }> => {
		const headers: Record<string, string> = {
			'Content-Type': 'application/json',
			'Authorization': 'Bearer hermes-zephyr-2026'
		};
		if (sessionId) headers['X-Hermes-Session-Id'] = sessionId;
		const res = await fetch(`${GATEWAY_URL}/v1/assistants`, {
			method: 'POST',
			headers,
			body: JSON.stringify({ command, session_id: sessionId })
		});
		return res.json();
	}
};

export { GATEWAY_URL };
