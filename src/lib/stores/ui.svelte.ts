// UI state
function createUIStore() {
	let sidebarOpen = $state(false);
	let activeView = $state<'chat' | 'sessions' | 'memory' | 'settings' | 'profiles' | 'kanban' | 'analytics'>('chat');

	return {
		get sidebarOpen() { return sidebarOpen; },
		get activeView() { return activeView; },
		toggleSidebar() { sidebarOpen = !sidebarOpen; },
		setSidebarOpen(v: boolean) { sidebarOpen = v; },
		setView(v: 'chat' | 'sessions' | 'memory' | 'settings' | 'profiles' | 'kanban' | 'analytics') { activeView = v; sidebarOpen = false; }
	};
}

export const uiStore = createUIStore();
