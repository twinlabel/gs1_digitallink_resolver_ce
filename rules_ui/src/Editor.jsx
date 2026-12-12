import React, { useEffect, useState } from 'react';
import { api } from './api.js';

const EMPTY = { linktype: 'gs1:pip', href: '', title: '', language: '', market: '' };

// Edit surface: rules and links of the selected scope. Inherited values are muted and labelled;
// "Override" copies one down to this level so it can be changed here only.
export default function Editor({ tid, view, selectedLink, canEdit, reload, meta }) {
  const [link, setLink] = useState(EMPTY);
  const [linkId, setLinkId] = useState(null);
  const [error, setError] = useState('');
  const { effective, scope, ownRules } = view;
  const rule = (k) => effective.rules[k];

  useEffect(() => {
    if (!selectedLink) return;
    const l = effective.links.find((x) => x.id === selectedLink);
    if (l) startEdit(l);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLink]);

  const startEdit = (l) => {
    setLink({ linktype: l.linktype, href: l.href, title: l.title, language: l.language || '', market: l.market || '' });
    setLinkId(l.inherited ? null : l.id); // editing an inherited link creates this level's override
  };
  const guard = async (fn) => {
    setError('');
    try { await fn(); await reload(); } catch (e) { setError(e.message); }
  };
  const saveRules = (patch) => guard(() => api.setRules(tid, scope.id, { ...ownRules, ...patch }));

  const origin = (item) => (item.inherited ? `inherited from ${item.origin_name}` : 'set here');

  return (
    <div>
      {error && <div className="issue">{error}</div>}
      <h3>Rules</h3>
      <div className={`card ${rule('defaultLinktype')?.inherited ? 'inherited' : ''}`}>
        Default link type
        <input defaultValue={rule('defaultLinktype')?.value || ''} key={'d' + scope.id + (rule('defaultLinktype')?.value || '')}
          disabled={!canEdit} placeholder="gs1:pip"
          onBlur={(e) => e.target.value !== (rule('defaultLinktype')?.value || '') && saveRules({ defaultLinktype: e.target.value })} />
        <div className="from">{rule('defaultLinktype') ? origin(rule('defaultLinktype')) : 'not set'}</div>
      </div>
      <div className={`card ${rule('fallbackLanguage')?.inherited ? 'inherited' : ''}`}>
        Fallback language
        <input defaultValue={rule('fallbackLanguage')?.value || ''} key={'f' + scope.id + (rule('fallbackLanguage')?.value || '')}
          disabled={!canEdit} placeholder="en"
          onBlur={(e) => e.target.value !== (rule('fallbackLanguage')?.value || '') && saveRules({ fallbackLanguage: e.target.value })} />
        <div className="from">{rule('fallbackLanguage') ? origin(rule('fallbackLanguage')) : 'not set'}</div>
      </div>
      <div className={`card ${rule('finalFallback')?.inherited ? 'inherited' : ''}`}>
        Final fallback (URL)
        <input defaultValue={rule('finalFallback')?.value.href || ''} key={'u' + scope.id + (rule('finalFallback')?.value.href || '')}
          disabled={!canEdit} placeholder="https://…"
          onBlur={(e) => e.target.value !== (rule('finalFallback')?.value.href || '') &&
            saveRules({ finalFallback: { href: e.target.value, title: rule('finalFallback')?.value.title || 'Fallback' } })} />
        <div className="from">{rule('finalFallback') ? origin(rule('finalFallback')) : 'not set'}</div>
      </div>
      <p className="note">Narrowing order is fixed: Media type → Language → Market.</p>

      <h3>Links</h3>
      {effective.links.map((l) => (
        <div key={l.id} className={`card ${l.inherited ? 'inherited' : ''}`}>
          <b>{l.title}</b> <span className="pill">{l.linktype.replace('gs1:', '')}</span>
          <div>{l.language || 'any language'} · {l.market || 'any market'}</div>
          <div className="from">{origin(l)}</div>
          {canEdit && (
            <>
              <button className="link" onClick={() => startEdit(l)}>{l.inherited ? 'Override here' : 'Edit'}</button>
              {!l.inherited && <button className="link" onClick={() => guard(() => api.deleteLink(tid, scope.id, l.id))}>Delete</button>}
            </>
          )}
        </div>
      ))}

      {canEdit && (
        <>
          <h3>{linkId ? 'Edit link' : 'Add / override link'}</h3>
          <label>Link type</label>
          <input value={link.linktype} onChange={(e) => setLink({ ...link, linktype: e.target.value })} />
          <label>Title</label>
          <input value={link.title} onChange={(e) => setLink({ ...link, title: e.target.value })} />
          <label>URL</label>
          <input value={link.href} onChange={(e) => setLink({ ...link, href: e.target.value })} />
          <label>Language (BCP 47, empty = any)</label>
          <input value={link.language} list="langs2" onChange={(e) => setLink({ ...link, language: e.target.value })} />
          <datalist id="langs2">{Object.keys(meta?.languages || {}).filter((l) => l !== 'und').map((l) => <option key={l} value={l} />)}</datalist>
          <label>Market (ISO 3166-1 alpha-2, empty = any)</label>
          <input value={link.market} maxLength={2} onChange={(e) => setLink({ ...link, market: e.target.value.toUpperCase() })} />
          <button className="primary" onClick={() => guard(async () => {
            await api.putLink(tid, scope.id, link, linkId);
            setLink(EMPTY); setLinkId(null);
          })}>Save link</button>
          {linkId && <button className="link" onClick={() => { setLink(EMPTY); setLinkId(null); }}>Cancel</button>}
        </>
      )}
    </div>
  );
}
