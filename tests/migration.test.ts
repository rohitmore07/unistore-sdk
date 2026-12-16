import { describe, expect, it, vi } from 'vitest';
import { createStorage, migrateStorage } from '../packages/core/dist/index.js';
import { mock } from '../packages/testing/dist/index.js';
describe('migration', () => {
  it('copies and verifies objects, reports progress, and skips completed keys', async () => {
    const source = createStorage({ provider: mock() });
    const destination = createStorage({ provider: mock() });
    await source.upload({ key: 'files/a', body: 'hello', contentType: 'text/plain' });
    await source.upload({ key: 'files/b', body: 'world' });
    const onProgress = vi.fn();
    const report = await migrateStorage({
      source,
      destination,
      prefix: 'files/',
      completedKeys: ['files/b'],
      onProgress,
    });
    expect(report.completed).toEqual(['files/a']);
    expect(report.skipped).toEqual(['files/b']);
    expect(report.failed).toEqual([]);
    expect(new TextDecoder().decode((await destination.download({ key: 'files/a' })).body)).toBe(
      'hello',
    );
    expect(onProgress).toHaveBeenCalledTimes(2);
  });
  it('retries and reports failed files', async () => {
    const source = createStorage({ provider: mock() });
    await source.upload({ key: 'a', body: 'a' });
    const target = mock();
    target.upload = vi.fn(async () => {
      throw new Error('offline');
    });
    const report = await migrateStorage({
      source,
      destination: createStorage({ provider: target }),
      retries: 1,
    });
    expect(target.upload).toHaveBeenCalledTimes(2);
    expect(report.failed[0].key).toBe('a');
  });
});
