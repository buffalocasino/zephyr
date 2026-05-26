<script lang="ts">
	import { uiStore } from '$lib/stores/ui.svelte';
	import { onMount } from 'svelte';
	import { hermes } from '$lib/api/hermes';

	let connected = $state(false);
	const POLL_CONNECTED_INTERVAL = 30000;
	const POLL_DISCONNECTED_INTERVAL = 5000;
	let pollInterval: ReturnType<typeof setInterval>;

	const navItems = [
		{
			id: 'chat' as const,
			label: 'Chat',
			icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
				<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
			</svg>`
		},
		{
			id: 'sessions' as const,
			label: 'Sessions',
			icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
				<rect x="2" y="3" width="20" height="14" rx="2"/>
				<line x1="8" y1="21" x2="16" y2="21"/>
				<line x1="12" y1="17" x2="12" y2="21"/>
			</svg>`
		},
		{
			id: 'memory' as const,
			label: 'Memory',
			icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
				<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
				<polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
				<line x1="12" y1="22.08" x2="12" y2="12"/>
			</svg>`
		},
		{
			id: 'settings' as const,
			label: 'Settings',
			icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
				<circle cx="12" cy="12" r="3"/>
				<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
			</svg>`
		},
		{
			id: 'profiles' as const,
			label: 'Profiles',
			icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
				<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
				<circle cx="12" cy="7" r="4"/>
			</svg>`
		},
		{
			id: 'kanban' as const,
			label: 'Kanban',
			icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
				<rect x="3" y="3" width="7" height="18" rx="1"/>
				<rect x="14" y="3" width="7" height="12" rx="1"/>
			</svg>`
		},
		{
			id: 'analytics' as const,
			label: 'Analytics',
			icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
				<line x1="18" y1="20" x2="18" y2="10"/>
				<line x1="12" y1="20" x2="12" y2="4"/>
				<line x1="6" y1="20" x2="6" y2="14"/>
			</svg>`
		}
	] as const;

	async function checkConnection() {
		try { await hermes.status(); connected = true; }
		catch { connected = false; }
	}

	function startPolling() {
		clearInterval(pollInterval);
		pollInterval = setInterval(checkConnection, connected ? POLL_CONNECTED_INTERVAL : POLL_DISCONNECTED_INTERVAL);
	}

	onMount(() => {
		checkConnection();
		startPolling();
		return () => clearInterval(pollInterval);
	});
</script>

{#if uiStore.sidebarOpen}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="backdrop" onclick={() => uiStore.setView(uiStore.activeView)} onkeydown={() => uiStore.setView(uiStore.activeView)} role="button" tabindex="-1"></div>
{/if}

<nav class="sidebar" class:open={uiStore.sidebarOpen}>
	<!-- Logo mark -->
	<div class="sidebar-logo">
		<object type="image/svg+xml" data="/logo.svg" class="logo-mark" aria-label="Zephyr"></object>
		<div class="status-indicator" class:connected title={connected ? 'Hermes connected' : 'Hermes offline'}>
			<div class="status-ring"></div>
			<div class="status-core"></div>
		</div>
	</div>

	<!-- Nav items -->
	<div class="nav-items">
		{#each navItems as item}
			<button
				class="nav-item"
				class:active={uiStore.activeView === item.id}
				onclick={() => uiStore.setView(item.id)}
				title={item.label}
			>
				<span class="nav-icon">{@html item.icon}</span>
				<span class="nav-label">{item.label}</span>
				{#if uiStore.activeView === item.id}
					<span class="active-pip"></span>
				{/if}
			</button>
		{/each}
	</div>
</nav>

<style>
	.sidebar {
		position: fixed;
		left: 0; top: 0; bottom: 0;
		width: var(--sidebar-width);
		background: var(--bg-glass);
		backdrop-filter: blur(24px) saturate(1.4);
		-webkit-backdrop-filter: blur(24px) saturate(1.4);
		border-right: 1px solid var(--border);
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 20px 0;
		gap: 8px;
		z-index: 200;
		transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.5);
		z-index: 199;
		backdrop-filter: blur(4px);
		animation: fadeIn 0.2s ease;
	}
	@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }

	.sidebar-logo {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		margin-bottom: 16px;
		padding: 0 8px;
	}

	.logo-mark {
		width: 38px; height: 38px;
		filter: drop-shadow(0 0 10px rgba(201,168,76,0.35));
		transition: filter 0.3s;
		animation: logo-breathe 5s ease-in-out infinite;
	}
	.logo-mark:hover { filter: drop-shadow(0 0 16px rgba(201,168,76,0.55)); }

	@keyframes logo-breathe {
		0%, 100% { filter: drop-shadow(0 0 8px rgba(201,168,76,0.25)); }
		50%       { filter: drop-shadow(0 0 14px rgba(201,168,76,0.45)); }
	}

	/* Status indicator — pulsing gold dot */
	.status-indicator {
		width: 14px; height: 14px;
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.status-core {
		width: 6px; height: 6px;
		border-radius: 50%;
		background: #e88080;
		transition: background 0.4s, box-shadow 0.4s;
		position: relative;
		z-index: 2;
	}
	.status-ring {
		position: absolute;
		inset: 0;
		border-radius: 50%;
		border: 1.5px solid transparent;
		transition: border-color 0.4s;
	}
	.status-indicator.connected .status-core {
		background: var(--gold);
		box-shadow: 0 0 8px var(--gold-glow);
	}
	.status-indicator.connected .status-ring {
		border-color: var(--gold-dim);
		animation: status-pulse 2.5s ease-in-out infinite;
	}

	@keyframes status-pulse {
		0%, 100% { transform: scale(1); opacity: 0.5; }
		50%       { transform: scale(1.5); opacity: 0; }
	}

	.nav-items {
		display: flex;
		flex-direction: column;
		gap: 4px;
		width: 100%;
		padding: 0 8px;
	}

	.nav-item {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 5px;
		width: 52px;
		height: 52px;
		border-radius: 14px;
		border: none;
		background: transparent;
		color: var(--text-muted);
		cursor: pointer;
		transition: all 0.2s var(--ease-out);
		overflow: hidden;
	}

	.nav-item:hover {
		background: rgba(201,168,76,0.06);
		color: var(--text-primary);
	}

	.nav-item.active {
		background: var(--gold-glow2);
		color: var(--gold);
	}

	.nav-item.active::before {
		content: '';
		position: absolute;
		left: 0; top: 50%;
		transform: translateY(-50%);
		width: 3px; height: 55%;
		background: var(--gold);
		border-radius: 0 3px 3px 0;
		box-shadow: 0 0 10px rgba(201,168,76,0.5);
	}

	.nav-icon {
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.nav-label {
		font-size: 9px;
		font-weight: 600;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.active-pip {
		position: absolute;
		bottom: 4px;
		width: 4px; height: 4px;
		border-radius: 50%;
		background: var(--gold);
		box-shadow: 0 0 6px var(--gold);
	}

	@media (max-width: 768px) {
		.sidebar {
			transform: translateX(-100%);
			width: 260px;
			align-items: stretch;
			padding: calc(20px + env(safe-area-inset-top)) 16px calc(20px + env(safe-area-inset-bottom));
		}
		.sidebar.open { transform: translateX(0); }

		.sidebar-logo {
			flex-direction: row;
			justify-content: flex-start;
			gap: 12px;
			margin-bottom: 24px;
		}

		.nav-items { flex-direction: column; }

		.nav-item {
			flex-direction: row;
			justify-content: flex-start;
			width: 100%;
			height: 48px;
			padding: 0 16px;
			gap: 14px;
		}

		.nav-item.active::before {
			height: 50%;
		}

		.nav-label {
			font-size: 14px;
			text-transform: none;
			letter-spacing: 0;
		}

		.active-pip { display: none; }
	}
</style>