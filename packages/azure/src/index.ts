import {
  BlobServiceClient,
  StorageSharedKeyCredential,
  BlobSASPermissions,
  generateBlobSASQueryParameters,
} from '@azure/storage-blob';
import type { TokenCredential } from '@azure/core-auth';
import { StorageError, type StorageProvider, type ObjectMetadata } from '@unistore/core';

export type AzureOptions =
  | { container: string; connectionString: string }
  | {
      container: string;
      accountUrl: string;
      credential: StorageSharedKeyCredential | TokenCredential;
    };

/** Azure Blob Storage. SAS signing requires a shared-key credential. */
export function azure(options: AzureOptions): StorageProvider {
  if (!options.container) throw new StorageError('INVALID_INPUT', 'container is required');
  let service: BlobServiceClient;
  let sharedKey: StorageSharedKeyCredential | undefined;
  if ('connectionString' in options) {
    if (!options.connectionString)
      throw new StorageError('INVALID_INPUT', 'connectionString is required');
    service = BlobServiceClient.fromConnectionString(options.connectionString);
    const entries = Object.fromEntries(
      options.connectionString.split(';').map((part) => {
        const i = part.indexOf('=');
        return i < 0 ? [part, ''] : [part.slice(0, i), part.slice(i + 1)];
      }),
    );
    if (entries.AccountName && entries.AccountKey)
      sharedKey = new StorageSharedKeyCredential(entries.AccountName, entries.AccountKey);
  } else {
    if (!options.accountUrl || !options.credential)
      throw new StorageError('INVALID_INPUT', 'accountUrl and credential are required');
    service = new BlobServiceClient(options.accountUrl, options.credential);
    if (options.credential instanceof StorageSharedKeyCredential) sharedKey = options.credential;
  }
  const container = service.getContainerClient(options.container);
  const meta = (key: string, p: any): ObjectMetadata => ({
    key,
    size: p.contentLength,
    contentType: p.contentType,
    etag: p.etag,
    lastModified: p.lastModified,
    metadata: p.metadata,
  });
  const unsupported = async (): Promise<never> => {
    throw new StorageError(
      'UNSUPPORTED',
      'Multipart uploads are not implemented by the Azure adapter',
    );
  };
  const provider: StorageProvider = {
    name: 'azure',
    capabilities: {
      upload: true,
      download: true,
      delete: true,
      list: true,
      exists: true,
      getMetadata: true,
      getSignedUrl: !!sharedKey,
      copy: true,
      move: true,
      createMultipartUpload: false,
      uploadPart: false,
      completeMultipartUpload: false,
      abortMultipartUpload: false,
    },
    async upload({ key, body, contentType, metadata }) {
      const data = typeof body === 'string' ? Buffer.from(body) : Buffer.from(body);
      const result = await container
        .getBlockBlobClient(key)
        .uploadData(data, { blobHTTPHeaders: { blobContentType: contentType }, metadata });
      return {
        key,
        size: data.length,
        contentType,
        metadata,
        etag: result.etag,
        lastModified: result.lastModified,
      };
    },
    async download({ key }) {
      const blob = container.getBlobClient(key);
      const response = await blob.download();
      if (!response.readableStreamBody)
        throw new StorageError('UNKNOWN', 'Azure returned no download stream');
      const chunks: Buffer[] = [];
      for await (const chunk of response.readableStreamBody) chunks.push(Buffer.from(chunk));
      return { body: new Uint8Array(Buffer.concat(chunks)), metadata: meta(key, response) };
    },
    async delete({ key }) {
      await container.getBlobClient(key).deleteIfExists();
    },
    async list(input = {}) {
      const iterator = container
        .listBlobsFlat({ prefix: input.prefix })
        .byPage({ continuationToken: input.cursor, maxPageSize: input.limit });
      const page = await iterator.next();
      if (page.done || !page.value) return { objects: [] };
      return {
        objects: page.value.segment.blobItems.map((item) =>
          meta(item.name, { ...item.properties, metadata: item.metadata }),
        ),
        cursor: page.value.continuationToken || undefined,
      };
    },
    async exists({ key }) {
      return container.getBlobClient(key).exists();
    },
    async getMetadata({ key }) {
      return meta(key, await container.getBlobClient(key).getProperties());
    },
    async getSignedUrl({ key, method = 'GET', expiresIn = 900 }) {
      if (!sharedKey)
        throw new StorageError('UNSUPPORTED', 'SAS signing requires an account shared key');
      const sas = generateBlobSASQueryParameters(
        {
          containerName: options.container,
          blobName: key,
          permissions: BlobSASPermissions.parse(method === 'GET' ? 'r' : 'cw'),
          startsOn: new Date(Date.now() - 5 * 60 * 1000),
          expiresOn: new Date(Date.now() + expiresIn * 1000),
        },
        sharedKey,
      ).toString();
      return { url: `${container.getBlobClient(key).url}?${sas}` };
    },
    // A buffered copy avoids requiring a public or SAS-authorized source URL.
    async copy({ sourceKey, key }) {
      const source = await provider.download({ key: sourceKey });
      return provider.upload({
        key,
        body: source.body,
        contentType: source.metadata.contentType,
        metadata: source.metadata.metadata,
      });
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
