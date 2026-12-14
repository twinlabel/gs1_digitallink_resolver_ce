"""SQLite persistence for the rules layer (its own database, separate from the resolver's).

Every query is scoped by tenant_id: callers must pass the tenant from the authorised request.
"""
from __future__ import annotations

import json
import os
import sqlite3
import threading
import uuid

SCHEMA = """
CREATE TABLE IF NOT EXISTS tenants (id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS memberships (
  user TEXT NOT NULL, tenant_id TEXT NOT NULL, brand_id TEXT, role TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS scopes (
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, kind TEXT NOT NULL, parent_id TEXT,
  key TEXT, name TEXT NOT NULL, rules TEXT NOT NULL DEFAULT '{}', settings TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS images (
  scope_id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, mime TEXT NOT NULL, data BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS links (
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, scope_id TEXT NOT NULL, linktype TEXT NOT NULL,
  href TEXT NOT NULL, title TEXT NOT NULL, type TEXT NOT NULL DEFAULT 'text/html',
  language TEXT, market TEXT);
CREATE TABLE IF NOT EXISTS pages (
  scope_id TEXT NOT NULL, tenant_id TEXT NOT NULL, linktype TEXT NOT NULL, language TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL, link_id TEXT, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (scope_id, linktype, language));
CREATE TABLE IF NOT EXISTS publications (
  scope_id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, anchor TEXT NOT NULL, content_hash TEXT NOT NULL,
  snapshot TEXT NOT NULL, published_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
"""


def new_id() -> str:
    return uuid.uuid4().hex[:10]


class Store:
    def __init__(self, path: str | None = None):
        path = path or os.environ.get('RULES_DB_PATH', '/data/rules.db')
        if path != ':memory:':
            os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.lock = threading.RLock()
        with self.lock:
            self.db.executescript(SCHEMA)
            if 'settings' not in [r[1] for r in self.db.execute('PRAGMA table_info(scopes)')]:
                self.db.execute("ALTER TABLE scopes ADD COLUMN settings TEXT NOT NULL DEFAULT '{}'")  # older databases

    def _all(self, sql, args=()):
        with self.lock:
            return [dict(r) for r in self.db.execute(sql, args).fetchall()]

    def _one(self, sql, args=()):
        rows = self._all(sql, args)
        return rows[0] if rows else None

    def _run(self, sql, args=()):
        with self.lock, self.db:
            self.db.execute(sql, args)

    # tenants / memberships ---------------------------------------------------------------
    def create_tenant(self, name: str, tenant_id: str | None = None) -> dict:
        tid = tenant_id or new_id()
        self._run('INSERT INTO tenants (id, name) VALUES (?, ?)', (tid, name))
        self.create_scope(tid, 'tenant', None, None, name, scope_id=tid)  # root scope = corporate defaults
        return {'id': tid, 'name': name}

    def add_member(self, user: str, tenant_id: str, role: str, brand_id: str | None = None):
        self._run('INSERT INTO memberships (user, tenant_id, brand_id, role) VALUES (?, ?, ?, ?)',
                  (user, tenant_id, brand_id, role))

    def memberships(self, user: str) -> list[dict]:
        return self._all('SELECT m.*, t.name AS tenant_name FROM memberships m JOIN tenants t ON t.id = m.tenant_id '
                         'WHERE m.user = ?', (user,))

    # scopes ----------------------------------------------------------------------------------
    def create_scope(self, tenant_id, kind, parent_id, key, name, rules=None, scope_id=None, settings=None) -> dict:
        sid = scope_id or new_id()
        self._run('INSERT INTO scopes (id, tenant_id, kind, parent_id, key, name, rules, settings) '
                  'VALUES (?,?,?,?,?,?,?,?)',
                  (sid, tenant_id, kind, parent_id, key, name, json.dumps(rules or {}), json.dumps(settings or {})))
        return self.get_scope(tenant_id, sid)

    def get_scope(self, tenant_id, scope_id) -> dict | None:
        row = self._one('SELECT * FROM scopes WHERE id = ? AND tenant_id = ?', (scope_id, tenant_id))
        if not row:
            return None
        row['rules'] = json.loads(row['rules'])
        row['settings'] = json.loads(row['settings'])
        row['links'] = self._all('SELECT * FROM links WHERE scope_id = ? AND tenant_id = ? ORDER BY linktype, id',
                                 (scope_id, tenant_id))
        return row

    def scope_any(self, scope_id) -> dict | None:
        """Lookup without a tenant, only for public pages and images: they are addressed by the random scope id."""
        return self._one('SELECT id, tenant_id FROM scopes WHERE id = ?', (scope_id,))

    def scopes(self, tenant_id) -> list[dict]:
        rows = self._all('SELECT * FROM scopes WHERE tenant_id = ? ORDER BY kind, name', (tenant_id,))
        links = self._all('SELECT * FROM links WHERE tenant_id = ? ORDER BY linktype, id', (tenant_id,))
        for r in rows:
            r['rules'] = json.loads(r['rules'])
            r['settings'] = json.loads(r['settings'])
            r['links'] = [l for l in links if l['scope_id'] == r['id']]
        return rows

    def update_scope(self, tenant_id, scope_id, name=None, rules=None, settings=None):
        if settings is not None:
            self._run('UPDATE scopes SET settings = ? WHERE id = ? AND tenant_id = ?',
                      (json.dumps(settings), scope_id, tenant_id))
        if name is not None:
            self._run('UPDATE scopes SET name = ? WHERE id = ? AND tenant_id = ?', (name, scope_id, tenant_id))
        if rules is not None:
            self._run('UPDATE scopes SET rules = ? WHERE id = ? AND tenant_id = ?',
                      (json.dumps(rules), scope_id, tenant_id))

    def delete_scope(self, tenant_id, scope_id):
        for child in self._all('SELECT id FROM scopes WHERE parent_id = ? AND tenant_id = ?', (scope_id, tenant_id)):
            self.delete_scope(tenant_id, child['id'])
        self._run('DELETE FROM links WHERE scope_id = ? AND tenant_id = ?', (scope_id, tenant_id))
        self._run('DELETE FROM publications WHERE scope_id = ? AND tenant_id = ?', (scope_id, tenant_id))
        self._run('DELETE FROM images WHERE scope_id = ? AND tenant_id = ?', (scope_id, tenant_id))
        self._run('DELETE FROM pages WHERE scope_id = ? AND tenant_id = ?', (scope_id, tenant_id))
        self._run('DELETE FROM scopes WHERE id = ? AND tenant_id = ?', (scope_id, tenant_id))

    # links ---------------------------------------------------------------------------------
    def upsert_link(self, tenant_id, scope_id, link: dict, link_id: str | None = None) -> dict:
        """A scope has at most one link per (linktype, language, market): the same key overrides."""
        language, market = link.get('language') or None, link.get('market') or None
        existing = link_id or (self._one(
            'SELECT id FROM links WHERE scope_id = ? AND tenant_id = ? AND linktype = ? AND '
            'COALESCE(language, "") = ? AND COALESCE(market, "") = ?',
            (scope_id, tenant_id, link['linktype'], language or '', market or '')) or {}).get('id')
        values = (link['linktype'], link['href'], link['title'], link.get('type') or 'text/html', language, market)
        if existing:
            self._run('UPDATE links SET linktype=?, href=?, title=?, type=?, language=?, market=? '
                      'WHERE id = ? AND scope_id = ? AND tenant_id = ?', values + (existing, scope_id, tenant_id))
            return {'id': existing}
        lid = new_id()
        self._run('INSERT INTO links (id, tenant_id, scope_id, linktype, href, title, type, language, market) '
                  'VALUES (?,?,?,?,?,?,?,?,?)', (lid, tenant_id, scope_id) + values)
        return {'id': lid}

    def delete_link(self, tenant_id, scope_id, link_id):
        self._run('DELETE FROM links WHERE id = ? AND scope_id = ? AND tenant_id = ?', (link_id, scope_id, tenant_id))

    # product images --------------------------------------------------------------------------
    def set_image(self, tenant_id, scope_id, mime: str, data: bytes):
        self._run('INSERT OR REPLACE INTO images (scope_id, tenant_id, mime, data) VALUES (?,?,?,?)',
                  (scope_id, tenant_id, mime, data))

    def get_image(self, tenant_id, scope_id) -> dict | None:
        return self._one('SELECT mime, data FROM images WHERE scope_id = ? AND tenant_id = ?', (scope_id, tenant_id))

    # pages made from templates ----------------------------------------------------------------
    def save_page(self, tenant_id, scope_id, linktype, language, content: dict, link_id: str | None):
        self._run('INSERT OR REPLACE INTO pages (scope_id, tenant_id, linktype, language, content, link_id) '
                  'VALUES (?,?,?,?,?,?)', (scope_id, tenant_id, linktype, language or '', json.dumps(content), link_id))

    def _page(self, row):
        if row:
            row['content'] = json.loads(row['content'])
        return row

    def get_page(self, scope_id, linktype, language, tenant_id=None) -> dict | None:
        sql, args = 'SELECT * FROM pages WHERE scope_id = ? AND linktype = ? AND language = ?', [scope_id, linktype, language or '']
        if tenant_id:
            sql, args = sql + ' AND tenant_id = ?', args + [tenant_id]
        return self._page(self._one(sql, args))

    def pages(self, tenant_id, scope_id) -> list[dict]:
        return [self._page(r) for r in self._all(
            'SELECT * FROM pages WHERE scope_id = ? AND tenant_id = ? ORDER BY linktype, language', (scope_id, tenant_id))]

    def delete_page(self, tenant_id, scope_id, linktype, language):
        self._run('DELETE FROM pages WHERE scope_id = ? AND tenant_id = ? AND linktype = ? AND language = ?',
                  (scope_id, tenant_id, linktype, language or ''))

    # publications ----------------------------------------------------------------------------
    def save_publication(self, tenant_id, scope_id, anchor, content_hash, snapshot):
        self._run('INSERT OR REPLACE INTO publications (scope_id, tenant_id, anchor, content_hash, snapshot) '
                  'VALUES (?,?,?,?,?)', (scope_id, tenant_id, anchor, content_hash, json.dumps(snapshot)))

    def get_publication(self, tenant_id, scope_id) -> dict | None:
        row = self._one('SELECT * FROM publications WHERE scope_id = ? AND tenant_id = ?', (scope_id, tenant_id))
        if row:
            row['snapshot'] = json.loads(row['snapshot'])
        return row

    def gtin_taken(self, gtin: str) -> bool:
        """GTINs are unique across ALL tenants: the resolver has a single shared namespace."""
        return self._one("SELECT 1 AS x FROM scopes WHERE kind = 'sku' AND key = ?", (gtin,)) is not None

    def domain_owner(self, domain: str) -> dict | None:
        """The brand (any tenant) that uses this resolver domain; domains are unique across tenants."""
        for r in self._all("SELECT id, tenant_id, settings FROM scopes WHERE kind = 'brand'"):
            if (json.loads(r['settings']).get('domain') or '').lower() == domain.lower():
                return {'id': r['id'], 'tenant_id': r['tenant_id']}
        return None

    def brand_of_gtin(self, gtin: str) -> str | None:
        """Brand id owning this GTIN (walks up from the product), or None if the GTIN is unknown."""
        row = self._one("SELECT id, parent_id, tenant_id FROM scopes WHERE kind = 'sku' AND key = ?", (gtin,))
        while row:
            parent = self._one('SELECT id, kind, parent_id, tenant_id FROM scopes WHERE id = ?', (row['parent_id'],))
            if not parent:
                return None
            if parent['kind'] == 'brand':
                return parent['id']
            row = parent
        return None
