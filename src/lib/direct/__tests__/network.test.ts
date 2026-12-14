import { afterEach, describe, expect, it, vi } from 'vitest';
import { publicText } from '../network';

vi.mock('node:dns/promises', () => ({ lookup: vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]) }));
const body = (bytes: number) => new Response(new Uint8Array(bytes).fill(97), { status: 200 });

afterEach(() => vi.unstubAllGlobals());

describe('publicText size limit', () => {
  it('refuses a response over 8 MB by default', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => body(8_000_001)));
    await expect(publicText('https://example.com/')).rejects.toThrow('Відповідь завелика');
  });

  it('reads it when the caller allows more', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => body(8_000_001)));
    const { text } = await publicText('https://example.com/', {}, { maxBytes: 9_000_000 });
    expect(text).toHaveLength(8_000_001);
  });
});
