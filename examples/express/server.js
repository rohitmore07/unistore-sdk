import express from 'express';
import { createStorage } from '@unistore/core';
import { s3 } from '@unistore/s3';
import { mock } from '@unistore/testing';
// Local demonstration only: no authentication, CSRF protection or tenant isolation.
const app = express();
app.use(express.json({ limit: '1mb' }));
const isLive = process.env.UNISTORE_PROVIDER === 's3';
const storage = createStorage({
  provider: isLive
    ? s3({ bucket: process.env.AWS_BUCKET, region: process.env.AWS_REGION })
    : mock(),
});
app.get('/files', async (_req, res) => {
  try {
    res.json({ mode: isLive ? 's3' : 'demo', ...(await storage.list({ limit: 100 })) });
  } catch (error) {
    res.status(500).json({ error: error.code || 'UNKNOWN' });
  }
});
app.post('/files', async (req, res) => {
  try {
    if (typeof req.body.key !== 'string' || typeof req.body.text !== 'string')
      return res.status(400).json({ error: 'key and text must be strings' });
    const result = await storage.upload({
      key: req.body.key,
      body: req.body.text,
      contentType: 'text/plain',
    });
    res.status(201).json(result);
  } catch (error) {
    res.status(400).json({ error: error.code || 'UNKNOWN' });
  }
});
app.listen(3003, '127.0.0.1', () =>
  console.log(`Example listening on http://127.0.0.1:3003 (${isLive ? 'S3' : 'in-memory demo'})`),
);
