'use client';

import { useRef, useState } from 'react';
import { assetUrl } from '@/lib/assets';

const repository = 'satitech-official/ikinovac-global-engineering-platform';
const endpoint = process.env.NEXT_PUBLIC_IKINOVAC_CMS_URL || 'https://ikinovac-admin-api.vercel.app/api/cms';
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

async function api(action, payload, session) {
  if (!endpoint || !/^https:\/\/[a-z0-9-]+\.vercel\.app\/api\/cms$/.test(endpoint)) throw new Error('Admin service has not been configured.');
  const response = await fetch(endpoint, {
    method:'POST', redirect:'error', credentials:'omit',
    headers:{'Content-Type':'application/json', ...(session && {Authorization:'Bearer '+session})},
    body:JSON.stringify({...payload, action})
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not reach the admin service.');
  return result;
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
    const fields = new FormData(form);
    form.reset();
    setBusy(true);
    setStatus('');
    try {
      const result = await api('login',{email:fields.get('email'),password:fields.get('password')});
      setData(result.data);
      revision.current = result.revision;
      token.current = result.session;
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
      const next = structuredClone(data);
      const files = [];
      for (const path of uploads) {
        const file = await api('upload',{image:pending[path]},token.current);
        files.push(file);
        for (const item of Object.values(next.products)) {
          for (const image of item.gallery || []) if (image.src === path) image.src = file.src;
        }
      }
      const published = await api('publish',{revision:revision.current,data:next,uploads:files},token.current);
      revision.current = published.revision;
      setData(next);
      setCommit(published.commit || '');
      setPending({});
      setDirty(false);
      setStatus(published.unchanged ? 'No changes to publish.' : 'Changes saved. GitHub Pages will publish them after the build passes.');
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
      <label>Email address<input name="email" type="email" required autoComplete="username" autoCapitalize="off" /></label>
      <label>Password<input name="password" type="password" required autoComplete="current-password" maxLength={256} /></label>
      <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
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
