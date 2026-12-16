import { Storage } from '@google-cloud/storage';
import { StorageError, type StorageProvider, type ObjectMetadata } from '@unistore/core';

export interface GCSOptions {
  bucket: string;
  projectId?: string;
  keyFilename?: string;
  credentials?: { client_email?: string; private_key?: string };
}

/** Google Cloud Storage. Uses Application Default Credentials if credentials are omitted. */
export function gcs(options: GCSOptions): StorageProvider {
  if (!options.bucket) throw new StorageError('INVALID_INPUT', 'bucket is required');
  const client = new Storage({
    projectId: options.projectId,
    keyFilename: options.keyFilename,
    credentials: options.credentials,
  });
  const bucket = client.bucket(options.bucket);
  const meta = (key: string, m: any): ObjectMetadata => ({
    key,
    size: m.size === undefined ? undefined : Number(m.size),
    contentType: m.contentType,
    etag: m.etag,
    lastModified: m.updated ? new Date(m.updated) : undefined,
    metadata: m.metadata,
  });
  const unsupported = async (): Promise<never> => {
    throw new StorageError(
      'UNSUPPORTED',
      'Multipart uploads are not implemented by the GCS adapter',
    );
  };
  const provider: StorageProvider = {
    name: 'gcs',
    capabilities: {
      upload: true,
      download: true,
      delete: true,
      list: true,
      exists: true,
      getMetadata: true,
      getSignedUrl: true,
      copy: true,
      move: true,
      createMultipartUpload: false,
      uploadPart: false,
      completeMultipartUpload: false,
      abortMultipartUpload: false,
    },
    async upload({ key, body, contentType, metadata }) {
      const file = bucket.file(key);
      await file.save(typeof body === 'string' ? body : Buffer.from(body), {
        resumable: false,
        metadata: { contentType, metadata },
      });
      const [m] = await file.getMetadata();
      return meta(key, m);
    },
    async download({ key }) {
      const file = bucket.file(key);
      const [body] = await file.download();
      const [m] = await file.getMetadata();
      return { body: new Uint8Array(body), metadata: meta(key, m) };
    },
    async delete({ key }) {
      await bucket.file(key).delete({ ignoreNotFound: true });
    },
    async list(input = {}) {
      const [files, next] = await bucket.getFiles({
        prefix: input.prefix,
        pageToken: input.cursor,
        maxResults: input.limit,
        autoPaginate: false,
      });
      return {
        objects: files.map((file) => meta(file.name, file.metadata)),
        cursor: next?.pageToken as string | undefined,
      };
    },
    async exists({ key }) {
      const [exists] = await bucket.file(key).exists();
      return exists;
    },
    async getMetadata({ key }) {
      const [m] = await bucket.file(key).getMetadata();
      return meta(key, m);
    },
    async getSignedUrl({ key, method = 'GET', expiresIn = 900 }) {
      const [url] = await bucket.file(key).getSignedUrl({
        version: 'v4',
        action: method === 'GET' ? 'read' : 'write',
        expires: Date.now() + expiresIn * 1000,
      });
      return { url };
    },
    async copy({ sourceKey, key }) {
      await bucket.file(sourceKey).copy(bucket.file(key));
      return provider.getMetadata({ key });
    },
    async move({ sourceKey, key }) {
      const result = await provider.copy({ sourceKey, key });
      await provider.delete({ key: sourceKey });
      return result;
    },
    createMultipartUpload: unsupported,
    uploadPart: unsupported,
    completeMultipartUpload: unsupported,
    abortMultipartUpload: unsupported,
  };
  return provider;
}
