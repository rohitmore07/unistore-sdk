import { describe, it, expect } from 'vitest';
import { createStorage, normalizeError } from '../packages/core/dist/index.js';
import { gcs } from '../packages/gcs/dist/index.js';
import { azure } from '../packages/azure/dist/index.js';

describe('GCS and Azure adapters', () => {
  it('exposes GCS capabilities and rejects unsupported multipart without making requests', async () => {
    const storage = createStorage({ provider: gcs({ bucket: 'test-bucket', projectId: 'test' }) });
    expect(storage.name).toBe('gcs');
    expect(storage.capabilities.createMultipartUpload).toBe(false);
    await expect(storage.createMultipartUpload({ key: 'a' })).rejects.toMatchObject({
      code: 'UNSUPPORTED',
    });
  });
  it('creates an Azure SAS locally with a shared key and rejects multipart', async () => {
    const storage = createStorage({
      provider: azure({
        container: 'test',
        connectionString: `DefaultEndpointsProtocol=https;AccountName=testaccount;AccountKey=${Buffer.alloc(32).toString('base64')};EndpointSuffix=core.windows.net`,
      }),
    });
    expect(storage.capabilities.getSignedUrl).toBe(true);
    const { url } = await storage.getSignedUrl({ key: 'dir/file.txt', method: 'GET' });
    expect(url).toContain('testaccount.blob.core.windows.net/test/dir/file.txt?');
    expect(url).toContain('sig=');
    await expect(storage.createMultipartUpload({ key: 'a' })).rejects.toMatchObject({
      code: 'UNSUPPORTED',
    });
  });
  it('normalizes Google and Azure status codes', () => {
    expect(normalizeError({ code: 404, message: 'missing' }).code).toBe('NOT_FOUND');
    expect(normalizeError({ statusCode: 403, message: 'forbidden' }).code).toBe('PERMISSION');
    expect(normalizeError({ statusCode: 429, message: 'throttled' }).code).toBe('RATE_LIMIT');
  });
});
