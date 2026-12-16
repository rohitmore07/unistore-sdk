'use client';
import { useEffect, useState } from 'react';
const Icon = ({ name, size = 18 }) => {
  const paths = {
    box: (
      <>
        <path d="M12 3 3.5 7.5v9L12 21l8.5-4.5v-9L12 3Z" />
        <path d="m3.5 7.5 8.5 4.7 8.5-4.7M12 12.2V21M7.7 5.3l8.7 4.8" />
      </>
    ),
    arrow: (
      <>
        <path d="M4 12h15M14 7l5 5-5 5" />
      </>
    ),
    copy: (
      <>
        <rect x="8" y="8" width="11" height="11" rx="1" />
        <path d="M16 8V5H5v11h3" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    github: (
      <>
        <path d="M9 19c-4 1.2-4-2-5-2.5M14.5 22v-3.1c0-.9.1-1.3-.4-1.8 2.8-.3 5.7-1.4 5.7-6.2 0-1.4-.5-2.5-1.3-3.4.1-.3.6-1.6-.1-3.3 0 0-1.1-.3-3.5 1.3a12 12 0 0 0-6.3 0C6.2 3.9 5.1 4.2 5.1 4.2c-.7 1.7-.2 3-.1 3.3-.8.9-1.3 2-1.3 3.4 0 4.8 2.9 5.9 5.7 6.2-.4.4-.5.9-.5 1.8V22" />
      </>
    ),
    terminal: (
      <>
        <path d="m5 7 5 5-5 5M12 18h7" />
      </>
    ),
    layers: (
      <>
        <path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5" />
      </>
    ),
    shield: (
      <>
        <path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6l-7-3Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    zap: <path d="m13 2-8 11h6l-1 9 9-12h-6l1-8Z" />,
    file: (
      <>
        <path d="M6 3h8l4 4v14H6zM14 3v5h4" />
      </>
    ),
    trash: (
      <>
        <path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5" />
      </>
    ),
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
};
const code = `import { createStorage } from '@unistore/core';\nimport { s3 } from '@unistore/s3';\n\nconst storage = createStorage({\n  provider: s3({\n    bucket: 'my-app-files',\n    region: 'ap-south-1',\n  }),\n});\n\nawait storage.upload({\n  key: 'avatars/profile.png',\n  body: file,\n  contentType: 'image/png',\n});`;
const r2code = `import { createStorage } from '@unistore/core';\nimport { r2 } from '@unistore/r2';\n\nconst storage = createStorage({\n  provider: r2({\n    bucket: 'my-app-files',\n    accountId: process.env.R2_ACCOUNT_ID,\n    accessKeyId: process.env.R2_ACCESS_KEY_ID,\n    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,\n  }),\n});\n\nawait storage.upload({\n  key: 'avatars/profile.png',\n  body: file,\n  contentType: 'image/png',\n});`;
function Code({ text }) {
  return (
    <pre>
      {text.split('\n').map((line, i) => (
        <div className="code-line" key={i}>
          <span className="line-no">{String(i + 1).padStart(2, '0')}</span>
          <span className="code-text">
            {line.split(/('.*?'|\b(?:import|from|const|await)\b)/g).map((p, j) => (
              <span
                key={j}
                className={
                  p.startsWith("'")
                    ? 'string'
                    : ['import', 'from', 'const', 'await'].includes(p)
                      ? 'keyword'
                      : ''
                }
              >
                {p}
              </span>
            ))}
          </span>
        </div>
      ))}
    </pre>
  );
}
export default function Home() {
  const [tab, setTab] = useState('s3'),
    [copied, setCopied] = useState(false),
    [mode, setMode] = useState('demo'),
    [available, setAvailable] = useState(['demo']),
    [objects, setObjects] = useState([]),
    [response, setResponse] = useState('Ready to make a request.'),
    [busy, setBusy] = useState(false),
    [theme, setTheme] = useState('dark');
  async function refresh(provider) {
    try {
      let r = await fetch(
        '/api/storage' + (provider ? '?provider=' + encodeURIComponent(provider) : ''),
      );
      let d = await r.json();
      if (!r.ok) throw Error(d.message);
      setMode(d.mode);
      setAvailable(d.available);
      setObjects(d.objects || []);
    } catch (e) {
      setResponse(e.message);
      setObjects([]);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  async function action(type, extra = {}) {
    setBusy(true);
    try {
      let f = new FormData();
      f.set('action', type);
      f.set('provider', mode);
      Object.entries(extra).forEach(([k, v]) => f.set(k, v));
      let r = await fetch('/api/storage', { method: 'POST', body: f });
      let d = await r.json();
      setResponse(JSON.stringify(d, null, 2));
      if (!r.ok) throw Error(d.message);
      await refresh(mode);
    } catch (e) {
      setResponse((x) => (x.startsWith('{') ? x : e.message));
    } finally {
      setBusy(false);
    }
  }
  const copy = async () => {
    await navigator.clipboard.writeText('npm install @unistore/core @unistore/s3');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <main data-theme={theme}>
      <div className="announcement">
        <span className="green-dot" /> Meet a simpler way to work with storage <span>↗</span>
      </div>
      <header>
        <a className="brand" href="#">
          <span className="brand-mark">
            <Icon name="box" size={19} />
          </span>
          unistore<span className="brand-dot">.</span>
        </a>
        <nav>
          <a href="https://unistore-docs.vercel.app/">
            Docs<span className="nav-external"></span>
          </a>
          <a href="#providers">Providers</a>
          <a href="#playground">Playground</a>
          <a href="https://github.com/topics/object-storage" target="_blank">
            GitHub <span className="nav-external">↗</span>
          </a>
        </nav>
        <div className="header-right">
          <button
            className="theme-toggle"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            title="Toggle theme"
          >
            {theme === 'dark' ? '☼' : '☾'}
          </button>
          <a className="btn btn-light small" href="#docs">
            Get started <Icon name="arrow" size={15} />
          </a>
        </div>
      </header>
      <section className="hero wrap">
        <div className="hero-copy">
          <a className="eyebrow" href="#providers">
            <span className="eyebrow-dot" /> THE OPEN-SOURCE STORAGE SDK <span>↗</span>
          </a>
          <h1>
            One storage API.
            <br />
            <span>Every cloud.</span>
          </h1>
          <p className="hero-description">
            Integrate multiple cloud storage providers through one consistent TypeScript SDK. Switch
            providers without rewriting your application.
          </p>
          <div className="hero-actions">
            <a className="btn btn-light" href="#docs">
              Start building <Icon name="arrow" size={17} />
            </a>
            <a
              className="btn btn-outline"
              href="https://github.com/topics/object-storage"
              target="_blank"
            >
              <Icon name="github" size={17} /> Explore ecosystem
            </a>
          </div>
          <div className="install-label">INSTALL IN YOUR PROJECT</div>
          <div className="install">
            <span className="prompt">$</span>
            <code>npm install @unistore/core @unistore/s3</code>
            <button onClick={copy} aria-label="Copy install command">
              <Icon name={copied ? 'check' : 'copy'} size={16} />
            </button>
          </div>
          <div className="hero-note">
            <span>✳</span> Built for developers. Designed to be yours.
          </div>
        </div>
        <div className="hero-visual">
          <div className="visual-top">
            <span>
              <span className="tiny-square" /> UNIFIED BY DESIGN
            </span>
            <span>01 / ARCHITECTURE</span>
          </div>
          <div className="diagram">
            <div className="diagram-app">
              <span className="node-icon">
                <Icon name="terminal" />
              </span>
              <div>
                <b>Your application</b>
                <small>One consistent API</small>
              </div>
              <span className="node-arrow">↗</span>
            </div>
            <div className="connector vertical" />
            <div className="diagram-core">
              <span className="core-symbol">
                <Icon name="box" size={29} />
              </span>
              <div>
                <b>UniStore</b>
                <small>UNIFIED STORAGE LAYER</small>
              </div>
              <span className="core-version">SDK</span>
            </div>
            <div className="tree">
              <div />
              <div />
              <div />
              <div />
            </div>
            <div className="provider-nodes">
              <div>
                <span className="aws-symbol">a</span>
                <b>Amazon S3</b>
                <small>OBJECT STORAGE</small>
              </div>
              <div>
                <span className="cloud-symbol">☁</span>
                <b>Cloudflare R2</b>
                <small>OBJECT STORAGE</small>
              </div>
              <div>
                <span className="google-symbol">G</span>
                <b>Google Cloud</b>
                <small>OBJECT STORAGE</small>
              </div>
              <div>
                <span className="azure-symbol">◆</span>
                <b>Azure Blob</b>
                <small>OBJECT STORAGE</small>
              </div>
            </div>
          </div>
          <div className="visual-bottom">
            <span>
              <span className="green-dot" /> ONE INTERFACE. MORE POSSIBILITY.
            </span>
            <span>UNISTORE / 001</span>
          </div>
        </div>
      </section>
      <section id="providers" className="provider-strip">
        <div className="wrap provider-inner">
          <span className="strip-label">ONE SDK. YOUR CHOICE.</span>
          <div className="provider-word">
            <strong className="aws-text">aws</strong>
            <span>Amazon S3</span>
          </div>
          <div className="provider-word">
            <strong className="cf-text">☁</strong>
            <span>Cloudflare R2</span>
          </div>
          <div className="provider-word">
            <strong className="g-text">G</strong>
            <span>Google Cloud</span>
          </div>
          <div className="provider-word">
            <strong className="az-text">◆</strong>
            <span>Azure Blob</span>
          </div>
        </div>
      </section>
      <section className="section wrap code-section" id="docs">
        <div className="section-intro">
          <div className="section-kicker">
            <span>01</span> THE DEVELOPER EXPERIENCE
          </div>
          <h2>
            Storage, without
            <br />
            <span>the strings attached.</span>
          </h2>
          <p>
            One clean interface for the storage you already use. Spend less time on
            provider-specific code and more time building what matters.
          </p>
          <a className="text-link" href="#playground">
            Try the playground <Icon name="arrow" size={16} />
          </a>
          <div className="benefit">
            <span className="benefit-icon">
              <Icon name="layers" />
            </span>
            <div>
              <b>Switch providers, not your code.</b>
              <small>Change the adapter. Keep your application logic.</small>
            </div>
          </div>
        </div>
        <div className="code-window">
          <div className="window-top">
            <div className="window-dots">
              <i />
              <i />
              <i />
            </div>
            <span>storage.ts</span>
            <span className="window-type">TYPESCRIPT</span>
          </div>
          <div className="code-tabs">
            <button onClick={() => setTab('s3')} className={tab === 's3' ? 'active' : ''}>
              Amazon S3
            </button>
            <button onClick={() => setTab('r2')} className={tab === 'r2' ? 'active' : ''}>
              Cloudflare R2
            </button>
            <span>↗</span>
          </div>
          <Code text={tab === 's3' ? code : r2code} />
          <div className="code-footer">
            <span>
              <span className="green-dot" /> READY TO BUILD
            </span>
            <span>TypeScript</span>
          </div>
        </div>
      </section>
      <section className="features-section">
        <div className="wrap">
          <div className="section-kicker">
            <span>02</span> BUILT FOR THE WAY YOU BUILD
          </div>
          <div className="feature-heading">
            <h2>
              Everything you need.
              <br />
              <span>Nothing you don't.</span>
            </h2>
            <p>
              Thoughtful primitives for real-world storage workflows, with a developer experience
              that just makes sense.
            </p>
          </div>
          <div className="features-grid">
            {[
              [
                'layers',
                'One unified API',
                'Upload, download, list, copy, and more with a consistent interface across providers.',
              ],
              [
                'shield',
                'Predictable by design',
                'Typed inputs, normalized errors, and capability detection keep surprises to a minimum.',
              ],
              [
                'zap',
                'Made for developers',
                'TypeScript-first, independently packaged adapters, and an in-memory provider for tests.',
              ],
            ].map(([icon, title, desc], i) => (
              <div className="feature" key={title}>
                <div className="feature-top">
                  <span className="feature-icon">
                    <Icon name={icon} size={20} />
                  </span>
                  <span>0{i + 1} / 03</span>
                </div>
                <h3>{title}</h3>
                <p>{desc}</p>
                <a href="#playground">
                  EXPLORE <span>↗</span>
                </a>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="section wrap play-section" id="playground">
        <div className="section-kicker">
          <span>03</span> TRY IT OUT
        </div>
        <div className="play-heading">
          <div>
            <h2>See it in action.</h2>
            <p>Explore the API in a safe, in-memory environment. No credentials needed.</p>
          </div>
          <span className="mode-badge">
            <span className="green-dot" />{' '}
            {mode === 'demo' ? 'DEMO MODE' : `${mode.toUpperCase()} CONNECTED`}
          </span>
        </div>
        <div className="play-box">
          <div className="play-main">
            <div className="play-title">
              <div>
                <b>Storage explorer</b>
                <small>
                  {mode === 'demo'
                    ? 'Ephemeral in-memory provider'
                    : 'Configured server-side provider'}
                </small>
              </div>
              <div className="play-controls">
                <select
                  value={mode}
                  disabled={busy}
                  aria-label="Storage provider"
                  onChange={(e) => refresh(e.target.value)}
                >
                  {available.map((p) => (
                    <option key={p} value={p}>
                      {p === 'demo' ? 'Demo (in memory)' : p.toUpperCase()}
                    </option>
                  ))}
                </select>
                <label className="upload-btn">
                  {busy ? 'Working...' : '+ Upload file'}
                  <input
                    type="file"
                    disabled={busy}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) action('upload', { file, key: file.name });
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
            <div className="file-head">
              <span>NAME</span>
              <span>SIZE</span>
              <span>ACTIONS</span>
            </div>
            {objects.length ? (
              objects.map((o) => (
                <div className="file-row" key={o.key}>
                  <span>
                    <Icon name="file" size={15} /> {o.key}
                  </span>
                  <span>{o.size ?? '—'} B</span>
                  <span>
                    <button onClick={() => action('signed', { key: o.key })} disabled={busy}>
                      URL
                    </button>
                    <button
                      onClick={() => action('delete', { key: o.key })}
                      disabled={busy}
                      aria-label={'Delete ' + o.key}
                    >
                      <Icon name="trash" size={15} />
                    </button>
                  </span>
                </div>
              ))
            ) : (
              <div className="empty">
                <Icon name="box" size={25} />
                <b>No files yet</b>
                <span>Upload a file to get started.</span>
              </div>
            )}
          </div>
          <div className="play-response">
            <div className="response-title">
              <span>REQUEST / RESPONSE</span>
              <span>●</span>
            </div>
            <pre>{response}</pre>
          </div>
        </div>
        <p className="play-note">
          Demo files live in server memory and may disappear on restart. Live mode requires
          server-side environment configuration; never deploy the playground publicly with
          credentials.
        </p>
      </section>
      <section className="cta-section">
        <div className="wrap cta">
          <div>
            <div className="section-kicker">
              <span>04</span> START BUILDING
            </div>
            <h2>
              One less thing
              <br />
              <span>to worry about.</span>
            </h2>
            <p>Good infrastructure should get out of your way. Start building with UniStore.</p>
            <a href="#docs" className="btn btn-light">
              Get started <Icon name="arrow" size={16} />
            </a>
          </div>
          <div className="cta-code">
            <span>$</span> npm install @unistore/core @unistore/s3{' '}
            <button onClick={copy}>
              <Icon name={copied ? 'check' : 'copy'} size={16} />
            </button>
          </div>
        </div>
      </section>
      <footer className="wrap">
        <div>
          <a className="brand" href="#">
            <span className="brand-mark">
              <Icon name="box" size={18} />
            </span>
            unistore<span className="brand-dot">.</span>
          </a>
          <p>One API. Multiple providers. Zero lock-in.</p>
        </div>
        <div className="footer-links">
          <a href="https://unistore-docs.vercel.app/">Documentation</a>
          <a href="#playground">Playground</a>
          <a href="https://github.com/topics/object-storage">GitHub ↗</a>
        </div>
        <div className="footer-bottom">
          <span>© 2026 UNISTORE. BUILT IN THE OPEN.</span>
          <span>
            MADE FOR DEVELOPERS, EVERYWHERE. <span className="green-dot" />
          </span>
        </div>
      </footer>
    </main>
  );
}
