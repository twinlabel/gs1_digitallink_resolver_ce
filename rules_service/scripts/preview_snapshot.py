"""Export the seeded demo data and the pure-Python engine for the static Pages preview.

Usage: python rules_service/scripts/preview_snapshot.py rules_ui/public/preview
The browser runs engine/graph/service in Pyodide against this snapshot (read-only, no backend).
"""
import json
import os
import shutil
import sys
import tempfile

SRC = os.path.join(os.path.dirname(__file__), '..', 'src')
sys.path.insert(0, SRC)

from graph import LANGUAGES, MARKETS  # noqa: E402
import engine  # noqa: E402
import link_types  # noqa: E402
from seed import seed  # noqa: E402
from store import Store  # noqa: E402

out = sys.argv[1]
os.makedirs(os.path.join(out, 'py'), exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
    store = Store(os.path.join(tmp, 'rules.db'))
    seed(store)
    users = ['admin@nordicfoods.example', 'anna@nordicfoods.example', 'vera@nordicfoods.example',
             'admin@othercorp.example', 'admin@retail.example']
    snapshot = {
        'meta': {'narrowingOrder': engine.NARROWING_ORDER, 'languages': LANGUAGES, 'markets': MARKETS,
                 'aiOrder': engine.AI_ORDER, 'linkTypes': link_types.catalogue()},
        'memberships': {u: store.memberships(u) for u in users},
        'scopes': {t: store.scopes(t) for t in ('nordic', 'other', 'retail')},
    }
with open(os.path.join(out, 'snapshot.json'), 'w') as f:
    json.dump(snapshot, f)
for name in ('engine', 'graph', 'service'):
    shutil.copy(os.path.join(SRC, name + '.py'), os.path.join(out, 'py', name + '.py'))
