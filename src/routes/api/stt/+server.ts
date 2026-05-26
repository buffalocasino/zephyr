import { spawn } from 'child_process';
import { unlink, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

const IS_VERCEL = process.env.VERCEL === 'true' || process.env.AWS_REGION !== undefined;

export const POST: RequestHandler = async ({ request }) => {
	if (IS_VERCEL) {
		return json({ error: 'STT not available on cloud deployment' }, { status: 503 });
	}
	let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return json({ text: '', error: 'Failed to parse form data' }, { status: 400 });
  }

  const media = formData.get('media');
  if (!media || !(media instanceof File)) {
    return json({ text: '', error: "Missing 'media' file" }, { status: 400 });
  }

  const inputPath = `${tmpdir}/stt_input_${Date.now()}.webm`;
  const inputBuffer = Buffer.from(await media.arrayBuffer());

  try {
    await writeFile(inputPath, inputBuffer);

    const result = await new Promise<string>((resolve, reject) => {
      const proc = spawn('python3', ['/home/trevo/projects/zephyr/stt_whisper.py', inputPath], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let stdout = '';
      let stderr = '';

      proc.stdout?.on('data', (chunk) => { stdout += chunk.toString(); });
      proc.stderr?.on('data', (chunk) => { stderr += chunk.toString(); });

      proc.on('close', (code) => {
        if (code === 0) {
          resolve(stdout.trim());
        } else {
          reject(new Error(`stt_whisper.py exited ${code}: ${stderr}`));
        }
      });
      proc.on('error', reject);
    });

    return json({ text: result });

  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[/api/stt]', msg);
    return json({ text: '', error: msg });

  } finally {
    await unlink(inputPath).catch(() => {});
  }
};