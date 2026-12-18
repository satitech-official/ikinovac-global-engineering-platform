'use client';

import { useRef, useState } from 'react';
import { assetUrl } from '@/lib/assets';

const repository = 'satitech-official/ikinovac-global-engineering-platform';
const branch = 'main';
const contentPath = 'data/site-cms.json';
const seoFields = [
  ['title', 'Meta title', 160],
  ['description', 'Meta description', 500],
  ['keywords', 'Meta keywords (comma-separated)', 600],
  ['socialTitle', 'Social preview title', 160],
  ['socialDescription', 'Social preview description', 500],
  ['socialImage', 'Social preview image URL or site path', 600]
];
const copyFields = [['heading', 'Page headline', 100], ['intro', 'Page introduction', 550]];

function imagePath(value) {
  return /^\/(?!\/)[\w./%?&=+-]+$/.test(value) || /^https:\/\/[^\s"'<>\\]+$/i.test(value);
}

async function api(token, path, method = 'GET', body) {
  const response = await fetch(`https://api.github.com/repos/${repository}/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      ...(body && { 'Content-Type': 'application/json' })
    },
    ...(body && { body: JSON.stringify(body) })
  });
  if (!response.ok) throw new Error(
    response.status === 401 || response.status === 403 ? 'GitHub rejected access. Check the token, repository permission and organization approval.' :
    response.status === 409 || response.status === 422 ? 'GitHub rejected the update. Check branch rules or retry if the branch changed during publishing.' :
    `GitHub returned HTTP ${response.status}.`
  );
  return response.json();
}

async function readContent(token) {
  return api(token, `contents/${contentPath}?ref=${branch}`);
}

function Fields({ fields, entry, update }) {
  return fields.map(([key, label, max]) => {
    const Control = max >= 450 && key !== 'socialImage' ? 'textarea' : 'input';
    return <label key={key}>{label}
      <Control maxLength={max} value={entry[key] || ''} onChange={event => update(key, event.target.value)} />
    </label>;
  });
}

export default function Editor({ pages, products }) {
  const token = useRef('');
  const revision = useRef('');
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('pages');
  const [page, setPage] = useState('/');
  const [product, setProduct] = useState(products[0].id);
  const [pending, setPending] = useState({});
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState('');
  const [commit, setCommit] = useState('');
  const selected = tab === 'pages' ? page : product;
  const entry = data?.[tab]?.[selected] || {};
  const fallback = products.find(item => item.id === product);
  const gallery = entry.gallery || [];

  function update(key, value) {
    setDirty(true);
    setData(current => ({
      ...current,
      [tab]: { ...current[tab], [selected]: { ...current[tab][selected], [key]: value } }
    }));
  }

  async function signIn(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const value = new FormData(form).get('token').trim();
    form.reset();
    setBusy(true);
    setStatus('');
    try {
      const file = await readContent(value);
      const bytes = Uint8Array.from(atob(file.content), char => char.charCodeAt(0));
      setData(JSON.parse(new TextDecoder().decode(bytes)));
      revision.current = file.sha;
      token.current = value;
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function addImage(event) {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = '';
    if (!file) return;
    const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.type];
    if (!extension || file.size > 2 * 1024 * 1024) {
      setStatus('Choose a JPEG, PNG or WebP image up to 2 MB.');
      return;
    }
    setBusy(true);
    try {
      const image = new FileReader();
      const result = await new Promise((resolve, reject) => {
        image.onload = () => resolve(image.result);
        image.onerror = () => reject(new Error('Could not read the image.'));
        image.readAsDataURL(file);
      });
      const path = `/assets/cms/${crypto.randomUUID()}.${extension}`;
      setPending(current => ({ ...current, [path]: result }));
      update('gallery', [...gallery, { src: path, alt: fallback.name }]);
      setStatus('');
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    setStatus('');
    setCommit('');
    setBusy(true);
    try {
      for (const [path, item] of Object.entries(data.pages)) {
        if (item.socialImage && !imagePath(item.socialImage)) throw new Error(`Enter a valid social preview image on ${path}.`);
      }
      const uploads = new Set();
      for (const [id, item] of Object.entries(data.products)) {
        const seen = new Set();
        for (const image of item.gallery || []) {
          if (!imagePath(image.src) || !image.alt.trim() || seen.has(image.src)) {
            throw new Error(`Check the gallery for ${id}. Each image needs a unique HTTPS URL or site path and alt text.`);
          }
          seen.add(image.src);
          if (pending[image.src]) uploads.add(image.src);
        }
      }
      const access = token.current;
      const head = await api(access, `git/ref/heads/${branch}`);
      const latest = await api(access, `contents/${contentPath}?ref=${head.object.sha}`);
      if (latest.sha !== revision.current) throw new Error('Another editor published changes. Keep a copy of your edits, then sign in again to load the latest version.');
      const parent = await api(access, `git/commits/${head.object.sha}`);
      const tree = [{ path: contentPath, mode: '100644', type: 'blob', content: JSON.stringify(data, null, 2) + '\n' }];
      for (const path of uploads) {
        const blob = await api(access, 'git/blobs', 'POST', { content: pending[path].split(',')[1], encoding: 'base64' });
        tree.push({ path: 'public' + path, mode: '100644', type: 'blob', sha: blob.sha });
      }
      const updated = await api(access, 'git/trees', 'POST', { base_tree: parent.tree.sha, tree });
      const published = await api(access, 'git/commits', 'POST', {
        message: 'Publish Ikinovac website content', tree: updated.sha, parents: [head.object.sha]
      });
      const publishedFile = await api(access, `contents/${contentPath}?ref=${published.sha}`);
      await api(access, `git/refs/heads/${branch}`, 'PATCH', { sha: published.sha, force: false });
      revision.current = publishedFile.sha;
      setCommit(published.sha);
      setPending({});
      setDirty(false);
      setStatus('Changes saved. GitHub Pages will publish them after the build passes.');
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  }

  function signOut() {
    if (dirty && !window.confirm('Discard the unpublished changes in this tab?')) return;
    token.current = '';
    revision.current = '';
    setData(null);
    setPending({});
    setDirty(false);
    setCommit('');
    setStatus('');
  }

  return <main className="cms">
    <header><div><a href="/">IKINOVAC GLOBAL</a><h1>Website admin</h1></div>{data && <button type="button" disabled={busy} onClick={signOut}>Sign out</button>}</header>
    {!data ? <form method="post" onSubmit={signIn} className="cms-panel">
      <h2>Editor sign-in</h2>
      <p>Use a fine-grained GitHub access token for the IKINOVAC website repository with <strong>Contents: Read and write</strong>. Your token is held in this tab until sign-out or refresh.</p>
      <label>GitHub access token<input name="token" type="password" required autoComplete="off" autoCapitalize="off" spellCheck={false} /></label>
      <button disabled={busy}>{busy ? 'Connecting…' : 'Sign in'}</button>
      <p><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">Create an access token in GitHub</a></p>
    </form> : <>
      <nav aria-label="Editor sections">
        <button type="button" aria-pressed={tab === 'pages'} disabled={busy} onClick={() => setTab('pages')}>Pages &amp; SEO</button>
        <button type="button" aria-pressed={tab === 'products'} disabled={busy} onClick={() => setTab('products')}>Product gallery</button>
      </nav>
      <fieldset className="cms-panel" disabled={busy}>
        {tab === 'pages' ? <>
          <label>Website page<select value={page} onChange={event => setPage(event.target.value)}>{pages.map(([path, name]) => <option key={path} value={path}>{name} – {path}</option>)}</select></label>
          <p>Leave a field blank to use the website default.</p>
          {pages.find(([path]) => path === page)[2] && <Fields fields={copyFields} entry={entry} update={update} />}
          <Fields fields={seoFields} entry={entry} update={update} />
        </> : <>
          <label>Product family<select value={product} onChange={event => setProduct(event.target.value)}>{products.map(item => <option key={item.id} value={item.id}>{item.category} / {item.name}</option>)}</select></label>
          <p>Current product family: {fallback.name}</p>
          <Fields fields={[['name', 'Display name', 120], ['description', 'Description', 550]]} entry={entry} update={update} />
          <h2>Gallery</h2>
          <p>The first image appears on the product card. An empty gallery uses the original product photo.</p>
          {!gallery.length && fallback.cardImage && <img className="cms-preview" src={assetUrl(fallback.cardImage)} alt={fallback.imageAlt} />}
          {gallery.map((image, index) => <div className="cms-image" key={index}>
            {imagePath(image.src) && <img className="cms-preview" src={pending[image.src] || assetUrl(image.src)} alt={image.alt} />}
            <label>Image {index + 1} URL<input value={image.src} maxLength={600} onChange={event => update('gallery', gallery.map((item, i) => i === index ? { ...item, src: event.target.value } : item))} /></label>
            <label>Alt text<input value={image.alt} maxLength={180} onChange={event => update('gallery', gallery.map((item, i) => i === index ? { ...item, alt: event.target.value } : item))} /></label>
            <button type="button" disabled={!index} onClick={() => {
              const ordered = [...gallery];
              [ordered[index - 1], ordered[index]] = [ordered[index], ordered[index - 1]];
              update('gallery', ordered);
            }}>Move up</button>{' '}
            <button type="button" onClick={() => update('gallery', gallery.filter((_, i) => i !== index))}>Remove</button>
          </div>)}
          <button type="button" disabled={gallery.length >= 8} onClick={() => update('gallery', [...gallery, { src: '', alt: '' }])}>Add image URL</button>
          <label>Upload JPEG, PNG or WebP<input type="file" accept="image/jpeg,image/png,image/webp" disabled={gallery.length >= 8} onChange={addImage} /></label>
        </>}
      </fieldset>
      <button type="button" disabled={!dirty || busy} onClick={publish}>{busy ? 'Working…' : 'Publish changes'}</button>
      {dirty && <p>Unsaved changes in this tab</p>}
    </>}
    <p role="status" aria-live="polite">{status}</p>
    {commit && <a href={`https://github.com/${repository}/actions?query=sha%3A${commit}`} target="_blank" rel="noreferrer">Check deployment on GitHub</a>}
  </main>;
}
