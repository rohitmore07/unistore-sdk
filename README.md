# UniStore

One storage API. Every cloud. UniStore is a TypeScript interface for object storage, with AWS S3, Cloudflare R2, Google Cloud Storage, and Azure Blob adapters and an in-memory test adapter.

## Status

**Early development (packages are not published to npm):** S3 and R2 use AWS SDK v3, GCS uses the Google Cloud Storage SDK, and Azure uses the Azure Blob SDK. Live integrations require your own credentials and buckets and have not been verified against live accounts. The mock is for tests only. The MCP server, Fumadocs-based documentation, migration helper, examples, CI, and a manually triggered publishing workflow are included. Live cloud integration tests, production security hardening, and a public npm release remain outstanding. No credentials are included.

## Quick start

Requires Node.js 20+ and pnpm 9. `corepack enable && corepack prepare pnpm@9.15.9 --activate` if needed.

```bash
pnpm install
pnpm build
pnpm test
pnpm dev                 # playground on :3000
pnpm docs                # documentation on :3001 (in another terminal)
```

Open http://localhost:3000. The playground defaults to an explicitly labeled in-memory demo. Live mode uses environment variables **on the server only**, never credentials entered into the browser. Configured S3, R2, GCS, and Azure providers can be selected in the playground; only demo is available without configuration. See `.env.example`. Do not expose the playground to untrusted networks: it has no authentication and grants its users access to the configured bucket.

## SDK

```ts
import { createStorage } from '@unistore/core';
import { s3 } from '@unistore/s3';
const storage = createStorage({
  provider: s3({
    bucket: process.env.AWS_BUCKET!,
    region: process.env.AWS_REGION!,
    // Credentials are optional: AWS's default credential chain is used if omitted.
  }),
});
await storage.upload({ key: 'hello.txt', body: 'Hello, world!', contentType: 'text/plain' });
const file = await storage.download({ key: 'hello.txt' });
console.log(new TextDecoder().decode(file.body));
```

Switch to `r2({ accountId, bucket, accessKeyId, secretAccessKey })` from `@unistore/r2` without changing application calls. R2 uses `region: auto` and the S3-compatible API. Supply an HTTPS endpoint instead of accountId if needed.

`list` uses opaque cursors. `delete` is idempotent on S3. `move` is copy then delete, **not atomic**; a failed delete leaves both objects. Downloads buffer the whole object in memory. Signed URLs are bearer credentials; keep them private. Multipart uploads require `uploadPart`, sorted on completion; S3 enforces minimum part sizes. Always abort abandoned uploads.

Errors from `createStorage` have `code` (`AUTHENTICATION`, `PERMISSION`, `NOT_FOUND`, `NETWORK`, `RATE_LIMIT`, `UPLOAD_FAILED`, `UNSUPPORTED`, `INVALID_INPUT`, `UNKNOWN`) and preserve the original cause. Provider behavior and error codes can vary. Inspect `storage.capabilities` before optional operations. The `onOperation` callback provides per-request duration, success, size where available, and error; do not log sensitive details.

## Testing and development

`@unistore/testing` supplies `mock()` for deterministic tests; it is never used as a live provider. `pnpm test` runs the contract tests and local S3-compatible HTTP integration tests after `pnpm build`. To use a real bucket, configure a dedicated test bucket and credentials yourself. No live tests run by default. Package exports point to compiled `dist/` and each adapter is independent of core.

## Security

The playground server reads secrets only from environment variables. It is intended for local use; it has no login, multi-user isolation, CSRF protection, or production hardening. Never deploy it publicly with credentials. Avoid placing secrets in issue reports or telemetry.

## Google Cloud Storage

```ts
import { createStorage } from '@unistore/core';
import { gcs } from '@unistore/gcs';
// Uses Application Default Credentials, or provide projectId and keyFilename.
const storage = createStorage({ provider: gcs({ bucket: process.env.GCS_BUCKET! }) });
await storage.upload({ key: 'hello.txt', body: 'Hello from GCS' });
```

GCS V4 signed URLs need signing-capable credentials. Multipart is not implemented; check `capabilities`. Downloads buffer objects in memory.

## Azure Blob Storage

```ts
import { createStorage } from '@unistore/core';
import { azure } from '@unistore/azure';
const storage = createStorage({
  provider: azure({
    container: process.env.AZURE_CONTAINER!,
    connectionString: process.env.AZURE_STORAGE_CONNECTION_STRING!,
  }),
});
await storage.upload({ key: 'hello.txt', body: 'Hello from Azure' });
```

You can instead supply `accountUrl` and an Azure `StorageSharedKeyCredential` or `TokenCredential`. Signed URLs require a shared key; the capability is false for token credentials. Azure copies are buffered downloads followed by uploads, not server-side copies. Multipart is not implemented.

## Migrate storage

```ts
import { createStorage, migrateStorage } from '@unistore/core';
import { s3 } from '@unistore/s3';
import { gcs } from '@unistore/gcs';
const source = createStorage({
  provider: s3({ bucket: process.env.SOURCE_BUCKET!, region: process.env.AWS_REGION! }),
});
const destination = createStorage({ provider: gcs({ bucket: process.env.GCS_BUCKET! }) });
const report = await migrateStorage({
  source,
  destination,
  prefix: 'images/',
  retries: 2,
  completedKeys: [], // supply previously persisted completed keys to resume
  onProgress: (event) => console.log(event.key, event.status),
});
console.log(report.completed, report.failed, report.skipped);
```

Migration runs sequentially, buffers each file in memory, and reads the destination back to verify SHA-256 by default. It copies the observed content type and user metadata, not ACLs, versions, or every provider-specific property. Existing destination keys are overwritten. Failed entries can leave a destination object behind; persist completed keys externally to resume. Do not migrate into the same underlying bucket or overlapping namespaces. A list failure rejects the entire operation.

## MCP server

The optional `@unistore/mcp` package exposes `list_files`, `search_files`, `upload_file`, `download_file`, `delete_file`, and `get_file_metadata` over an MCP transport. Keys are relative to a mandatory slash-terminated `allowedPrefix`. Grant `read`, `write`, and `delete` explicitly. The package does not authenticate clients; use it only with a trusted local MCP host or add authentication at the transport boundary. Files are transferred as base64 with a configurable 1 MiB default limit (maximum 10 MiB). List/search results are paginated; search checks one page per call.

```ts
import { runMcpStdio } from '@unistore/mcp';
// storage is a createStorage() instance configured with your provider.
await runMcpStdio({ storage, allowedPrefix: 'agent/', permissions: ['read'] });
```

Provider-level IAM restrictions are still essential: MCP path checks are not a substitute for cloud IAM. The server checks metadata size before downloading but a concurrent object change could still cause a larger buffered download. Treat both storage contents and MCP clients as untrusted.

## Documentation, examples, and release

`pnpm docs` starts the documentation at http://localhost:3001. `examples/express` and `examples/nextjs` have local-only usage instructions and default to the in-memory mock. `pnpm lint`, `pnpm format`, and `pnpm typecheck` are available. CI builds and runs tests on Node 20. The manual GitHub Actions publishing workflow requires an `NPM_TOKEN`, package namespace access, and unused versions. It has not been executed. Do not assume the `@unistore` namespace is available.
