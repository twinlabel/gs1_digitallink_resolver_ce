// TODO (coming): authentication and SSO. For now the user is picked in the header and sent as X-User.
let user = localStorage.getItem('rules-user') || 'admin@nordicfoods.example';
export const getUser = () => user;
export const setUser = (u) => { user = u; localStorage.setItem('rules-user', u); };

async function call(method, path, body) {
  if (import.meta.env.VITE_PREVIEW) {
    const { previewCall } = await import('./lib/preview-api.js');
    return previewCall(method, path, body, user);
  }
  const res = await fetch('/rules-api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-User': user },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok && res.status !== 422 && res.status !== 409) throw new Error((data && data.error) || res.statusText);
  return { status: res.status, data };
}

// Multipart upload (the product import). The hosted preview has no backend, so it stays read-only.
async function upload(path, form) {
  if (import.meta.env.VITE_PREVIEW) throw new Error('This hosted preview is read-only. Run the full stack to import.');
  const res = await fetch('/rules-api' + path, { method: 'POST', headers: { 'X-User': user }, body: form });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.error) || res.statusText);
  return data;
}

// Product images need the X-User header, so they are fetched as blobs rather than used as <img src>.
const imageCache = new Map();
export async function productImageUrl(tid, sid) {
  if (import.meta.env.VITE_PREVIEW) return null;
  const key = `${user}|${sid}`;
  if (!imageCache.has(key)) {
    imageCache.set(key, fetch(`/rules-api/tenants/${tid}/scopes/${sid}/image`, { headers: { 'X-User': user } })
      .then((r) => (r.ok ? r.blob() : null)).then((b) => (b ? URL.createObjectURL(b) : null)).catch(() => null));
  }
  return imageCache.get(key);
}
export const forgetProductImages = () => imageCache.clear();

const t = (tid) => `/tenants/${tid}`;
export const api = {
  me: () => call('GET', '/me').then((r) => r.data),
  meta: () => call('GET', '/meta').then((r) => r.data),
  tree: (tid) => call('GET', `${t(tid)}/tree`).then((r) => r.data),
  scope: (tid, sid) => call('GET', `${t(tid)}/scopes/${sid}`).then((r) => r.data),
  createScope: (tid, body) => call('POST', `${t(tid)}/scopes`, body).then((r) => r.data),
  deleteScope: (tid, sid) => call('DELETE', `${t(tid)}/scopes/${sid}`),
  setRules: (tid, sid, rules) => call('PATCH', `${t(tid)}/scopes/${sid}`, { rules }).then((r) => r.data),
  setSettings: (tid, sid, settings) => call('PATCH', `${t(tid)}/scopes/${sid}`, { settings }).then((r) => r.data),
  importProducts: (tid, form) => upload(`${t(tid)}/import`, form),
  putLink: (tid, sid, link, id) =>
    call('PUT', `${t(tid)}/scopes/${sid}/links${id ? `?id=${id}` : ''}`, link).then((r) => r.data),
  editLinks: (tid, sid, ops, dryRun) => call('POST', `${t(tid)}/scopes/${sid}/edit`, { ops, dryRun }).then((r) => r.data),
  deleteLink: (tid, sid, lid) => call('DELETE', `${t(tid)}/scopes/${sid}/links/${lid}`),
  simulate: (tid, sid, req) => call('POST', `${t(tid)}/scopes/${sid}/simulate`, req).then((r) => r.data),
  pageTemplates: () => call('GET', '/page-templates').then((r) => r.data),
  pages: (tid, sid) => call('GET', `${t(tid)}/scopes/${sid}/pages`).then((r) => r.data),
  renderPage: (tid, sid, linktype, body) =>
    call('POST', `${t(tid)}/scopes/${sid}/pages/${linktype.replace('gs1:', '')}/render`, body).then((r) => r.data),
  putPage: (tid, sid, linktype, body) =>
    call('PUT', `${t(tid)}/scopes/${sid}/pages/${linktype.replace('gs1:', '')}`, body).then((r) => r.data),
  deletePage: (tid, sid, linktype, language) =>
    call('DELETE', `${t(tid)}/scopes/${sid}/pages/${linktype.replace('gs1:', '')}${language ? `?language=${language}` : ''}`),
  previewCheck: (url) => call('GET', `/preview-check?url=${encodeURIComponent(url)}`).then((r) => r.data),
  status: (tid, sid) => call('GET', `${t(tid)}/scopes/${sid}/status`).then((r) => r.data),
  publish: (tid, sid, force) => call('POST', `${t(tid)}/scopes/${sid}/publish`, { force }),
};
