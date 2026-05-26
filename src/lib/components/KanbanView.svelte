<script lang="ts">
	import { onMount } from 'svelte';

	interface Task {
		id: string;
		title: string;
		status: 'todo' | 'in-progress' | 'done';
		priority: 'low' | 'medium' | 'high';
		createdAt: number;
	}

	let tasks = $state<Task[]>([]);
	let newTitle = $state('');
	let showAdd = $state(false);
	let editing = $state<string | null>(null);

	const STORAGE_KEY = 'zephyr-kanban-tasks';

	const PRIORITY_COLORS = {
		low: '#4cc99d',
		medium: '#c9a84c',
		high: '#c94c4c'
	};

	function load() {
		try {
			const saved = localStorage.getItem(STORAGE_KEY);
			tasks = saved ? JSON.parse(saved) : [];
		} catch { tasks = []; }
	}

	function persist() {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
	}

	function addTask() {
		const title = newTitle.trim();
		if (!title) return;
		tasks = [...tasks, {
			id: crypto.randomUUID(),
			title,
			status: 'todo',
			priority: 'medium',
			createdAt: Date.now()
		}];
		newTitle = '';
		showAdd = false;
		persist();
	}

	function move(id: string, dir: -1 | 1) {
		const cols: Task['status'][] = ['todo', 'in-progress', 'done'];
		const t = tasks.find(t => t.id === id);
		if (!t) return;
		const idx = cols.indexOf(t.status);
		const next = cols[idx + dir];
		if (!next) return;
		tasks = tasks.map(t => t.id === id ? { ...t, status: next } : t);
		persist();
	}

	function remove(id: string) {
		tasks = tasks.filter(t => t.id !== id);
		persist();
	}

	function setPriority(id: string, p: Task['priority']) {
		tasks = tasks.map(t => t.id === id ? { ...t, priority: p } : t);
		persist();
	}

	onMount(load);
</script>

<div class="kanban-view">
	<header>
		<h2>Kanban</h2>
		<button class="btn-gold" onclick={() => showAdd = true}>+ Add Task</button>
	</header>

	<div class="board">
		{#each [['todo', 'To Do'], ['in-progress', 'In Progress'], ['done', 'Done']] as [col, label]}
			{@const colTasks = tasks.filter(t => t.status === col)}
			<div class="column">
				<div class="col-header">
					<span class="col-label">{label}</span>
					<span class="col-count">{colTasks.length}</span>
				</div>

				<div class="col-tasks">
					{#each colTasks as task}
						<div class="task-card">
							<div class="task-top">
								<span class="priority-dot" style="background:{PRIORITY_COLORS[task.priority]}"
									title={task.priority}></span>
								<div class="task-menu">
									<select
										value={task.priority}
										onchange={(e) => setPriority(task.id, (e.target as HTMLSelectElement).value as Task['priority'])}
									>
										<option value="low">Low</option>
										<option value="medium">Med</option>
										<option value="high">High</option>
									</select>
									<button class="btn-icon" onclick={() => remove(task.id)} title="Delete">×</button>
								</div>
							</div>
							<div class="task-title">{task.title}</div>
							<div class="task-footer">
								<div class="task-move">
									{#if col !== 'todo'}
										<button class="btn-move" onclick={() => move(task.id, -1)}>←</button>
									{/if}
									{#if col !== 'done'}
										<button class="btn-move" onclick={() => move(task.id, 1)}>→</button>
									{/if}
								</div>
								<span class="task-date">{new Date(task.createdAt).toLocaleDateString()}</span>
							</div>
						</div>
					{/each}

					{#if colTasks.length === 0}
						<div class="col-empty">No tasks</div>
					{/if}
				</div>
			</div>
		{/each}
	</div>
</div>

{#if showAdd}
	<div class="modal-overlay" onclick={() => showAdd = false}>
		<div class="modal" onclick={(e) => e.stopPropagation()}>
			<h3>New Task</h3>
			<input
				type="text"
				placeholder="What needs to get done?"
				bind:value={newTitle}
				onkeydown={(e) => e.key === 'Enter' && addTask()}
				autofocus
			/>
			<div class="modal-actions">
				<button class="btn-ghost" onclick={() => showAdd = false}>Cancel</button>
				<button class="btn-gold" onclick={addTask}>Add</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.kanban-view {
		max-width: 1100px;
		margin: 0 auto;
		padding: 32px 24px;
		font-family: 'Space Grotesk', sans-serif;
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 24px;
	}

	h2 {
		color: #c9a84c;
		font-size: 20px;
		font-weight: 600;
		margin: 0;
	}

	.board {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 16px;
		align-items: start;
	}

	.column {
		background: #0e0e16;
		border: 1px solid #1e1e2e;
		border-radius: 12px;
		padding: 16px;
		min-height: 400px;
	}

	.col-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 14px;
	}

	.col-label {
		color: #888;
		font-size: 11px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.1em;
	}

	.col-count {
		background: #1e1e2e;
		color: #666;
		font-size: 11px;
		font-weight: 600;
		padding: 2px 8px;
		border-radius: 10px;
	}

	.col-tasks {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.col-empty {
		color: #333;
		font-size: 13px;
		text-align: center;
		padding: 30px 0;
	}

	.task-card {
		background: #12121a;
		border: 1px solid #1e1e2e;
		border-radius: 10px;
		padding: 12px;
	}

	.task-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 8px;
	}

	.priority-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
	}

	.task-menu {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.task-menu select {
		background: #0a0a0f;
		border: 1px solid #1e1e2e;
		border-radius: 6px;
		color: #888;
		font-size: 10px;
		padding: 2px 4px;
		cursor: pointer;
	}

	.btn-icon {
		background: none;
		border: none;
		color: #444;
		font-size: 16px;
		cursor: pointer;
		line-height: 1;
		padding: 0 2px;
	}

	.btn-icon:hover { color: #c94c4c; }

	.task-title {
		color: #c8c0b0;
		font-size: 13px;
		line-height: 1.4;
		margin-bottom: 10px;
	}

	.task-footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.task-move {
		display: flex;
		gap: 4px;
	}

	.btn-move {
		background: #1a1a24;
		border: 1px solid #1e1e2e;
		color: #555;
		border-radius: 5px;
		padding: 2px 7px;
		font-size: 12px;
		cursor: pointer;
	}

	.btn-move:hover { color: #c9a84c; border-color: #c9a84c44; }

	.task-date {
		color: #333;
		font-size: 10px;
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
		font-family: inherit;
	}

	.btn-ghost:hover { color: #e0d8c8; border-color: #3e3e4e; }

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
		width: 420px;
		max-width: 90vw;
	}

	.modal h3 {
		color: #e0d8c8;
		font-size: 17px;
		margin: 0 0 16px;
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
