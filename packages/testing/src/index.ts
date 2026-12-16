import { StorageError, type StorageProvider, type ObjectMetadata, type Body } from '@unistore/core';
export function mock(): StorageProvider {
  const files = new Map<string, { body: Uint8Array; metadata: ObjectMetadata }>();
  const bytes = (body: Body) =>
    typeof body === 'string' ? new TextEncoder().encode(body) : new Uint8Array(body);
  const get = (key: string) => {
    const f = files.get(key);
    if (!f) throw new StorageError('NOT_FOUND', `Object not found: ${key}`);
    return f;
  };
  const no = async (): Promise<never> => {
    throw new StorageError('UNSUPPORTED', 'Not supported by mock provider');
  };
  const p: StorageProvider = {
    name: 'mock',
    capabilities: {
      upload: true,
      download: true,
      delete: true,
      list: true,
      exists: true,
      getMetadata: true,
      getSignedUrl: false,
      copy: true,
      move: true,
      createMultipartUpload: false,
      uploadPart: false,
      completeMultipartUpload: false,
      abortMultipartUpload: false,
    },
    async upload({ key, body, contentType, metadata }) {
      const b = bytes(body);
      const m = { key, size: b.length, contentType, metadata, lastModified: new Date() };
      files.set(key, { body: b, metadata: m });
      return { ...m };
    },
    async download({ key }) {
      const f = get(key);
      return { body: new Uint8Array(f.body), metadata: { ...f.metadata } };
    },
    async delete({ key }) {
      files.delete(key);
    },
    async list(input = {}) {
      const all = [...files.keys()].filter((k) => k.startsWith(input.prefix || '')).sort();
      const start = input.cursor ? all.findIndex((k) => k > input.cursor!) : 0;
      const page = start < 0 ? [] : all.slice(start, start + (input.limit || 1000));
      return {
        objects: page.map((k) => ({ ...get(k).metadata })),
        cursor: start >= 0 && start + page.length < all.length ? page.at(-1) : undefined,
      };
    },
    async exists({ key }) {
      return files.has(key);
    },
    async getMetadata({ key }) {
      return { ...get(key).metadata };
    },
    getSignedUrl: no,
    async copy({ key, sourceKey }) {
      const f = get(sourceKey);
      return p.upload({
        key,
        body: f.body,
        contentType: f.metadata.contentType,
        metadata: f.metadata.metadata,
      });
    },
    async move({ key, sourceKey }) {
      const m = await p.copy({ key, sourceKey });
      await p.delete({ key: sourceKey });
      return m;
    },
    createMultipartUpload: no,
    uploadPart: no,
    completeMultipartUpload: no,
    abortMultipartUpload: no,
  };
  return p;
}
