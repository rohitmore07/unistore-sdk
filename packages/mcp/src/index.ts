import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { type StorageProvider } from '@unistore/core';

export type McpPermission = 'read' | 'write' | 'delete';
export interface UniStoreMcpOptions {
  storage: StorageProvider;
  /** Non-empty, slash-terminated namespace to which every key is confined. */
  allowedPrefix: string;
  permissions: readonly McpPermission[];
  /** Maximum decoded upload/download size. Defaults to 1 MiB. */
  maxBytes?: number;
}
/** Creates a local MCP server. Authentication belongs to the transport/host, not this library. */
export function createMcpServer({
  storage,
  allowedPrefix,
  permissions,
  maxBytes = 1024 * 1024,
}: UniStoreMcpOptions): McpServer {
  const validPath = (s: string, allowEmpty = false) => {
    if (
      (!allowEmpty && !s) ||
      s.startsWith('/') ||
      s.includes('\\') ||
      /[\x00-\x1f\x7f]/.test(s) ||
      s.split('/').some((p) => p === '.' || p === '..')
    )
      throw new Error('Invalid path');
    return s;
  };
  validPath(allowedPrefix);
  if (!allowedPrefix.endsWith('/')) throw new Error('allowedPrefix must end with /');
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > 10 * 1024 * 1024)
    throw new Error('maxBytes must be between 1 and 10485760');
  const key = (path: string) => allowedPrefix + validPath(path);
  const prefix = (path = '') => allowedPrefix + validPath(path, true);
  const requirePermission = (permission: McpPermission) => {
    if (!permissions.includes(permission)) throw new Error(`Permission denied: ${permission}`);
  };
  const result = (data: unknown) => ({
    content: [{ type: 'text' as const, text: JSON.stringify(data) }],
  });
  const server = new McpServer({ name: 'unistore', version: '0.1.0' });
  const path = z.string().min(1).max(1024).describe('Key relative to the authorized prefix');
  const prefixArg = z.string().max(1024).optional().describe('Relative key prefix');
  server.registerTool(
    'list_files',
    {
      description: 'List files within the authorized prefix',
      inputSchema: {
        prefix: prefixArg,
        cursor: z.string().optional(),
        limit: z.number().int().min(1).max(100).optional(),
      },
    },
    async (input) => {
      requirePermission('read');
      const page = await storage.list({
        prefix: prefix(input.prefix),
        cursor: input.cursor,
        limit: input.limit ?? 100,
      });
      // Never return objects outside the grant even if a provider behaves incorrectly.
      return result({
        ...page,
        objects: page.objects
          .filter((o) => o.key.startsWith(allowedPrefix))
          .map((o) => ({ ...o, key: o.key.slice(allowedPrefix.length) })),
      });
    },
  );
  server.registerTool(
    'search_files',
    {
      description: 'Search one page of authorized file names; use the returned cursor for more',
      inputSchema: {
        query: z.string().min(1).max(256),
        prefix: prefixArg,
        cursor: z.string().optional(),
      },
    },
    async ({ query, prefix: p, cursor }) => {
      requirePermission('read');
      const page = await storage.list({ prefix: prefix(p), cursor, limit: 100 });
      return result({
        objects: page.objects
          .filter(
            (o) =>
              o.key.startsWith(allowedPrefix) && o.key.slice(allowedPrefix.length).includes(query),
          )
          .map((o) => ({ ...o, key: o.key.slice(allowedPrefix.length) })),
        cursor: page.cursor,
      });
    },
  );
  server.registerTool(
    'upload_file',
    {
      description: 'Upload base64 data to an authorized relative key',
      inputSchema: {
        key: path,
        base64: z.string().max(Math.ceil(maxBytes / 3) * 4 + 4),
        contentType: z.string().optional(),
      },
    },
    async ({ key: k, base64, contentType }) => {
      requirePermission('write');
      const absolute = key(k);
      if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64))
        throw new Error('Invalid base64');
      const body = Buffer.from(base64, 'base64');
      if (body.byteLength > maxBytes) throw new Error('File exceeds size limit');
      const object = await storage.upload({ key: absolute, body, contentType });
      return result({ ...object, key: k });
    },
  );
  server.registerTool(
    'download_file',
    { description: 'Download an authorized file as base64', inputSchema: { key: path } },
    async ({ key: k }) => {
      requirePermission('read');
      const absolute = key(k);
      const meta = await storage.getMetadata({ key: absolute });
      if (meta.size === undefined || meta.size > maxBytes)
        throw new Error('File is too large or its size is unknown');
      const file = await storage.download({ key: absolute });
      if (file.body.byteLength > maxBytes) throw new Error('File exceeds size limit');
      return result({
        key: k,
        contentType: file.metadata.contentType,
        base64: Buffer.from(file.body).toString('base64'),
      });
    },
  );
  server.registerTool(
    'delete_file',
    { description: 'Delete an authorized file', inputSchema: { key: path } },
    async ({ key: k }) => {
      requirePermission('delete');
      await storage.delete({ key: key(k) });
      return result({ key: k, deleted: true });
    },
  );
  server.registerTool(
    'get_file_metadata',
    { description: 'Get metadata for an authorized file', inputSchema: { key: path } },
    async ({ key: k }) => {
      requirePermission('read');
      const object = await storage.getMetadata({ key: key(k) });
      return result({ ...object, key: k });
    },
  );
  return server;
}
/** Connect an MCP server to stdin/stdout. Do not write logs to stdout. */
export async function runMcpStdio(options: UniStoreMcpOptions): Promise<void> {
  await createMcpServer(options).connect(new StdioServerTransport());
}
