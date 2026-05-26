<script lang="ts">
	import { uiStore } from '$lib/stores/ui.svelte';
	import ChatView from '$lib/components/ChatView.svelte';
	import SessionsView from '$lib/components/SessionsView.svelte';
	import MemoryView from '$lib/components/MemoryView.svelte';
	import SettingsView from '$lib/components/SettingsView.svelte';
	import ProfilesView from '$lib/components/ProfilesView.svelte';
	import KanbanView from '$lib/components/KanbanView.svelte';
	import AnalyticsView from '$lib/components/AnalyticsView.svelte';
</script>

{#if uiStore.activeView === 'chat'}
	<ChatView />
{:else if uiStore.activeView === 'sessions'}
	<SessionsView />
{:else if uiStore.activeView === 'memory'}
	<MemoryView />
{:else if uiStore.activeView === 'settings'}
	<SettingsView />
{:else if uiStore.activeView === 'profiles'}
	<ProfilesView />
{:else if uiStore.activeView === 'kanban'}
	<KanbanView />
{:else if uiStore.activeView === 'analytics'}
	<AnalyticsView />
{/if}
