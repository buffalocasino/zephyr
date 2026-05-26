// Model store — tracks selected provider, available models, and active sessions
import type { Message } from '$lib/api/hermes';

export type Provider = 'hermes' | 'ollama';

export interface ModelInfo {
	id: string;
	provider: Provider;
	owned_by?: string;
}

// Ollama endpoint (Windows host via WSL bridge)
const OLLAMA_URL = 'http://172.23.128.1:11434/v1';

// Module-level state (works in .svelte.ts files imported by Svelte 5 components)
let provider = $state<Provider>('hermes');
let modelId = $state('hermes-agent');
let availableModels = $state<ModelInfo[]>([{ id: 'hermes-agent', provider: 'hermes' }]);
let loading = $state(false);

export const modelStore = {
	get provider() { return provider; },
	get modelId() { return modelId; },
	get availableModels() { return availableModels; },
	get loading() { return loading; },

	setProvider(p: Provider) { provider = p; },
	setModel(id: string) { modelId = id; },

	async fetchOllamaModels() {
		try {
			const res = await fetch('/api/ollama/models');
			if (res.ok) {
				const data = await res.json() as { models: { name: string }[] };
				const ollamaModels = (data.models ?? []).map((m: { name: string }) => ({
					id: m.name,
					provider: 'ollama' as Provider
				}));
				availableModels = [
					{ id: 'hermes-agent', provider: 'hermes' },
					...ollamaModels
				];
			}
		} catch {
			// keep default
		}
	},

	async fetchAll() {
		loading = true;
		try {
			// Hermes via gateway
			const res = await fetch('/api/gateway/v1/models', {
				headers: { 'Authorization': 'Bearer hermes-zephyr-2026' }
			});
			if (res.ok) {
				const data = await res.json() as { data: { id: string }[] };
				availableModels = data.data.map((m: { id: string }) => ({
					id: m.id,
					provider: 'hermes' as Provider
				}));
			}
			await modelStore.fetchOllamaModels();
		} catch {
			availableModels = [{ id: 'hermes-agent', provider: 'hermes' }];
		} finally {
			loading = false;
		}
	},

	getEndpoint(): string {
		if (provider === 'ollama') return '/api/ollama';
		return '/api/gateway';
	}
};