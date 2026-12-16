import { z } from 'zod';

export type Body = Uint8Array | string;
export type Operation =
  | 'upload'
  | 'download'
  | 'delete'
  | 'list'
  | 'exists'
  | 'getMetadata'
  | 'getSignedUrl'
  | 'copy'
  | 'move'
  | 'createMultipartUpload'
  | 'completeMultipartUpload'
  | 'abortMultipartUpload'
  | 'uploadPart';
export type ErrorCode =
  | 'AUTHENTICATION'
  | 'PERMISSION'
  | 'NOT_FOUND'
  | 'NETWORK'
  | 'RATE_LIMIT'
  | 'UPLOAD_FAILED'
  | 'UNSUPPORTED'
  | 'INVALID_INPUT'
  | 'UNKNOWN';
export class StorageError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public cause?: unknown,
  ) {
    super(message);
    this.name = 'StorageError';
  }
}
export interface ObjectMetadata {
  key: string;
  size?: number;
  contentType?: string;
  etag?: string;
  lastModified?: Date;
  metadata?: Record<string, string>;
}
export interface StorageProvider {
  readonly name: string;
  readonly capabilities: Readonly<Record<Operation, boolean>>;
  upload(input: {
    key: string;
    body: Body;
    contentType?: string;
    metadata?: Record<string, string>;
  }): Promise<ObjectMetadata>;
  download(input: { key: string }): Promise<{ body: Uint8Array; metadata: ObjectMetadata }>;
  delete(input: { key: string }): Promise<void>;
  list(input?: {
    prefix?: string;
    cursor?: string;
    limit?: number;
  }): Promise<{ objects: ObjectMetadata[]; cursor?: string }>;
  exists(input: { key: string }): Promise<boolean>;
  getMetadata(input: { key: string }): Promise<ObjectMetadata>;
  getSignedUrl(input: {
    key: string;
    method?: 'GET' | 'PUT';
    expiresIn?: number;
  }): Promise<{ url: string }>;
  copy(input: { sourceKey: string; key: string }): Promise<ObjectMetadata>;
  move(input: { sourceKey: string; key: string }): Promise<ObjectMetadata>;
  createMultipartUpload(input: {
    key: string;
    contentType?: string;
  }): Promise<{ uploadId: string }>;
  uploadPart(input: {
    key: string;
    uploadId: string;
    partNumber: number;
    body: Body;
  }): Promise<{ etag: string; partNumber: number }>;
  completeMultipartUpload(input: {
    key: string;
    uploadId: string;
    parts: { etag: string; partNumber: number }[];
  }): Promise<ObjectMetadata>;
  abortMultipartUpload(input: { key: string; uploadId: string }): Promise<void>;
}
export interface Observation {
  operation: Operation;
  provider: string;
  durationMs: number;
  success: boolean;
  size?: number;
  error?: unknown;
}
export function normalizeError(e: unknown): StorageError {
  if (e instanceof StorageError) return e;
  const err = e as {
    name?: string;
    message?: string;
    code?: string | number;
    statusCode?: number;
    status?: number;
    $metadata?: { httpStatusCode?: number };
  };
  const status =
    err?.$metadata?.httpStatusCode ??
    err?.statusCode ??
    err?.status ??
    (typeof err?.code === 'number' ? err.code : undefined);
  const name = typeof err?.code === 'string' ? err.code : err?.name || '';
  const code: ErrorCode =
    status === 404 || ['NoSuchKey', 'NotFound', 'NoSuchBucket'].includes(name)
      ? 'NOT_FOUND'
      : status === 401 ||
          ['InvalidAccessKeyId', 'SignatureDoesNotMatch', 'CredentialsProviderError'].includes(name)
        ? 'AUTHENTICATION'
        : status === 403 || name === 'AccessDenied'
          ? 'PERMISSION'
          : status === 429 || ['SlowDown', 'Throttling', 'ThrottlingException'].includes(name)
            ? 'RATE_LIMIT'
            : [
                  'TimeoutError',
                  'NetworkingError',
                  'ECONNRESET',
                  'ENOTFOUND',
                  'ECONNREFUSED',
                ].includes(name)
              ? 'NETWORK'
              : 'UNKNOWN';
  return new StorageError(code, err?.message || 'Storage operation failed', e);
}
const key = z.string().min(1).max(1024);
const body = z.union([z.string(), z.instanceof(Uint8Array)]);
const schemas: Record<Operation, z.ZodTypeAny> = {
  upload: z.object({
    key,
    body,
    contentType: z.string().optional(),
    metadata: z.record(z.string()).optional(),
  }),
  download: z.object({ key }),
  delete: z.object({ key }),
  exists: z.object({ key }),
  getMetadata: z.object({ key }),
  list: z
    .object({
      prefix: z.string().optional(),
      cursor: z.string().optional(),
      limit: z.number().int().min(1).max(1000).optional(),
    })
    .optional(),
  getSignedUrl: z.object({
    key,
    method: z.enum(['GET', 'PUT']).optional(),
    expiresIn: z.number().int().min(1).max(604800).optional(),
  }),
  copy: z
    .object({ key, sourceKey: key })
    .refine((v) => v.key !== v.sourceKey, 'Source and destination must differ'),
  move: z
    .object({ key, sourceKey: key })
    .refine((v) => v.key !== v.sourceKey, 'Source and destination must differ'),
  createMultipartUpload: z.object({ key, contentType: z.string().optional() }),
  uploadPart: z.object({
    key,
    uploadId: key,
    partNumber: z.number().int().min(1).max(10000),
    body,
  }),
  completeMultipartUpload: z.object({
    key,
    uploadId: key,
    parts: z.array(z.object({ etag: key, partNumber: z.number().int().min(1).max(10000) })).min(1),
  }),
  abortMultipartUpload: z.object({ key, uploadId: key }),
};
/** Wraps an adapter with validation, normalized errors, capability checks and observations. */
export function createStorage({
  provider,
  onOperation,
}: {
  provider: StorageProvider;
  onOperation?: (event: Observation) => void;
}): StorageProvider {
  return new Proxy(provider, {
    get(target, prop, receiver) {
      if (typeof prop !== 'string' || !(prop in schemas))
        return Reflect.get(target, prop, receiver);
      const op = prop as Operation;
      return async (input: unknown) => {
        const start = Date.now();
        let error: unknown;
        let size: number | undefined;
        try {
          if (!target.capabilities[op])
            throw new StorageError('UNSUPPORTED', `${op} is not supported by ${target.name}`);
          const parsed = schemas[op].safeParse(input);
          if (!parsed.success)
            throw new StorageError('INVALID_INPUT', parsed.error.message, parsed.error);
          const value = parsed.data as { body?: Body } | undefined;
          if (value?.body !== undefined)
            size =
              typeof value.body === 'string'
                ? Buffer.byteLength(value.body)
                : value.body.byteLength;
          const result = await (target[op] as (input: unknown) => Promise<unknown>).call(
            target,
            parsed.data,
          );
          if (op === 'download') size = (result as { body: Uint8Array }).body.byteLength;
          return result;
        } catch (e) {
          error = normalizeError(e);
          throw error;
        } finally {
          try {
            onOperation?.({
              operation: op,
              provider: target.name,
              durationMs: Date.now() - start,
              success: !error,
              size,
              error,
            });
          } catch {
            /* telemetry must not change storage results */
          }
        }
      };
    },
  });
}

export {
  migrateStorage,
  type MigrationOptions,
  type MigrationProgress,
  type MigrationReport,
} from './migration.js';
