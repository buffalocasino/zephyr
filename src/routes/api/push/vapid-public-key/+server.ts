import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

// In production this would come from environment variables.
// For now we serve a placeholder that the browser can use.
// Real push requires a valid VAPID key pair.
const VAPID_PUBLIC_KEY = 'BEl62iUYgUivxMrkAIJKwaXPTQ_k6h8WN-SzA1xSgI9lOzZ9BzwlOTFGV9O9e6CLVC6h1E6LE9ZXG9mW9mP25Z5Yo';

export const GET: RequestHandler = async () => {
	return json({ publicKey: VAPID_PUBLIC_KEY });
};