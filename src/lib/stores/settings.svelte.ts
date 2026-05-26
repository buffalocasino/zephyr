// Settings state — shared across components via Svelte 5 $state rune
import type { Voice } from '$lib/api/constants';

function createSettingsStore() {
	let ttsEnabled = $state(true);
	let selectedVoice = $state<Voice>('Chloe');
	let pushEnabled = $state(false);

	return {
		get ttsEnabled() { return ttsEnabled; },
		get selectedVoice() { return selectedVoice; },
		get pushEnabled() { return pushEnabled; },

		setTtsEnabled(v: boolean) { ttsEnabled = v; },
		setSelectedVoice(v: Voice) { selectedVoice = v; },
		setPushEnabled(v: boolean) { pushEnabled = v; },

		load() {
			const saved = localStorage.getItem('zephyr_settings');
			if (saved) {
				try {
					const s = JSON.parse(saved);
					if (s.ttsEnabled !== undefined) ttsEnabled = s.ttsEnabled;
					if (s.voice) selectedVoice = s.voice as Voice;
					if (s.pushEnabled !== undefined) pushEnabled = s.pushEnabled;
				} catch {}
			}
		},

		save() {
			localStorage.setItem('zephyr_settings', JSON.stringify({
				ttsEnabled,
				voice: selectedVoice,
				pushEnabled
			}));
		}
	};
}

export const settingsStore = createSettingsStore();