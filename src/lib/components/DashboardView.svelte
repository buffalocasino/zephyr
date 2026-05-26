<script lang="ts">
  // Hermes Agent dashboard — iframe the Windows Hermes web UI
  const DASHBOARD_URL = 'http://172.23.128.1:5173';
  let iframeEl: HTMLIFrameElement;
  let loadError = $state(false);

  function handleLoad() { loadError = false; }
  function handleError() { loadError = true; }
</script>

<div class="dashboard-view">
  <div class="dash-header">
    <span class="dash-title">Hermes Agent</span>
    <span class="dash-sub">Windows instance — direct connection</span>
  </div>

  {#if loadError}
    <div class="dash-error">
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
        <circle cx="12" cy="12" r="10"/>
        <line x1="12" y1="8" x2="12" y2="12"/>
        <line x1="12" y1="16" x2="12.01" y2="16"/>
      </svg>
      <p>Can't reach Hermes on <code>172.23.128.1:5173</code></p>
    </div>
  {/if}

  <iframe
    bind:this={iframeEl}
    src={DASHBOARD_URL}
    title="Hermes Agent Dashboard"
    class="dash-iframe"
    onload={handleLoad}
    onerror={handleError}
    sandbox="allow-scripts allow-same-origin allow-forms allow-modals"
  ></iframe>
</div>

<style>
  .dashboard-view {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: var(--bg-base);
  }

  .dash-header {
    display: flex;
    align-items: baseline;
    gap: 12px;
    padding: 20px 28px 12px;
    border-bottom: 1px solid var(--border);
  }

  .dash-title {
    font-size: 15px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .dash-sub {
    font-size: 12px;
    color: var(--text-muted);
  }

  .dash-iframe {
    flex: 1;
    border: none;
    width: 100%;
    background: #111;
  }

  .dash-error {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    flex: 1;
    gap: 12px;
    color: var(--text-muted);
    padding: 40px;
    text-align: center;
  }

  .dash-error svg {
    color: var(--gold-dim);
    opacity: 0.6;
  }

  .dash-error p {
    margin: 0;
    font-size: 14px;
  }

  .dash-error code {
    font-size: 12px;
    background: var(--bg-elevated);
    padding: 2px 6px;
    border-radius: 4px;
    color: var(--gold);
  }

  .hint {
    font-size: 12px;
    opacity: 0.7;
  }
</style>