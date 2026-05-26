import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

const GATEWAY_INTERNAL = 'http://127.0.0.1:8642';
const API_KEY = 'hermes-zephyr-2026';
const IS_VERCEL = process.env.VERCEL === 'true' || process.env.AWS_REGION !== undefined;

interface PushPayload {
	subscription: {
		endpoint: string;
		keys: { p256dh: string; auth: string };
	};
	data?: {
		title?: string;
		body?: string;
		tag?: string;
		url?: string;
	};
}

export const POST: RequestHandler = async ({ request }) => {
	if (IS_VERCEL) {
		return json({ error: 'Push notifications not available on cloud deployment' }, { status: 503 });
	}
	let payload: PushPayload;
	try {
		payload = await request.json();
	} catch {
		return json({ error: 'Invalid JSON' }, { status: 400 });
	}

	if (!payload.subscription?.endpoint) {
		return json({ error: 'Missing subscription endpoint' }, { status: 400 });
	}

	// Forward to Hermes gateway which has web-push configured
	// The gateway handles sending to the push service (FCM, etc.)
	try {
		const res = await fetch(`${GATEWAY_INTERNAL}/v1/push/send`, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'Authorization': `Bearer ${API_KEY}`
			},
			body: JSON.stringify(payload)
		});

		if (!res.ok) {
			const err = await res.text().catch(() => res.statusText);
			return json({ error: `Push failed: ${err}` }, { status: 502 });
		}

		return json({ ok: true });
	} catch (err) {
		return json({ error: 'Gateway unreachable' }, { status: 503 });
	}
};