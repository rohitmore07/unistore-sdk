import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
  HeadObjectCommand,
  CopyObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  normalizeError,
  StorageError,
  type StorageProvider,
  type ObjectMetadata,
} from '@unistore/core';
export interface S3Options {
  bucket: string;
  region: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  sessionToken?: string;
  endpoint?: string;
  forcePathStyle?: boolean;
}
export function s3(options: S3Options): StorageProvider {
  if (!options.bucket || !options.region)
    throw new StorageError('INVALID_INPUT', 'bucket and region are required');
  if (Boolean(options.accessKeyId) !== Boolean(options.secretAccessKey))
    throw new StorageError('INVALID_INPUT', 'Both accessKeyId and secretAccessKey are required');
  const client = new S3Client({
    region: options.region,
    endpoint: options.endpoint,
    forcePathStyle: options.forcePathStyle,
    credentials:
      options.accessKeyId && options.secretAccessKey
        ? {
            accessKeyId: options.accessKeyId,
            secretAccessKey: options.secretAccessKey,
            sessionToken: options.sessionToken,
          }
        : undefined,
  });
  const Bucket = options.bucket;
  const meta = (
    key: string,
    x: {
      ContentLength?: number;
      ContentType?: string;
      ETag?: string;
      LastModified?: Date;
      Metadata?: Record<string, string>;
    },
  ): ObjectMetadata => ({
    key,
    size: x.ContentLength,
    contentType: x.ContentType,
    etag: x.ETag,
    lastModified: x.LastModified,
    metadata: x.Metadata,
  });
  const provider: StorageProvider = {
    name: 's3',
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
      createMultipartUpload: true,
      uploadPart: true,
      completeMultipartUpload: true,
      abortMultipartUpload: true,
    },
    async upload({ key, body, contentType, metadata }) {
      const r = await client.send(
        new PutObjectCommand({
          Bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          Metadata: metadata,
        }),
      );
      return {
        key,
        size: typeof body === 'string' ? Buffer.byteLength(body) : body.byteLength,
        contentType,
        etag: r.ETag,
        metadata,
      };
    },
    async download({ key }) {
      const r = await client.send(new GetObjectCommand({ Bucket, Key: key }));
      if (!r.Body) throw new StorageError('NOT_FOUND', 'Object has no body');
      return { body: await r.Body.transformToByteArray(), metadata: meta(key, r) };
    },
    async delete({ key }) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
    },
    async list(input = {}) {
      const r = await client.send(
        new ListObjectsV2Command({
          Bucket,
          Prefix: input.prefix,
          ContinuationToken: input.cursor,
          MaxKeys: input.limit,
        }),
      );
      return {
        objects: (r.Contents || [])
          .filter((x) => x.Key !== undefined)
          .map((x) => ({ key: x.Key!, size: x.Size, etag: x.ETag, lastModified: x.LastModified })),
        cursor: r.NextContinuationToken,
      };
    },
    async exists({ key }) {
      try {
        await client.send(new HeadObjectCommand({ Bucket, Key: key }));
        return true;
      } catch (e) {
        if (normalizeError(e).code === 'NOT_FOUND') return false;
        throw e;
      }
    },
    async getMetadata({ key }) {
      return meta(key, await client.send(new HeadObjectCommand({ Bucket, Key: key })));
    },
    async getSignedUrl({ key, method = 'GET', expiresIn = 900 }) {
      return {
        url: await getSignedUrl(
          client,
          method === 'GET'
            ? new GetObjectCommand({ Bucket, Key: key })
            : new PutObjectCommand({ Bucket, Key: key }),
          { expiresIn },
        ),
      };
    },
    async copy({ sourceKey, key }) {
      const encoded = [Bucket, ...sourceKey.split('/')].map(encodeURIComponent).join('/');
      const r = await client.send(new CopyObjectCommand({ Bucket, Key: key, CopySource: encoded }));
      return { key, etag: r.CopyObjectResult?.ETag };
    },
    async move({ sourceKey, key }) {
      const r = await provider.copy({ sourceKey, key });
      await provider.delete({ key: sourceKey });
      return r;
    },
    async createMultipartUpload({ key, contentType }) {
      const r = await client.send(
        new CreateMultipartUploadCommand({ Bucket, Key: key, ContentType: contentType }),
      );
      if (!r.UploadId)
        throw new StorageError('UPLOAD_FAILED', 'Provider did not return an upload ID');
      return { uploadId: r.UploadId };
    },
    async uploadPart({ key, uploadId, partNumber, body }) {
      const r = await client.send(
        new UploadPartCommand({
          Bucket,
          Key: key,
          UploadId: uploadId,
          PartNumber: partNumber,
          Body: body,
        }),
      );
      if (!r.ETag) throw new StorageError('UPLOAD_FAILED', 'Provider did not return a part ETag');
      return { etag: r.ETag, partNumber };
    },
    async completeMultipartUpload({ key, uploadId, parts }) {
      const r = await client.send(
        new CompleteMultipartUploadCommand({
          Bucket,
          Key: key,
          UploadId: uploadId,
          MultipartUpload: {
            Parts: [...parts]
              .sort((a, b) => a.partNumber - b.partNumber)
              .map((p) => ({ ETag: p.etag, PartNumber: p.partNumber })),
          },
        }),
      );
      return { key, etag: r.ETag };
    },
    async abortMultipartUpload({ key, uploadId }) {
      await client.send(new AbortMultipartUploadCommand({ Bucket, Key: key, UploadId: uploadId }));
    },
  };
  return provider;
}
