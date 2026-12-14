import { describe, expect, it, vi } from 'vitest';
import { detectAts, fetchSource, validAtsSlug } from '../sources';
import { publicText } from '../network';
import type { DirectSource } from '../types';

vi.mock('../network', () => ({ publicText: vi.fn() }));
const getText = vi.mocked(publicText);

const source = (ats: string): DirectSource => ({ id: 's', name: 'Primer', url: 'https://jobs.ashbyhq.com/primer.io', ats, enabled: true, status: 'ok' } as DirectSource);

describe('ATS boards', () => {
  it('accepts dotted board names and rejects paths', () => {
    expect(validAtsSlug('primer.io')).toBe(true);
    expect(validAtsSlug('voltai.careers')).toBe(true);
    expect(validAtsSlug('acme-co_1')).toBe(true);
    for (const bad of ['', undefined, '..', 'a..b', '.a', 'a.', 'a/b', '../admin', 'a b']) expect(validAtsSlug(bad)).toBe(false);
  });

  it('keeps the dot when detecting Lever and Ashby boards', () => {
    expect(detectAts('apply at https://jobs.ashbyhq.com/primer.io/123')).toBe('ashby:primer.io');
    expect(detectAts('https://jobs.lever.co/arraylabs.io')).toBe('lever:arraylabs.io');
    expect(detectAts('see https://jobs.ashbyhq.com/preply.')).toBe('ashby:preply');
  });

  it('reads a dotted Ashby board, allowing a large response', async () => {
    getText.mockResolvedValueOnce({ url: '', text: JSON.stringify({ jobs: [{ id: '1', title: 'Frontend Engineer', jobUrl: 'https://jobs.ashbyhq.com/primer.io/1', descriptionPlain: 'React', location: 'Remote', isRemote: true }] }) });
    const result = await fetchSource(source('ashby:primer.io'));
    expect(getText).toHaveBeenCalledWith('https://api.ashbyhq.com/posting-api/job-board/primer.io', {}, { maxBytes: 32_000_000 });
    expect(result.jobs).toEqual([expect.objectContaining({ title: 'Frontend Engineer', remote: 'remote' })]);
  });

  it('still refuses a board name that could change the API path', async () => {
    await expect(fetchSource(source('ashby:../admin'))).rejects.toThrow('Невалідна назва ATS');
  });
});
