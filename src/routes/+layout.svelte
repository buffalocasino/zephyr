<script lang="ts">
	import '../app.css';
	import Sidebar from '$lib/components/Sidebar.svelte';
	import { uiStore } from '$lib/stores/ui.svelte';
	import { onMount } from 'svelte';

	let { children } = $props();

	onMount(() => {
		// Register service worker (only once)
		if ('serviceWorker' in navigator) {
			navigator.serviceWorker.register('/sw.js').catch(() => {});
		}
		// iOS Safari: 100dvh is wrong when keyboard opens
		// Set --vh as a custom property so mobile layouts can use it
		function setVh() {
			document.documentElement.style.setProperty('--vh', `${window.innerHeight * 0.01}px`);
		}
		setVh();
		window.addEventListener('resize', setVh, { passive: true });
		window.addEventListener('orientationchange', () => {
			// orientationchange fires before the viewport settles
			setTimeout(setVh, 100);
		});
		return () => {
			window.removeEventListener('resize', setVh);
		};

		// Initialize push notifications if enabled
		if ('PushManager' in window && 'serviceWorker' in navigator) {
			import('$lib/stores/notifications.svelte').then(({ notificationStore }) => {
				// Set current permission state
				notificationStore.setPermission(Notification.permission);

				if (notificationStore.pushEnabled && Notification.permission === 'granted') {
					import('$lib/api/push').then(({ subscribePush }) => {
						subscribePush().catch(() => {});
					});
				}
			});
		}
	});
</script>

<div class="app-shell">
	<Sidebar />

	<!-- Mobile top bar -->
	<header class="mobile-header">
		<button class="icon-btn" onclick={() => uiStore.toggleSidebar()} aria-label="Menu">
			<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<line x1="3" y1="6" x2="21" y2="6"/>
				<line x1="3" y1="12" x2="21" y2="12"/>
				<line x1="3" y1="18" x2="21" y2="18"/>
			</svg>
		</button>
		<object type="image/svg+xml" data="/logo.svg" class="mobile-logo" aria-label="Zephyr"></object>
		<div class="status-dot" title="Hermes Connected"></div>
	</header>

	<main class="main-content">
		{@render children()}
	</main>
</div>

<!-- Overlay for sidebar on mobile -->
{#if uiStore.sidebarOpen}
	<button class="sidebar-overlay" onclick={() => uiStore.setSidebarOpen(false)} aria-label="Close sidebar"></button>
{/if}

<style>
.app-shell {
	display: flex;
	height: 100%;
	height: 100dvh;
	width: 100%;
	overflow: hidden;
}

.mobile-header {
	display: none;
	position: fixed;
	top: 0;
	left: 0;
	right: 0;
	height: 56px;
	/* Extend into status bar area on iPhone */
	padding-top: env(safe-area-inset-top);
	height: calc(56px + env(safe-area-inset-top));
	background: var(--bg-base);
	border-bottom: 1px solid var(--border);
	align-items: flex-end;
	padding-bottom: 0;
	padding-left: 16px;
	padding-right: 16px;
	gap: 12px;
	z-index: 100;
}

.logo-text {
	font-size: 18px;
	font-weight: 700;
	color: var(--gold);
	letter-spacing: 0.05em;
}

.mobile-logo {
	width: 28px;
	height: 28px;
	filter: drop-shadow(0 0 4px rgba(201, 168, 76, 0.4));
}

.status-dot {
	width: 8px;
	height: 8px;
	border-radius: 50%;
	background: var(--gold);
	box-shadow: 0 0 6px var(--gold);
}

.main-content {
	flex: 1;
	overflow: hidden;
	padding-left: var(--sidebar-width);
}

@media (max-width: 768px) {
	.main-content {
		padding-left: 0;
		height: calc(var(--vh, 1vh) * 100 - 56px - env(safe-area-inset-top));
	}
}

.icon-btn {
	display: flex;
	align-items: center;
	justify-content: center;
	width: 40px;
	height: 40px;
	border-radius: 10px;
	background: transparent;
	color: var(--text-muted);
	border: none;
	cursor: pointer;
	transition: background 0.15s, color 0.15s;
	-webkit-tap-highlight-color: transparent;
}

.icon-btn:hover {
	background: var(--bg-elevated);
	color: var(--gold);
}

.sidebar-overlay {
	display: none;
	position: fixed;
	inset: 0;
	background: rgba(0,0,0,0.6);
	z-index: 150;
	backdrop-filter: blur(2px);
	border: none;
	cursor: pointer;
	-webkit-tap-highlight-color: transparent;
}

@media (max-width: 768px) {
	.mobile-header {
		display: flex;
	}
	.main-content {
		margin-top: calc(56px + env(safe-area-inset-top));
		height: calc(100% - 56px - env(safe-area-inset-top));
		padding-left: 0;
	}
	.sidebar-overlay {
		display: block;
	}
}
</style>
