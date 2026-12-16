import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { createStorage } from '../packages/core/dist/index.js';
import { s3 } from '../packages/s3/dist/index.js';
import { r2 } from '../packages/r2/dist/index.js';
let server: Server, endpoint: string;
const requests: { method?: string; url?: string; auth?: string; body: string }[] = [];
beforeAll(async () => {
  server = createServer(async (req, res) => {
    let body = '';
    for await (const c of req) body += c;
    requests.push({ method: req.method, url: req.url, auth: req.headers.authorization, body });
    if (req.method === 'PUT') {
      res.setHeader('ETag', '"etag"');
      res.end();
      return;
    }
    if (req.method === 'GET' && req.url?.includes('list-type=2')) {
      res.setHeader('Content-Type', 'application/xml');
      res.end(
        '<?xml version="1.0"?><ListBucketResult><Name>test</Name><IsTruncated>false</IsTruncated><Contents><Key>a.txt</Key><Size>5</Size></Contents></ListBucketResult>',
      );
      return;
    }
    res.statusCode = 404;
    res.end('<Error><Code>NoSuchKey</Code><Message>missing</Message></Error>');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));
describe('S3-compatible HTTP integration', () => {
  it('sends signed upload and list commands to the endpoint', async () => {
    const store = createStorage({
      provider: s3({
        bucket: 'test',
        region: 'us-east-1',
        endpoint,
        forcePathStyle: true,
        accessKeyId: 'test',
        secretAccessKey: 'test',
      }),
    });
    await store.upload({ key: 'a.txt', body: 'hello' });
    const list = await store.list();
    expect(list.objects[0]).toMatchObject({ key: 'a.txt', size: 5 });
    expect(requests.find((r) => r.method === 'PUT')).toMatchObject({
      url: '/test/a.txt?x-id=PutObject',
      body: 'hello',
    });
    expect(requests[0].auth).toContain('AWS4-HMAC-SHA256');
  });
  it('uses the R2 S3-compatible endpoint and identifies itself', async () => {
    const store = createStorage({
      provider: r2({ bucket: 'test', endpoint, accessKeyId: 'test', secretAccessKey: 'test' }),
    });
    expect(store.name).toBe('r2');
    await store.upload({ key: 'r2.txt', body: 'x' });
    expect(requests.some((r) => r.method === 'PUT' && r.url?.includes('r2.txt'))).toBe(true);
  });
});
