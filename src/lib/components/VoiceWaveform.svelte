<!--
  VoiceWaveform — renders audio waveform bars from Web Audio API AnalyserNode
  or static bars from a recorded audio blob. Reusable for both live recording
  and playback visualization.
-->
<script lang="ts">
  interface Props {
    // For live recording: pass an AnalyserNode to read real-time levels
    analyser?: AnalyserNode;
    // For playback: pass an audio element to animate bars
    audioEl?: HTMLAudioElement | null;
    // Static mode: pass an array of bar heights (0–1)
    bars?: number[];
    // Size
    barCount?: number;
    height?: number;
    color?: string;
    class?: string;
  }

  let {
    analyser,
    audioEl = null,
    bars,
    barCount = 32,
    height = 40,
    color = 'var(--gold)',
    class: cls = ''
  }: Props = $props();

  let canvasEl: HTMLCanvasElement;
  let animFrame: number;
  let audioContext: AudioContext | null = null;
  let source: MediaElementAudioSourceNode | null = null;

  function drawStatic() {
    if (!canvasEl) return;
    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;
    const w = canvasEl.width;
    const h = canvasEl.height;
    ctx.clearRect(0, 0, w, h);
    const bw = (w / barCount) - 1;
    const displayBars = bars ?? Array.from({ length: barCount }, () => Math.random() * 0.8 + 0.2);
    ctx.fillStyle = color;
    for (let i = 0; i < barCount; i++) {
      const barH = (displayBars[i] ?? 0.3) * h;
      const x = i * (bw + 1);
      const y = (h - barH) / 2;
      ctx.fillRect(x, y, bw, barH);
    }
  }

  function drawLive() {
    if (!canvasEl || !analyser) return;
    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;
    const w = canvasEl.width;
    const h = canvasEl.height;

    const bufLen = analyser.frequencyBinCount;
    const data = new Uint8Array(bufLen);
    analyser.getByteFrequencyData(data);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = color;

    // Downsample to barCount bars across the frequency range
    const step = Math.floor(bufLen / barCount);
    const bw = (w / barCount) - 1;
    for (let i = 0; i < barCount; i++) {
      // Average a slice of frequencies for each bar
      let sum = 0;
      for (let j = 0; j < step; j++) {
        sum += data[i * step + j] ?? 0;
      }
      const avg = sum / step / 255;
      const barH = Math.max(4, avg * h);
      const x = i * (bw + 1);
      const y = (h - barH) / 2;
      ctx.fillRect(x, y, bw, barH);
    }

    animFrame = requestAnimationFrame(drawLive);
  }

  function drawPlayback() {
    if (!canvasEl || !audioEl) return;
    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;
    const w = canvasEl.width;
    const h = canvasEl.height;
    ctx.clearRect(0, 0, w, h);
    // Just draw idle state bars — full animation is driven by the audio-driven loop
    drawPlaybackIdle();
    animFrame = requestAnimationFrame(drawPlayback);
  }

  function drawPlaybackIdle() {
    if (!canvasEl) return;
    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;
    const w = canvasEl.width;
    const h = canvasEl.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = color;
    const bw = (w / barCount) - 1;
    const t = Date.now() / 600;
    for (let i = 0; i < barCount; i++) {
      const barH = (Math.sin(t + i * 0.4) * 0.3 + 0.5) * h;
      const x = i * (bw + 1);
      const y = (h - barH) / 2;
      ctx.fillRect(x, y, bw, barH);
    }
  }

  function getAnalyserContext() {
    if (!audioContext) {
      audioContext = new AudioContext();
      source = audioContext.createMediaElementSource(audioEl!);
      const analyserNode = audioContext.createAnalyser();
      analyserNode.fftSize = 256;
      source.connect(analyserNode);
      analyserNode.connect(audioContext.destination);
    }
  }

  $effect(() => {
    if (!canvasEl) return;

    canvasEl.height = height;

    if (analyser) {
      animFrame = requestAnimationFrame(drawLive);
    } else if (audioEl) {
      getAnalyserContext();
      animFrame = requestAnimationFrame(drawPlayback);
    } else {
      drawStatic();
    }

    return () => {
      if (animFrame) cancelAnimationFrame(animFrame);
    };
  });
</script>

<canvas bind:this={canvasEl} class="waveform-canvas {cls}" width={barCount * 6} height={height}></canvas>

<style>
  .waveform-canvas {
    display: block;
    border-radius: 4px;
  }
</style>