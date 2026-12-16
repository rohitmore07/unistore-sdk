import { s3, type S3Options } from '@unistore/s3';
import { StorageError, type StorageProvider } from '@unistore/core';
export interface R2Options {
  accountId?: string;
  endpoint?: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}
export function r2(options: R2Options): StorageProvider {
  if (!options.endpoint && !options.accountId)
    throw new StorageError('INVALID_INPUT', 'accountId or endpoint is required');
  if (!options.accessKeyId || !options.secretAccessKey)
    throw new StorageError('INVALID_INPUT', 'R2 access credentials are required');
  const config: S3Options = {
    bucket: options.bucket,
    region: 'auto',
    endpoint: options.endpoint || `https://${options.accountId}.r2.cloudflarestorage.com`,
    accessKeyId: options.accessKeyId,
    secretAccessKey: options.secretAccessKey,
  };
  return { ...s3(config), name: 'r2' };
}
