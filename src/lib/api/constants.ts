export const TTS_VOICES = [
	'Chloe',   // en-GB-SoniaNeural
	'Mia',     // en-US-AriaNeural
	'Emma',    // en-GB-EmmaNeural
	'Grace',   // en-AU-NatashaNeural
	'Arthur',  // en-GB-RyanNeural
	'Frank',   // en-US-BrianNeural
	'Milo',    // en-US-EricNeural
	'Dean'     // en-US-AndrewNeural
] as const;

export type Voice = (typeof TTS_VOICES)[number];