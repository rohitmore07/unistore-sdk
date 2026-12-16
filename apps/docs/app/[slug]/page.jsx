import { notFound } from 'next/navigation';
import { DocsBody, DocsTitle, DocsDescription } from 'fumadocs-ui/page';
import { pages } from '../../lib/content';
export function generateStaticParams() {
  return pages.map(({ slug }) => ({ slug }));
}
export async function generateMetadata({ params }) {
  const { slug } = await params;
  const p = pages.find((x) => x.slug === slug);
  return { title: p ? `${p.title} - Unistore Docs` : 'Not found' };
}
export default async function Page({ params }) {
  const { slug } = await params;
  const p = pages.find((x) => x.slug === slug);
  if (!p) notFound();
  const index = pages.indexOf(p);
  return (
    <div className="page-shell">
      <div className="breadcrumb">
        DOCS <span>/</span> {p.group} <span>/</span> {p.title.toUpperCase()}
      </div>
      <article>
        <DocsTitle>{p.title}</DocsTitle>
        <DocsDescription>{p.description}</DocsDescription>
        <DocsBody>
          <div className="prose-content">
            <p>{p.text}</p>
            {p.note && (
              <div className="note">
                <b>EARLY DEVELOPMENT</b>
                <br />
                {p.note}
              </div>
            )}
            <div className="example-header">
              <span>EXAMPLE</span>
              <span>
                {p.slug === 'getting-started' || p.slug === 'installation' ? 'SHELL' : 'TYPESCRIPT'}
              </span>
            </div>
            <pre>
              <code>{p.code}</code>
            </pre>
            <h2>Keep building</h2>
            <p>
              Adapters provide a shared API, but cloud providers differ in credentials, limits and
              operational behavior. Check capabilities and test with a dedicated bucket before
              deploying.
            </p>
          </div>
        </DocsBody>
      </article>
      <div className="page-nav">
        {index > 0 && (
          <a href={'/' + pages[index - 1].slug}>
            <small>← PREVIOUS</small>
            <br />
            {pages[index - 1].title}
          </a>
        )}
        {index < pages.length - 1 && (
          <a href={'/' + pages[index + 1].slug}>
            <small>NEXT →</small>
            <br />
            {pages[index + 1].title}
          </a>
        )}
      </div>
      <footer>
        UNISTORE / DEVELOPER DOCUMENTATION <span>BUILT IN THE OPEN ◈</span>
      </footer>
    </div>
  );
}
