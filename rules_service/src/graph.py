"""Builds the node graph (a view of the rules) for one scope. Layout is done by the UI (dagre)."""
from __future__ import annotations

import engine

LANGUAGES = {'und': 'Any language', 'en': 'English', 'sv': 'Swedish', 'de': 'German', 'fr': 'French',
             'es': 'Spanish', 'it': 'Italian', 'nl': 'Dutch', 'da': 'Danish', 'nb': 'Norwegian', 'fi': 'Finnish',
             'pt': 'Portuguese', 'pl': 'Polish', 'ja': 'Japanese', 'zh': 'Chinese'}
MARKETS = {'SE': 'Sweden', 'US': 'United States', 'GB': 'United Kingdom', 'DE': 'Germany', 'FR': 'France',
           'NO': 'Norway', 'DK': 'Denmark', 'FI': 'Finland', 'ES': 'Spain', 'IT': 'Italy', 'NL': 'Netherlands'}


def lang_label(code):
    return f"{LANGUAGES[code]}" + ('' if code == 'und' else f' ({code})') if code in LANGUAGES else code


def market_label(code):
    return 'Any other market' if not code else (f'{MARKETS[code]} ({code})' if code in MARKETS else code)


def build_graph(chain: list[dict], entry: dict, eff: dict, issues: list[dict]) -> dict:
    scope = chain[-1]
    nodes: list[dict] = []
    edges: list[dict] = []
    badges: dict[str, list[str]] = {}

    def node(nid, ntype, label, **data):
        nodes.append({'id': nid, 'type': ntype, 'data': {'label': label, 'badges': [], **data}})

    def edge(src, dst, label=None):
        edges.append({'id': f'{src}->{dst}', 'source': src, 'target': dst, 'label': label})

    def badge(nid, text, severity='error'):
        found = badges.setdefault(nid, [])
        if not any(b['text'] == text for b in found):
            found.append({'text': text, 'severity': severity})

    links_by_ref = {l['id']: l for l in eff['links']}
    if final_rule := eff['rules'].get('finalFallback'):
        links_by_ref['finalFallback'] = {'inherited': final_rule['inherited'], 'origin_name': final_rule['origin_name']}
    default_rule = eff['rules'].get('defaultLinktype')
    default_lt = entry.get('defaultLinktype')

    node('scope', 'scope', scope['name'], kind=scope['kind'], key=scope.get('key'))
    node('request', 'request', 'A scan arrives', narrowing=engine.NARROWING_ORDER,
         sub='Narrowing order (fixed): ' + ' → '.join(engine.NARROWING_ORDER))
    edge('scope', 'request')
    node('outcome:linkset', 'outcome', 'Full list of links', sub='linkset (no redirect)')
    edge('request', 'outcome:linkset', 'asks for the full list')
    node('outcome:redirect', 'outcome', 'Redirect to the link', sub='HTTP 307')

    if not default_lt:
        badge('scope', 'no default link type')

    by_lt = engine.linkset_of(entry)
    for lt in sorted(by_lt, key=lambda x: (x != default_lt, x)):
        docs = by_lt[lt]
        is_default = lt == default_lt
        lt_id = f'lt:{lt}'
        node(lt_id, 'linktype', 'Link type: ' + lt.replace('gs1:', ''), isDefault=is_default,
             inherited=bool(is_default and default_rule and default_rule['inherited']),
             origin=default_rule['origin_name'] if is_default and default_rule and default_rule['inherited'] else None,
             linktype=lt, sub='default (nothing asked)' if is_default else None)
        edge('request', lt_id, 'none asked' if is_default else f"asks for {lt.replace('gs1:', '')}")

        if is_default:
            step, matched = engine.match_cascade(docs, ['zz'], 'ZZ', [engine.DEFAULT_MEDIA])
            node('fallback', 'fallback', 'Nothing matches', sub='final fallback')
            edge(lt_id, 'fallback', 'no language / market fits')
            if len(matched) == 1:
                fb = links_by_ref.get(matched[0]['_ref'])
                node_data = nodes[-1]['data']
                if fb:
                    node_data['inherited'] = bool(fb.get('inherited'))
                    node_data['origin'] = fb.get('origin_name') if fb.get('inherited') else None
                edge('fallback', f"link:{matched[0]['_ref']}", 'serves')
            else:
                badge('fallback', 'no single fallback: unlisted languages get a choice list', 'warning')

        langs = sorted({(d['hreflang'][0]) for d in docs}, key=lambda x: (x == 'und', x))
        for lang in langs:
            lang_id = f'lang:{lt}:{lang}'
            lang_docs = [d for d in docs if d['hreflang'][0] == lang]
            node(lang_id, 'language', lang_label(lang), code=lang, refs=_own_refs(links_by_ref, lang_docs),
                 inherited=all(_inherited(links_by_ref, d) for d in lang_docs),
                 sub='fallback language' if any(len(d['hreflang']) > 1 and d['hreflang'][0] == lang
                                                for d in lang_docs) else None)
            edge(lt_id, lang_id, 'language is ' + lang if lang != 'und' else 'any language')
            markets = sorted({(d.get('context') or [None])[0] for d in lang_docs}, key=lambda x: (x is None, x or ''))
            for market in markets:
                mkt_id = f'mkt:{lt}:{lang}:{market or "any"}'
                mdocs = [d for d in lang_docs if (d.get('context') or [None])[0] == market]
                node(mkt_id, 'market', market_label(market), code=market, refs=_own_refs(links_by_ref, mdocs),
                     inherited=all(_inherited(links_by_ref, d) for d in mdocs))
                edge(lang_id, mkt_id, 'market is ' + market if market else 'otherwise')
                for d in mdocs:
                    src = links_by_ref.get(d['_ref']) or {}
                    node(f"link:{d['_ref']}", 'link', d['title'], href=d['href'], title=d['title'],
                         mediaType=d['type'], ref=d['_ref'], linktype=lt,
                         language=src.get('language'), market=src.get('market'), inherited=bool(src.get('inherited')),
                         origin=src.get('origin_name') if src.get('inherited') else None,
                         # EXTENSION POINT (richer previews): add e.g. `image`, `description` or an
                         # `embedUrl` here and render it in rules_ui/src/nodes.jsx::LinkPreview.
                         preview={'title': d['title'], 'url': d['href']})
                    edge(mkt_id, f"link:{d['_ref']}")
                    edge(f"link:{d['_ref']}", 'outcome:redirect')

    ids = {n['id'] for n in nodes}
    for issue in issues:
        if issue.get('scope_id') != scope['id']:
            continue
        label = {'tie': 'tie: two links match', 'no-fallback': 'no fallback', 'no-default-link': 'no default link',
                 'unlisted': 'unlisted languages get a choice list', 'market-leak': 'served outside its market',
                 'no-default-linktype': 'no default link type', 'ambiguous-qualifiers': 'ambiguous qualifiers'
                 }.get(issue['code'], issue['code'])
        for ref in ([] if issue['code'] == 'unlisted' else issue.get('refs', [])):  # unlisted: link-type level only
            badge(f'link:{ref}', label, issue['severity'])
        if issue.get('linktype') and f"lt:{issue['linktype']}" in ids:
            badge(f"lt:{issue['linktype']}", label, issue['severity'])
        if issue['code'] in ('no-default-link', 'no-default-linktype', 'ambiguous-qualifiers'):
            badge('scope', label, issue['severity'])
    for n in nodes:
        n['data']['badges'] = badges.get(n['id'], [])
    return {'nodes': nodes, 'edges': edges}


def _own_refs(links_by_ref, docs) -> list[str]:
    """Ids of the links a node stands for that belong to this level (inherited ones cannot be edited here)."""
    return [d['_ref'] for d in docs if d['_ref'] in links_by_ref and not links_by_ref[d['_ref']].get('inherited')]


def _inherited(links_by_ref, doc) -> bool:
    return bool((links_by_ref.get(doc['_ref']) or {}).get('inherited'))


def highlight_path(graph: dict, sim: dict, default_lt: str | None) -> list[str]:
    """Node ids the simulated scan travels through (empty if no single winner or a linkset)."""
    path = sim.get('path') or {}
    ids = {n['id'] for n in graph['nodes']}
    if path.get('linkset'):
        return ['scope', 'request', 'outcome:linkset']
    if 'ref' not in path:
        return []
    lt, ref = path['linktype'], path['ref']
    out = ['scope', 'request', f'lt:{lt}']
    if sim.get('rule', 0) >= 8 and 'fallback' in ids and f'fallback->link:{ref}' in {e['id'] for e in graph['edges']}:
        out.append('fallback')
    else:
        out += [f"lang:{lt}:{path['language']}", f"mkt:{lt}:{path['language']}:{path['market'] or 'any'}"]
    out += [f'link:{ref}', 'outcome:redirect']
    return [i for i in out if i in ids]
