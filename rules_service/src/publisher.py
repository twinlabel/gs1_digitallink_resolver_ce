"""Publisher: writes compiled entries through the Data Entry API and detects drift.

Idempotency: Data Entry's POST /api/new *appends* links to an existing document, so re-posting
would duplicate them. The publisher therefore (1) skips when nothing changed and the resolver is
untouched, and (2) otherwise replaces the whole GTIN document (DELETE + POST). Between those two
calls the identifier briefly has no document; acceptable for now.
# TODO (coming): draft/publish approval workflow, audit log and rollback hook in here.
"""
from __future__ import annotations

import json
import os

import requests

import engine


class DataEntryClient:
    def __init__(self, base_url: str | None = None, token: str | None = None, timeout: float = 15):
        self.base = (base_url or os.environ.get('DATA_ENTRY_URL', 'http://data-entry-service:3000/api')).rstrip('/')
        self.headers = {'Authorization': f"Bearer {token or os.environ.get('SESSION_TOKEN', '')}",
                        'Content-Type': 'application/json', 'Accept': 'application/json'}
        self.timeout = timeout

    def read(self, anchor: str):
        r = requests.get(self.base + anchor, headers=self.headers, timeout=self.timeout)
        return r.status_code, (r.json() if r.content else {})

    def delete(self, anchor: str):
        return requests.delete(self.base + anchor, headers=self.headers, timeout=self.timeout).status_code

    def create(self, payload: list[dict]):
        r = requests.post(self.base + '/new', headers=self.headers, data=json.dumps(payload), timeout=self.timeout)
        return r.status_code, r.text


def diff_entries(expected: list[dict], live: list[dict]) -> list[dict]:
    """Both sides are normalised entries. Returns link-level differences."""
    def index(entries):
        out = {}
        for e in entries:
            out[json.dumps(e['qualifiers'])] = {json.dumps(l, sort_keys=True): l for l in e['links']}
        return out
    want, have = index(expected), index(live)
    changes = []
    for qual in sorted(set(want) | set(have)):
        w, h = want.get(qual, {}), have.get(qual, {})
        for sig in sorted(set(w) - set(h)):
            changes.append({'qualifiers': json.loads(qual), 'kind': 'missing-in-resolver', 'link': w[sig]})
        for sig in sorted(set(h) - set(w)):
            changes.append({'qualifiers': json.loads(qual), 'kind': 'edited-outside-layer', 'link': h[sig]})
    return changes


def _live_entries(client: DataEntryClient, anchor: str):
    status, body = client.read(anchor)
    if status == 404:
        return None
    if status != 200:
        raise RuntimeError(f'Data Entry API answered {status} for {anchor}')
    return [engine.normalise_entry(e) for e in body.get('data', [])]


def status(client, store, tenant_id, sku, entries) -> dict:
    """in-sync | pending | drifted | unpublished | missing."""
    pub = store.get_publication(tenant_id, sku['id'])
    anchor = '/01/' + sku['key']
    now_hash = engine.content_hash(entries)
    if not pub:
        return {'state': 'unpublished', 'anchor': anchor, 'changes': []}
    live = _live_entries(client, anchor)
    if live is None:
        return {'state': 'missing', 'anchor': anchor, 'changes': [], 'publishedAt': pub['published_at']}
    changes = diff_entries(pub['snapshot'], live)
    if changes:
        return {'state': 'drifted', 'anchor': anchor, 'changes': changes, 'publishedAt': pub['published_at']}
    state = 'in-sync' if pub['content_hash'] == now_hash else 'pending'
    return {'state': state, 'anchor': anchor, 'changes': [], 'publishedAt': pub['published_at']}


def publish(client, store, tenant_id, sku, entries, force=False) -> dict:
    """Caller must already have passed validation. Returns {'result': published|unchanged|failed}."""
    anchor = '/01/' + sku['key']
    current = status(client, store, tenant_id, sku, entries)
    if current['state'] == 'in-sync':
        return {'result': 'unchanged', 'anchor': anchor}
    if current['state'] == 'drifted' and not force:
        return {'result': 'drift-blocked', 'anchor': anchor, 'changes': current['changes'],
                'message': 'The resolver was edited outside this tool. Review, then publish with force=true '
                           'to overwrite those edits.'}
    client.delete(anchor)  # 404 is fine: first publication
    code, text = client.create([engine.public_entry(e) for e in entries])
    if code not in (200, 201):
        return {'result': 'failed', 'anchor': anchor, 'status': code, 'detail': text[:500]}
    store.save_publication(tenant_id, sku['id'], anchor, engine.content_hash(entries),
                           [engine.normalise_entry(engine.public_entry(e)) for e in entries])
    return {'result': 'published', 'anchor': anchor, 'entries': len(entries)}
