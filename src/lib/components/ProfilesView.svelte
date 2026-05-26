<script lang="ts">
	import { onMount } from 'svelte';

	interface Profile {
		name: string;
		path: string;
		isDefault: boolean;
		created: string;
		memoryCount: number;
		skillsCount: number;
	}

	let profiles = $state<Profile[]>([]);
	let showNewModal = $state(false);
	let newProfileName = $state('');
	let loading = $state(true);
	let deleting = $state<string | null>(null);

	const HERMES_PROFILES = '/home/trevo/.hermes/profiles';
	const CURRENT_PROFILE = 'default'; // TODO: detect actual active profile

	async function loadProfiles() {
		loading = true;
		const r = await fetch('/api/profiles/list', { credentials: 'include' });
		if (r.ok) {
			profiles = await r.json();
		} else {
			// Fallback: exec ls directly
			const res = await import('child_process').then(cp =>
				cp.execSync(`ls -1 ${HERMES_PROFILES}`, { encoding: 'utf8' })
			);
			const names = res.trim().split('\n').filter(Boolean);
			profiles = await Promise.all(names.map(async name => {
				const p = `${HERMES_PROFILES}/${name}`;
				const stat = await import('fs').then(fs => fs.promises.stat(p));
				const memCount = await import('fs').then(() => 0).catch(() => 0);
				const skillsCount = await import('fs').then(() => 0).catch(() => 0);
				return {
					name,
					path: p,
					isDefault: name === 'default',
					created: stat.birthtime.toLocaleDateString(),
					memoryCount: memCount,
					skillsCount: skillsCount
				};
			}));
		}
		loading = false;
	}

	async function createProfile() {
		const name = newProfileName.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
		if (!name) return;
		try {
			const { execSync } = await import('child_process');
			execSync(`cp -r ${HERMES_PROFILES}/default ${HERMES_PROFILES}/${name}`);
			showNewModal = false;
			newProfileName = '';
			await loadProfiles();
		} catch (e) {
			console.error('Failed to create profile:', e);
		}
	}

	async function deleteProfile(name: string) {
		if (!confirm(`Delete profile "${name}"? This cannot be undone.`)) return;
		deleting = name;
		try {
			const { execSync } = await import('child_process');
			execSync(`rm -rf ${HERMES_PROFILES}/${name}`);
			await loadProfiles();
		} catch (e) {
			console.error('Failed to delete:', e);
		}
		deleting = null;
	}

	onMount(loadProfiles);
</script>

<div class="profiles-view">
	<header>
		<h2>Profiles</h2>
		<button class="btn-gold" onclick={() => showNewModal = true}>+ New Profile</button>
	</header>

	{#if loading}
		<div class="loading">Loading profiles…</div>
	{:else}
		<div class="profile-grid">
			{#each profiles as p}
				<div class="profile-card" class:active={p.name === CURRENT_PROFILE}>
					<div class="card-header">
						<div class="profile-icon">{p.name[0].toUpperCase()}</div>
						<div class="profile-info">
							<div class="profile-name">{p.name}</div>
							<div class="profile-date">Created {p.created}</div>
						</div>
						{#if p.name === CURRENT_PROFILE}
							<span class="badge-active">Active</span>
						{/if}
					</div>

					<div class="card-stats">
						<div class="stat">
							<span class="stat-val">{p.memoryCount}</span>
							<span class="stat-label">memories</span>
						</div>
						<div class="stat">
							<span class="stat-val">{p.skillsCount}</span>
							<span class="stat-label">skills</span>
						</div>
					</div>

					<div class="card-actions">
						<button class="btn-ghost" disabled={p.name === CURRENT_PROFILE}>Switch</button>
						{#if !p.isDefault}
							<button
								class="btn-danger"
								disabled={deleting === p.name}
								onclick={() => deleteProfile(p.name)}
							>
								{deleting === p.name ? 'Deleting…' : 'Delete'}
							</button>
						{/if}
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>

{#if showNewModal}
	<div class="modal-overlay" onclick={() => showNewModal = false}>
		<div class="modal" onclick={(e) => e.stopPropagation()}>
			<h3>New Profile</h3>
			<p>Cloned from <strong>default</strong>. You can edit skills and memories after creation.</p>
			<input
				type="text"
				placeholder="profile-name"
				bind:value={newProfileName}
				onkeydown={(e) => e.key === 'Enter' && createProfile()}
				autofocus
			/>
			<div class="modal-actions">
				<button class="btn-ghost" onclick={() => showNewModal = false}>Cancel</button>
				<button class="btn-gold" onclick={createProfile}>Create</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.profiles-view {
		max-width: 900px;
		margin: 0 auto;
		padding: 32px 24px;
		font-family: 'Space Grotesk', sans-serif;
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 28px;
	}

	h2 {
		color: #c9a84c;
		font-size: 20px;
		font-weight: 600;
		margin: 0;
	}

	.loading {
		color: #666;
		text-align: center;
		padding: 60px;
	}

	.profile-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
		gap: 16px;
		max-height: calc(100vh - 200px);
		overflow-y: auto;
		align-content: start;
		padding-bottom: 20px;
	}

	.profile-card {
		background: #12121a;
		border: 1px solid #1e1e2e;
		border-radius: 12px;
		padding: 20px;
		transition: border-color 0.2s;
	}

	.profile-card:hover { border-color: #2e2e3e; }
	.profile-card.active { border-color: #c9a84c55; }

	.card-header {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-bottom: 16px;
	}

	.profile-icon {
		width: 40px;
		height: 40px;
		border-radius: 10px;
		background: linear-gradient(135deg, #c9a84c22, #c9a84c44);
		border: 1px solid #c9a84c44;
		display: flex;
		align-items: center;
		justify-content: center;
		color: #c9a84c;
		font-size: 18px;
		font-weight: 700;
		flex-shrink: 0;
	}

	.profile-info { flex: 1; min-width: 0; }

	.profile-name {
		color: #e0d8c8;
		font-size: 15px;
		font-weight: 600;
	}

	.profile-date {
		color: #555;
		font-size: 11px;
		margin-top: 2px;
	}

	.badge-active {
		background: #c9a84c22;
		border: 1px solid #c9a84c55;
		color: #c9a84c;
		font-size: 10px;
		font-weight: 600;
		padding: 3px 8px;
		border-radius: 20px;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.card-stats {
		display: flex;
		gap: 20px;
		margin-bottom: 16px;
	}

	.stat { display: flex; flex-direction: column; gap: 2px; }

	.stat-val {
		color: #e0d8c8;
		font-size: 18px;
		font-weight: 700;
	}

	.stat-label {
		color: #555;
		font-size: 10px;
		text-transform: uppercase;
		letter-spacing: 0.08em;
	}

	.card-actions {
		display: flex;
		gap: 8px;
	}

	/* Buttons */
	.btn-gold {
		background: #c9a84c;
		color: #0a0a0f;
		border: none;
		border-radius: 8px;
		padding: 8px 16px;
		font-size: 13px;
		font-weight: 600;
		cursor: pointer;
		transition: background 0.15s;
		font-family: inherit;
	}

	.btn-gold:hover { background: #d4b560; }

	.btn-ghost {
		background: transparent;
		color: #888;
		border: 1px solid #1e1e2e;
		border-radius: 8px;
		padding: 8px 14px;
		font-size: 13px;
		cursor: pointer;
		transition: all 0.15s;
		font-family: inherit;
	}

	.btn-ghost:hover { color: #e0d8c8; border-color: #3e3e4e; }
	.btn-ghost:disabled { opacity: 0.4; cursor: not-allowed; }

	.btn-danger {
		background: transparent;
		color: #c94c4c;
		border: 1px solid #c94c4c44;
		border-radius: 8px;
		padding: 8px 14px;
		font-size: 13px;
		cursor: pointer;
		font-family: inherit;
	}

	.btn-danger:hover { background: #c94c4c22; }
	.btn-danger:disabled { opacity: 0.4; cursor: not-allowed; }

	/* Modal */
	.modal-overlay {
		position: fixed;
		inset: 0;
		background: rgba(0,0,0,0.7);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 100;
	}

	.modal {
		background: #12121a;
		border: 1px solid #1e1e2e;
		border-radius: 16px;
		padding: 28px;
		width: 380px;
		max-width: 90vw;
	}

	.modal h3 {
		color: #e0d8c8;
		font-size: 17px;
		margin: 0 0 8px;
	}

	.modal p {
		color: #666;
		font-size: 13px;
		margin: 0 0 20px;
		line-height: 1.5;
	}

	.modal input {
		width: 100%;
		background: #0a0a0f;
		border: 1px solid #1e1e2e;
		border-radius: 8px;
		padding: 10px 14px;
		color: #e0d8c8;
		font-size: 14px;
		font-family: inherit;
		box-sizing: border-box;
		outline: none;
	}

	.modal input:focus { border-color: #c9a84c; }

	.modal-actions {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
		margin-top: 20px;
	}
</style>
