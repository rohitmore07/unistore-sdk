import { describe, it, expect, vi } from 'vitest';
import { createStorage, StorageError } from '../packages/core/dist/index.js';
import { mock } from '../packages/testing/dist/index.js';
describe('storage contract', () => {
  it('uploads, downloads, lists, copies and moves', async () => {
    const s = createStorage({ provider: mock() });
    await s.upload({ key: 'a/one', body: 'hello', contentType: 'text/plain' });
    expect(new TextDecoder().decode((await s.download({ key: 'a/one' })).body)).toBe('hello');
    expect((await s.list({ prefix: 'a/' })).objects).toHaveLength(1);
    await s.copy({ sourceKey: 'a/one', key: 'a/two' });
    await s.move({ sourceKey: 'a/two', key: 'a/three' });
    expect(await s.exists({ key: 'a/two' })).toBe(false);
    expect(await s.exists({ key: 'a/three' })).toBe(true);
  });
  it('normalizes errors and validates inputs', async () => {
    const s = createStorage({ provider: mock() });
    await expect(s.download({ key: 'missing' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(s.upload({ key: '', body: 'x' })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(s.getSignedUrl({ key: 'x' })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
  });
  it('emits observations without allowing hooks to break operations', async () => {
    const hook = vi.fn(() => {
      throw Error('telemetry');
    });
    const s = createStorage({ provider: mock(), onOperation: hook });
    await s.upload({ key: 'x', body: 'hello' });
    expect(hook).toHaveBeenCalledWith(
      expect.objectContaining({ operation: 'upload', success: true, size: 5 }),
    );
  });
  it('paginates deterministically', async () => {
    const s = createStorage({ provider: mock() });
    for (const key of ['a', 'b', 'c']) await s.upload({ key, body: key });
    const first = await s.list({ limit: 2 });
    expect(first.objects.map((o) => o.key)).toEqual(['a', 'b']);
    expect((await s.list({ limit: 2, cursor: first.cursor })).objects[0].key).toBe('c');
  });
});
