import 'fumadocs-ui/style.css';
import './style.css';
import { RootProvider } from 'fumadocs-ui/provider/next';
import { pages } from '../lib/content';
export const metadata = {
  title: 'Unistore Docs',
  description: 'Documentation for the unified cloud storage SDK.',
  icons: {
    icon: '/icon.svg',
  },
};
export default function Layout({ children }) {
  const groups = [...new Set(pages.map((p) => p.group))];
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <RootProvider>
          <header className="top">
            <a className="logo" href="/">
              ◈{' '}
              <strong>
                unistore<span>.</span>
              </strong>
            </a>
            <span className="top-divider" />
            <span className="top-title">DOCUMENTATION</span>
            <div className="top-right">
              <a href="https://unistore-docs.vercel.app/">Docs</a>
              <a href="https://github.com/topics/object-storage">GitHub ↗</a>
            </div>
          </header>
          <div className="shell">
            <aside>
              <div className="sidebar-label">DOCUMENTATION</div>
              {groups.map((g) => (
                <div className="nav-group" key={g}>
                  <h3>{g}</h3>
                  {pages
                    .filter((p) => p.group === g)
                    .map((p) => (
                      <a href={'/' + p.slug} key={p.slug}>
                        {p.title}
                      </a>
                    ))}
                </div>
              ))}
            </aside>
            <main>{children}</main>
          </div>
        </RootProvider>
      </body>
    </html>
  );
}
