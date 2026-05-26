import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { spawn } from 'child_process';
import { unlink } from 'fs/promises';
import { tmpdir } from 'os';
import path from 'path';

// On Vercel (read-only filesystem, no edge-tts), gracefully degrade
const IS_VERCEL = process.env.VERCEL === 'true' || process.env.AWS_REGION !== undefined;

const EDGE_VOICE_MAP: Record<string, string> = {
  Chloe:  'en-GB-SoniaNeural',
  Mia:    'en-US-AriaNeural',
  Emma:   'en-GB-EmmaNeural',
  Grace:  'en-AU-NatashaNeural',
  Arthur: 'en-GB-RyanNeural',
  Frank:  'en-US-BrianNeural',
  Milo:   'en-US-EricNeural',
  Dean:   'en-US-AndrewNeural',
};

const PIPER_SCRIPT = '/home/trevo/melotts-venv/piper_tts.py';

function resolveEdgeVoice(voice?: string): string {
  return EDGE_VOICE_MAP[voice ?? ''] ?? EDGE_VOICE_MAP.Chloe;
}

async function runEdgeTts(text: string, voice: string): Promise<Uint8Array> {
  const edgeVoice = resolveEdgeVoice(voice);
  const outputFile = path.join(tmpdir(), `edge_tts_${Date.now()}.mp3`);

  await new Promise<void>((resolve, reject) => {
    const proc = spawn('edge-tts', ['-t', text, '-v', edgeVoice, '--write-media', outputFile], { stdio: 'ignore' });
    proc.on('close', (code) => code === 0 ? resolve() : reject(new Error(`edge-tts exit ${code}`)));
    proc.on('error', reject);
  });

  const { createReadStream } = await import('fs');
  const chunks: Buffer[] = [];
  for await (const chunk of createReadStream(outputFile)) chunks.push(Buffer.from(chunk));
  unlink(outputFile).catch(() => {});
  return new Uint8Array(Buffer.concat(chunks));
}

async function runPiper(text: string): Promise<Uint8Array> {
  const outputFile = path.join(tmpdir(), `piper_${Date.now()}.wav`);

  await new Promise<void>((resolve, reject) => {
    const proc = spawn(
      'python3',
      [PIPER_SCRIPT, text, outputFile],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );
    let stderr = '';
    proc.stderr?.on('data', (d: Buffer) => { stderr += d.toString(); });
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`piper exit ${code}: ${stderr}`));
    });
    proc.on('error', reject);
  });

  const { createReadStream } = await import('fs');
  const chunks: Buffer[] = [];
  for await (const chunk of createReadStream(outputFile)) chunks.push(Buffer.from(chunk));
  unlink(outputFile).catch(() => {});
  return new Uint8Array(Buffer.concat(chunks));
}

export const POST: RequestHandler = async ({ request }) => {
	if (IS_VERCEL) {
		return json({ error: 'TTS not available on cloud deployment' }, { status: 503 });
	}
	try {
		const { text = '', voice = 'Chloe' } = await request.json();

    if (!text) {
      return json({ error: 'text required' }, { status: 400 });
    }

    let buffer: Uint8Array;
    let contentType: string;

    if (voice === 'british') {
      buffer = await runPiper(text);
      contentType = 'audio/wav';
    } else {
      buffer = await runEdgeTts(text, voice);
      contentType = 'audio/mpeg';
    }

    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type': contentType,
        'Content-Length': buffer.byteLength.toString(),
        'Access-Control-Allow-Origin': '*',
      }
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return json({ error: 'TTS failed', details: msg }, { status: 500 });
  }
};

export const GET: RequestHandler = async () => {
  return json({ endpoint: '/api/tts', voices: [...Object.keys(EDGE_VOICE_MAP), 'british'] });
};

export const OPTIONS: RequestHandler = async () => {
  return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } });
};