// Voice recording state — manages live mode, recording, audio levels
import { settingsStore } from './settings.svelte';

function createVoiceStore() {
	let mode = $state<'tap' | 'hold' | 'live'>('tap');
	let liveActive = $state(false);
	let recording = $state(false);
	let listening = $state(false);
	let silencePending = $state(false);
	let audioLevel = $state(0);
	let lastMode = $state<'tap' | 'hold' | 'live'>('tap');

	return {
		get mode() { return mode; },
		get liveActive() { return liveActive; },
		get recording() { return recording; },
		get listening() { return listening; },
		get silencePending() { return silencePending; },
		get audioLevel() { return audioLevel; },

		setMode(m: 'tap' | 'hold' | 'live') { mode = m; },
		setLiveActive(v: boolean) { liveActive = v; },
		setRecording(v: boolean) { recording = v; },
		setListening(v: boolean) { listening = v; },
		setSilencePending(v: boolean) { silencePending = v; },
		setAudioLevel(v: number) { audioLevel = Math.max(0, Math.min(1, v)); },

		toggleLive() {
			if (mode === 'live') {
				liveActive = false;
			} else {
				lastMode = mode;
				mode = 'live';
				liveActive = true;
			}
		},

		stopLive() {
			liveActive = false;
			mode = lastMode;
		}
	};
}

export const voiceStore = createVoiceStore();