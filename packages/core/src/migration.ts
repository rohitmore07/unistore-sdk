import { createHash } from 'node:crypto';
import type { StorageProvider } from './index.js';

export interface MigrationProgress {
  key: string;
  status: 'completed' | 'failed' | 'skipped';
  completed: number;
  failed: number;
  skipped: number;
  error?: unknown;
}
export interface MigrationOptions {
  source: StorageProvider;
  destination: StorageProvider;
  prefix?: string;
  /** Keys already successfully copied in a previous run. Persist these yourself. */
  completedKeys?: Iterable<string>;
  /** Number of retries after the initial attempt, per file. Defaults to 2. */
  retries?: number;
  /** Verify SHA-256 by reading the destination back. Defaults to true. */
  verifyChecksum?: boolean;
  onProgress?: (progress: MigrationProgress) => void;
}
export interface MigrationReport {
  completed: string[];
  failed: { key: string; error: unknown }[];
  skipped: string[];
}

/** Sequential, buffered copy. A listing failure rejects the migration; individual file failures are reported. */
export async function migrateStorage(options: MigrationOptions): Promise<MigrationReport> {
  const { source, destination, prefix, onProgress } = options;
  if (source === destination)
    throw new Error('Source and destination must be different storage instances');
  const retries = options.retries ?? 2;
  if (!Number.isInteger(retries) || retries < 0 || retries > 10)
    throw new Error('retries must be an integer from 0 to 10');
  const already = new Set(options.completedKeys ?? []);
  const report: MigrationReport = { completed: [], failed: [], skipped: [] };
  let cursor: string | undefined;
  const seenCursors = new Set<string>();
  const hash = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
  do {
    const page = await source.list({ prefix, cursor });
    for (const object of page.objects) {
      const key = object.key;
      if (already.has(key)) {
        report.skipped.push(key);
        onProgress?.({
          key,
          status: 'skipped',
          completed: report.completed.length,
          failed: report.failed.length,
          skipped: report.skipped.length,
        });
        continue;
      }
      let failure: unknown;
      let success = false;
      for (let attempt = 0; attempt <= retries; attempt++) {
        try {
          const file = await source.download({ key });
          await destination.upload({
            key,
            body: file.body,
            contentType: file.metadata.contentType,
            metadata: file.metadata.metadata,
          });
          if (options.verifyChecksum !== false) {
            const copied = await destination.download({ key });
            if (hash(file.body) !== hash(copied.body))
              throw new Error(`Checksum mismatch for ${key}`);
          }
          success = true;
          break;
        } catch (error) {
          failure = error;
          if (attempt < retries)
            await new Promise((resolve) => setTimeout(resolve, Math.min(100 * 2 ** attempt, 2000)));
        }
      }
      if (success) report.completed.push(key);
      else report.failed.push({ key, error: failure });
      onProgress?.({
        key,
        status: success ? 'completed' : 'failed',
        completed: report.completed.length,
        failed: report.failed.length,
        skipped: report.skipped.length,
        ...(success ? {} : { error: failure }),
      });
    }
    cursor = page.cursor;
    if (cursor && seenCursors.has(cursor))
      throw new Error('Source returned a repeated pagination cursor');
    if (cursor) seenCursors.add(cursor);
  } while (cursor);
  return report;
}
