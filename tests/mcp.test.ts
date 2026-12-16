import { describe, it, expect } from 'vitest';
import { Client } from '../packages/mcp/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { InMemoryTransport } from '../packages/mcp/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js';
import { createMcpServer } from '../packages/mcp/dist/index.js';
import { createStorage } from '../packages/core/dist/index.js';
import { mock } from '../packages/testing/dist/index.js';

describe('MCP server', () => {
  it('exposes tools while enforcing prefix and permissions', async () => {
    const storage = createStorage({ provider: mock() });
    await storage.upload({ key: 'agent/file.txt', body: 'allowed' });
    await storage.upload({ key: 'other/secret.txt', body: 'secret' });
    const server = createMcpServer({ storage, allowedPrefix: 'agent/', permissions: ['read'] });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test', version: '1.0' });
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
    try {
      const tools = await client.listTools();
      expect(tools.tools.map((t) => t.name)).toContain('list_files');
      const listed = await client.callTool({ name: 'list_files', arguments: {} });
      expect(JSON.stringify(listed)).toContain('file.txt');
      expect(JSON.stringify(listed)).not.toContain('secret.txt');
      const denied = await client.callTool({ name: 'delete_file', arguments: { key: 'file.txt' } });
      expect(denied.isError).toBe(true);
      expect(await storage.exists({ key: 'agent/file.txt' })).toBe(true);
      const traversal = await client.callTool({
        name: 'download_file',
        arguments: { key: '../other/secret.txt' },
      });
      expect(traversal.isError).toBe(true);
    } finally {
      await client.close();
      await server.close();
    }
  });
  it('rejects empty or non-directory grants', () => {
    const storage = createStorage({ provider: mock() });
    expect(() => createMcpServer({ storage, allowedPrefix: '', permissions: ['read'] })).toThrow();
    expect(() =>
      createMcpServer({ storage, allowedPrefix: 'agent', permissions: ['read'] }),
    ).toThrow();
  });
});
