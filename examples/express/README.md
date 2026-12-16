# Express example

From the monorepo root: `pnpm build && pnpm --filter @unistore/example-express dev`. Defaults to ephemeral demo memory. Try `curl -X POST localhost:3003/files -H 'Content-Type: application/json' -d '{"key":"hello.txt","text":"hello"}'` and `curl localhost:3003/files`.

For a local S3 bucket, set `UNISTORE_PROVIDER=s3`, `AWS_BUCKET`, `AWS_REGION`, and AWS credentials using the default credential chain. **Local demonstration only:** no authentication, CSRF protection, or per-user access control. Do not expose this server or production credentials to untrusted clients.
