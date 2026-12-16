import { createStorage } from '@unistore/core';
import { mock } from '@unistore/testing';
import { s3 } from '@unistore/s3';
import { r2 } from '@unistore/r2';
import { gcs } from '@unistore/gcs';
import { azure } from '@unistore/azure';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// Ephemeral, process-local demo. Never used as a substitute for a live operation.
const demo = (globalThis.__unistoreDemo ||= createStorage({ provider: mock() }));
function available() {
  return [
    'demo',
    ...(process.env.AWS_BUCKET && process.env.AWS_REGION ? ['s3'] : []),
    ...(process.env.R2_BUCKET &&
    process.env.R2_ACCOUNT_ID &&
    process.env.R2_ACCESS_KEY_ID &&
    process.env.R2_SECRET_ACCESS_KEY
      ? ['r2']
      : []),
    ...(process.env.GCS_BUCKET ? ['gcs'] : []),
    ...(process.env.AZURE_CONTAINER && process.env.AZURE_STORAGE_CONNECTION_STRING
      ? ['azure']
      : []),
  ];
}
function storage(requested) {
  const mode = requested || process.env.UNISTORE_PROVIDER || 'demo';
  if (!available().includes(mode)) throw Error('Provider is not configured on the server');
  if (mode === 's3')
    return {
      mode,
      store: createStorage({
        provider: s3({ bucket: process.env.AWS_BUCKET, region: process.env.AWS_REGION }),
      }),
    };
  if (mode === 'r2')
    return {
      mode,
      store: createStorage({
        provider: r2({
          bucket: process.env.R2_BUCKET,
          accountId: process.env.R2_ACCOUNT_ID,
          accessKeyId: process.env.R2_ACCESS_KEY_ID,
          secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
        }),
      }),
    };
  if (mode === 'gcs')
    return {
      mode,
      store: createStorage({
        provider: gcs({
          bucket: process.env.GCS_BUCKET,
          projectId: process.env.GOOGLE_CLOUD_PROJECT,
        }),
      }),
    };
  if (mode === 'azure')
    return {
      mode,
      store: createStorage({
        provider: azure({
          container: process.env.AZURE_CONTAINER,
          connectionString: process.env.AZURE_STORAGE_CONNECTION_STRING,
        }),
      }),
    };
  return { mode, store: demo };
}
function fail(e) {
  return Response.json(
    { error: e.code || 'ERROR', message: e.message },
    { status: e.code === 'NOT_FOUND' ? 404 : 400 },
  );
}
export async function GET(req) {
  try {
    const selected = new URL(req.url).searchParams.get('provider');
    const { mode, store } = storage(selected);
    const result = await store.list({ limit: 100 });
    return Response.json({
      mode,
      available: available(),
      ...result,
      capabilities: store.capabilities,
    });
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req) {
  try {
    const data = await req.formData();
    const { mode, store } = storage(String(data.get('provider') || ''));
    const action = data.get('action');
    const key = String(data.get('key') || '');
    let result;
    if (action === 'upload') {
      const file = data.get('file');
      if (!file || typeof file.arrayBuffer !== 'function') throw Error('Choose a file');
      if (file.size > 5 * 1024 * 1024) throw Error('Playground uploads are limited to 5 MB');
      result = await store.upload({
        key: key || file.name,
        body: new Uint8Array(await file.arrayBuffer()),
        contentType: file.type || 'application/octet-stream',
      });
    } else if (action === 'delete') {
      await store.delete({ key });
      result = { key, deleted: true };
    } else if (action === 'signed') {
      result = await store.getSignedUrl({ key, expiresIn: 900 });
    } else throw Error('Unknown action');
    return Response.json({ mode, result });
  } catch (e) {
    return fail(e);
  }
}
