export default function Page() {
  return (
    <main style={{ fontFamily: 'system-ui', maxWidth: 700, margin: '80px auto', padding: 20 }}>
      <h1>Unistore + Next.js</h1>
      <p>
        This local integration example lists files through a server-only route. Demo mode is
        in-memory; configure S3 with server environment variables.
      </p>
      <a href="/api/files">View the JSON response →</a>
      <p>Do not expose this example publicly: it has no authentication.</p>
    </main>
  );
}
