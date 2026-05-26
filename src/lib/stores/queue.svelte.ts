// Chat queue — manages sequential processing of multiple pending messages
import type { Message } from '$lib/api/hermes';

export interface QueuedMessage {
	id: string;
	content: string;
	timestamp: number;
}

export interface ChatSession {
	id: string;
	title: string;
	messages: Message[];
	createdAt: number;
	updatedAt: number;
	modelId?: string;
}

let pending = $state<QueuedMessage[]>([]);
let activeId = $state<string | null>(null);
let sessions = $state<ChatSession[]>([]);
let currentSessionId = $state<string | null>(null);

export const queueStore = {
	get pending() { return pending; },
	get activeId() { return activeId; },
	get sessions() { return sessions; },
	get currentSessionId() { return currentSessionId; },

	enqueue(text: string): string {
		const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
		pending = [...pending, { id, content: text, timestamp: Date.now() }];
		return id;
	},

	removeFromQueue(id: string) {
		pending = pending.filter(m => m.id !== id);
	},

	setActive(id: string | null) { activeId = id; },

	shift(): QueuedMessage | null {
		if (pending.length === 0) return null;
		const [first, ...rest] = pending;
		pending = rest;
		return first;
	},

	get next() { return pending[0] ?? null; },
	get hasPending() { return pending.length > 0; },
	get pendingCount() { return pending.length; },

	setSessions(s: ChatSession[]) { sessions = s; },

	setCurrentSession(id: string | null) { currentSessionId = id; },

	getOrCreate(id: string): ChatSession {
		const existing = sessions.find(s => s.id === id);
		if (existing) return existing;
		const newSession: ChatSession = {
			id,
			title: 'New session',
			messages: [],
			createdAt: Date.now(),
			updatedAt: Date.now()
		};
		sessions = [...sessions, newSession];
		return newSession;
	},

	updateSession(id: string, updates: Partial<ChatSession>) {
		sessions = sessions.map(s => s.id === id ? { ...s, ...updates, updatedAt: Date.now() } : s);
	},

	addMessageToSession(sessionId: string, msg: Message) {
		sessions = sessions.map(s => {
			if (s.id !== sessionId) return s;
			return { ...s, messages: [...s.messages, msg], updatedAt: Date.now() };
		});
	},

	clearPending() { pending = []; }
};