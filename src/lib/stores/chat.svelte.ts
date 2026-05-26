// Chat state — shared across components via Svelte 5 $state rune
import type { Message } from '$lib/api/hermes';

function createChatStore() {
	let messages = $state<Message[]>([]);
	let sessionId = $state<string | null>(null);
	let loading = $state(false);
	let error = $state<string | null>(null);
	let audioPlaying = $state(false);

	return {
		get messages() { return messages; },
		get sessionId() { return sessionId; },
		get loading() { return loading; },
		get error() { return error; },
		get audioPlaying() { return audioPlaying; },

		// Context stats
		get tokenEstimate() {
			return messages.reduce((acc, m) => acc + Math.ceil(m.content.length / 4), 0);
		},
		get messageCount() { return messages.length; },
		get timeSpan() {
			if (messages.length < 2) return null;
			const first = messages.find(m => m.timestamp);
			const last = [...messages].reverse().find(m => m.timestamp);
			if (!first?.timestamp || !last?.timestamp) return null;
			return { start: first.timestamp, end: last.timestamp };
		},

		setMessages(msgs: Message[]) { messages = msgs; },
		setSessionId(id: string) { sessionId = id; },
		setLoading(v: boolean) { loading = v; },
		setError(e: string | null) { error = e; },
		setAudioPlaying(v: boolean) { audioPlaying = v; },

		addMessage(msg: Message) { messages = [...messages, msg]; },

		clear() {
			messages = [];
			sessionId = null;
			error = null;
		}
	};
}

export const chatStore = createChatStore();