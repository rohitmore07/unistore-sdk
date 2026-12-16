# Next.js example

From the monorepo root: `pnpm build && pnpm --filter @unistore/example-nextjs dev`, then visit http://localhost:3002. Defaults to an ephemeral in-memory demo. Set `UNISTORE_PROVIDER=s3`, `AWS_BUCKET`, `AWS_REGION`, and the AWS default credentials server-side for a real bucket. This local-only sample has no authentication or tenant isolation and must not be publicly deployed as-is.
