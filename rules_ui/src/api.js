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

const t = (tid) => `/tenants/${tid}`;
export const api = {
  me: () => call('GET', '/me').then((r) => r.data),
  meta: () => call('GET', '/meta').then((r) => r.data),
  tree: (tid) => call('GET', `${t(tid)}/tree`).then((r) => r.data),
  scope: (tid, sid) => call('GET', `${t(tid)}/scopes/${sid}`).then((r) => r.data),
  createScope: (tid, body) => call('POST', `${t(tid)}/scopes`, body).then((r) => r.data),
  deleteScope: (tid, sid) => call('DELETE', `${t(tid)}/scopes/${sid}`),
  setRules: (tid, sid, rules) => call('PATCH', `${t(tid)}/scopes/${sid}`, { rules }).then((r) => r.data),
  putLink: (tid, sid, link, id) =>
    call('PUT', `${t(tid)}/scopes/${sid}/links${id ? `?id=${id}` : ''}`, link).then((r) => r.data),
  deleteLink: (tid, sid, lid) => call('DELETE', `${t(tid)}/scopes/${sid}/links/${lid}`),
  simulate: (tid, sid, req) => call('POST', `${t(tid)}/scopes/${sid}/simulate`, req).then((r) => r.data),
  status: (tid, sid) => call('GET', `${t(tid)}/scopes/${sid}/status`).then((r) => r.data),
  publish: (tid, sid, force) => call('POST', `${t(tid)}/scopes/${sid}/publish`, { force }),
};
