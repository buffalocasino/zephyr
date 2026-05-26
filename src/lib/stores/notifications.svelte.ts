// Web Push notification state
function createNotificationStore() {
	let permission = $state<NotificationPermission>('default');
	let subscription = $state<PushSubscription | null>(null);
	let pushEnabled = $state(false);

	// Load saved preference
	if (typeof localStorage !== 'undefined') {
		const saved = localStorage.getItem('zephyr_settings');
		if (saved) {
			try {
				const s = JSON.parse(saved);
				if (s.pushEnabled !== undefined) pushEnabled = s.pushEnabled;
			} catch { /* ignore */ }
		}
	}

	function setPermission(p: NotificationPermission) {
		permission = p;
	}

	function setSubscription(sub: PushSubscription | null) {
		subscription = sub;
	}

	function setPushEnabled(v: boolean) {
		pushEnabled = v;
		if (typeof localStorage !== 'undefined') {
			const saved = localStorage.getItem('zephyr_settings');
			const current = saved ? JSON.parse(saved) : {};
			localStorage.setItem('zephyr_settings', JSON.stringify({ ...current, pushEnabled: v }));
		}
	}

	return {
		get permission() { return permission; },
		get subscription() { return subscription; },
		get pushEnabled() { return pushEnabled; },
		setPermission,
		setSubscription,
		setPushEnabled
	};
}

export const notificationStore = createNotificationStore();