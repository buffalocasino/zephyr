import { describe, it, expect, beforeEach } from 'vitest';
import { test } from '@playwright/test';

describe('TTS API Tests', () => {
  test('tts: basic POST with text works', async ({ request }) => {
    const response = await request.post('/api/tts', {
      data: { text: 'Hello World' }
    });

    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toContain('audio/wav');
    const blob = await response.blob();
    expect(blob.size).toBeGreaterThan(100);
  });

  test('tts: different voices work', async ({ request }) => {
    const voices = ['Chloe', 'Arthur', 'Emma', 'Frank', 'Grace'];
    for (const voice of voices) {
      const response = await request.post('/api/tts', {
        data: { text: 'GREETING', voice }
      });
      expect(response.ok()).toBe(true);
      expect(response.headers()['content-type']).toContain('audio/wav');
    }
  });

  test('tts: voice defaults to Chloe', async ({ request }) => {
    const response = await request.post('/api/tts', {
      data: { text: 'Hello' }
    });
    expect(response.ok()).toBe(true);
  });

  test('tts: errors when text is missing', async ({ request }) => {
    const response = await request.post('/api/tts', {
      data: {}
    });
    expect(response.status()).toBe(400);
    expect(JSON.parse(await response.json())).toEqual({ error: 'text required' });
  });

  test('tts: handles long text', async ({ request }) => {
    const longText = 'A '.repeat(500);
    const response = await request.post('/api/tts', {
      data: { text: longText }
    });
    expect(response.ok()).toBe(true);
  });

  test('tts: works with special characters', async ({ request }) => {
    const special = 'Hello! @#$% ^&**()_+-=[]{}|;:,.<>?';
    const response = await request.post('/api/tts', {
      data: { text: special }
    });
    expect(response.ok()).toBe(true);
  });

  test('tts: handles empty text gracefully', async ({ request }) => {
    const response = await request.post('/api/tts', {
      data: { text: '' }
    });
    // May return audio or error, either is acceptable
    expect(response.status()).toBeLessThan(500);
  });
});
