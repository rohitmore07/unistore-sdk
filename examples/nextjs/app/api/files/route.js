import { createStorage } from '@unistore/core';
import { s3 } from '@unistore/s3';
import { mock } from '@unistore/testing';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const demo = (globalThis.__unistoreExample ||= createStorage({ provider: mock() }));
export async function GET() {
  try {
    const live = process.env.UNISTORE_PROVIDER === 's3';
    const storage = live
      ? createStorage({
          provider: s3({ bucket: process.env.AWS_BUCKET, region: process.env.AWS_REGION }),
        })
      : demo;
    return Response.json({ mode: live ? 's3' : 'demo', ...(await storage.list({ limit: 100 })) });
  } catch (error) {
    return Response.json({ error: error.code || 'UNKNOWN' }, { status: 500 });
  }
}
