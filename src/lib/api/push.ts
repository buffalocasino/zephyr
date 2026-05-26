const PUSH_KEY_PATH = '/api/push/vapid-public-key';
const PUSH_SEND_PATH = '/api/push/send';

interface SubscriptionJSON {
	endpoint: string;
	keys: { p256dh: string; auth: string };
	expirationTime?: number;
}

export async function getPublicKey(): Promise<string> {
	const res = await fetch(PUSH_KEY_PATH);
	if (!res.ok) throw new Error('Failed to fetch VAPID public key');
	const data = await res.json();
	return data.publicKey;
}

export async function subscribePush(): Promise<PushSubscription | null> {
	if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
		return null;
	}

	const registration = await navigator.serviceWorker.ready;

	// Check existing subscription
	const existing = await registration.pushManager.getSubscription();
	if (existing) {
		// Still valid — return as-is
		const subJson = existing.toJSON();
		if (subJson.expirationTime && subJson.expirationTime < Date.now()) {
			// Expired — unsubscribe and re-subscribe
			await existing.unsubscribe();
		} else {
			return existing;
		}
	}

const publicKey = await getPublicKey();
		const keyArray = urlBase64ToUint8Array(publicKey);
		const subscription = await registration.pushManager.subscribe({
			userVisibleOnly: true,
			applicationServerKey: keyArray as unknown as ArrayBuffer
		});

	return subscription;
}

export async function unsubscribePush(): Promise<void> {
	const registration = await navigator.serviceWorker.ready;
	const sub = await registration.pushManager.getSubscription();
	if (sub) {
		await sub.unsubscribe();
	}
}

export function subscriptionToJSON(sub: PushSubscription): SubscriptionJSON {
	return sub.toJSON() as SubscriptionJSON;
}

// Convert VAPID key from url-safe base64 to Uint8Array
function urlBase64ToUint8Array(base64String: string): Uint8Array {
	const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
	const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
	const rawData = atob(base64);
	const outputArray = new Uint8Array(rawData.length);
	for (let i = 0; i < rawData.length; ++i) {
		outputArray[i] = rawData.charCodeAt(i);
	}
	return outputArray;
}