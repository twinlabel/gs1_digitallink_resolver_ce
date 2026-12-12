"""Pure rules logic: inheritance, compiler, conflict check and scan simulator.

No I/O in this module. The resolver-matching part (`match_cascade`) is a faithful port of
`web_server/src/web_logic.py::_get_appropriate_linktype_docs_list` so that the simulator and the
single-answer check predict what the real resolver container will do. If upstream changes its
matching, the conformance test (tests/test_conformance.py) fails and this port must be updated.
"""
from __future__ import annotations

import hashlib
import json

AI_ORDER = ['22', '10', '21']  # path order mandated by the GS1 Digital Link standard
DEFAULT_MEDIA = 'text/html'
RULE_KEYS = ('defaultLinktype', 'fallbackLanguage', 'finalFallback')
NARROWING_ORDER = ['Media type', 'Language', 'Market']  # fixed, read-only


# --------------------------------------------------------------------------------------------
# Resolver cascade (port of web_logic.py)
# --------------------------------------------------------------------------------------------

def _first_by_language(docs, langs, pred):
    for lang in langs:
        for d in docs:
            if 'hreflang' in d and lang in d['hreflang'] and pred(d):
                return [d]
    return None


def _all_matching(docs, pred):
    found = [d for d in docs if pred(d)]
    return found or None


def match_cascade(docs: list[dict], langs: list[str], context: str | None, media: list[str]):
    """Returns (step, matched_docs). Step 10 is the resolver's "nothing matched: return all"."""
    ctx = lambda d: 'context' in d and context in d['context']
    typ = lambda d: 'type' in d and d['type'] in media
    typ_or_und = lambda d: 'type' in d and (d['type'] in media or 'und' in d['type'])
    steps = [
        lambda: _first_by_language(docs, langs, lambda d: ctx(d) and typ(d)),
        lambda: _first_by_language(docs, langs, ctx),
        lambda: _first_by_language(docs, langs, typ),
        lambda: _all_matching(docs, lambda d: ctx(d) and typ_or_und(d)),
        lambda: _first_by_language(docs, langs, lambda d: True),
        lambda: _all_matching(docs, ctx),
        lambda: _all_matching(docs, typ_or_und),
        lambda: _all_matching(docs, lambda d: 'hreflang' in d and 'und' in d['hreflang']),
        lambda: _all_matching(docs, lambda d: 'type' in d and 'und' in d['type']),
    ]
    for number, step in enumerate(steps, start=1):
        if match := step():
            return number, match
    return 10, list(docs)


def _lt_key(linktype: str) -> str:
    return linktype if ':' in linktype else 'gs1:' + linktype


def linkset_of(entry: dict) -> dict[str, list[dict]]:
    out: dict[str, list[dict]] = {}
    for link in entry['links']:
        out.setdefault(link['linktype'], []).append(link)
    return out


def _path_matches(path_pairs: list[tuple[str, str]], doc_qualifiers: list[dict]) -> bool:
    """Mirror of `_do_qualifiers_match`: ANY path qualifier present in the entry is a match."""
    if not path_pairs:
        return len(doc_qualifiers) == 0
    for ai, value in path_pairs:
        for q in doc_qualifiers:
            if ai in q and (q[ai] == value or (q[ai].startswith('{') and q[ai].endswith('}'))):
                return True
    return False


def resolve_document(entries: list[dict], request: dict) -> dict:
    """Emulates GET /<ai>/<value>[/<qualifiers>] on the resolver for one compiled document.

    request: linktype (str|None), languages (list), market (str|None), media (list),
             qualifiers (list of (ai, value))
    """
    langs = request.get('languages') or ['und']
    media = request.get('media') or [DEFAULT_MEDIA]
    context = request.get('market')
    linktype = request.get('linktype')
    path = [tuple(p) for p in request.get('qualifiers') or []]

    if linktype in ('all', 'linkset'):
        return {'status': 200, 'kind': 'linkset', 'step': None, 'matched': []}

    matches = [e for e in entries if _path_matches(path, e.get('qualifiers') or [])]
    if not matches:
        # Upstream bug: read_document returns a bare dict where the caller unpacks a tuple, so an
        # identifier whose qualifier path matches no entry ends as HTTP 500 instead of 404.
        return {'status': 500, 'kind': 'no-entry', 'step': None, 'matched': []}
    if len(matches) > 1:
        return {'status': 200, 'kind': 'ambiguous-entries', 'step': None, 'matched': [],
                'entries': [e.get('qualifiers') or [] for e in matches]}

    entry = matches[0]
    wanted = _lt_key(linktype) if linktype else entry['defaultLinktype']
    docs = linkset_of(entry).get(wanted)
    if not docs:
        # Upstream quirk: with a qualifier path the 404 is wrapped in a list and answered as 200
        return {'status': 200 if path else 404, 'kind': 'no-linktype', 'step': None, 'matched': [],
                'linktype': wanted}
    step, matched = match_cascade(docs, langs, context, media)
    return {'status': 307 if len(matched) == 1 else 300, 'kind': 'redirect' if len(matched) == 1 else 'multiple',
            'step': step, 'matched': matched, 'linktype': wanted, 'entry': entry}


# --------------------------------------------------------------------------------------------
# Inheritance
# --------------------------------------------------------------------------------------------

def link_key(link: dict) -> tuple:
    return link['linktype'], link.get('language') or None, (link.get('market') or None)


def effective(chain: list[dict]) -> dict:
    """chain: scopes ordered root -> target, each {id,name,kind,rules,links}.

    Returns {'rules': {key: {'value', 'origin_id', 'origin_name', 'inherited'}}, 'links': [...]}.
    Nearest scope wins; every value remembers where it comes from.
    """
    target = chain[-1]
    rules: dict[str, dict] = {}
    links: dict[tuple, dict] = {}
    for scope in chain:
        for key in RULE_KEYS:
            value = (scope.get('rules') or {}).get(key)
            if value:
                rules[key] = {'value': value, 'origin_id': scope['id'], 'origin_name': scope['name'],
                              'origin_kind': scope['kind']}
        for link in scope.get('links', []):
            links[link_key(link)] = {**link, 'origin_id': scope['id'], 'origin_name': scope['name'],
                                     'origin_kind': scope['kind']}
    for item in list(rules.values()) + list(links.values()):
        item['inherited'] = item['origin_id'] != target['id']
    return {'rules': rules, 'links': list(links.values())}


# --------------------------------------------------------------------------------------------
# Compiler: rules -> resolver link records (Data Entry v3 format)
# --------------------------------------------------------------------------------------------

def compile_links(eff: dict) -> list[dict]:
    """Turns effective links + rules into v3 link dicts. Each carries `_ref` (stripped on publish)."""
    rules = eff['rules']
    links = list(eff['links'])
    default_lt = rules.get('defaultLinktype', {}).get('value')
    fallback_lang = rules.get('fallbackLanguage', {}).get('value')
    final = rules.get('finalFallback')

    if default_lt and final and final['value'].get('href'):
        any_default = any(l['linktype'] == default_lt and not l.get('language') and not l.get('market') for l in links)
        if not any_default:
            links.append({'id': 'finalFallback', 'linktype': default_lt, 'href': final['value']['href'],
                          'title': final['value'].get('title') or 'Fallback', 'type': DEFAULT_MEDIA,
                          'language': None, 'market': None, 'origin_id': final['origin_id'],
                          'origin_name': final['origin_name'], 'origin_kind': final['origin_kind'],
                          'inherited': final['inherited']})

    out = []
    for lt in sorted({l['linktype'] for l in links}):
        group = [l for l in links if l['linktype'] == lt]
        has_any = any(not l.get('language') and not l.get('market') for l in group)
        compiled = []
        for l in group:
            hreflang = [l.get('language') or 'und']
            if not has_any and fallback_lang and l.get('language') == fallback_lang and not l.get('market'):
                hreflang.append('und')
            v3 = {'linktype': lt, 'href': l['href'], 'title': l['title'], 'type': l.get('type') or DEFAULT_MEDIA,
                  'hreflang': hreflang, '_ref': l['id']}
            if l.get('market'):
                v3['context'] = [l['market']]
            compiled.append(v3)
        # Order matters because the resolver picks the FIRST language match (rule 5): market-less links
        # go first so visitors outside a market never get a market-specific link while a general one
        # exists. A pure catch-all (hreflang ['und'], no market) goes last: Data Entry derives
        # gs1:defaultLink from the LAST link of the default type, so the default is then the catch-all.
        compiled.sort(key=lambda c: (c['hreflang'] == ['und'] and 'context' not in c, 'context' in c, c['_ref']))
        out.extend(compiled)
    return out


def _qualifier_pairs(chain: list[dict]) -> list[dict]:
    pairs = []
    for scope in chain:
        if scope['kind'] == 'qualifier':
            ai, value = scope['key'].split('=', 1)
            pairs.append({ai: value})
    return pairs


def build_entry(chain: list[dict]) -> dict:
    eff = effective(chain)
    sku = next((s for s in chain if s['kind'] == 'sku'), None)
    entry = {
        # brand / tenant levels have no GTIN: they are previewed with a placeholder anchor, never published
        'anchor': '/01/' + (sku['key'] if sku else '{gtin}'),
        'itemDescription': (sku or chain[-1])['name'],
        'defaultLinktype': eff['rules'].get('defaultLinktype', {}).get('value'),
        'links': compile_links(eff),
        '_scope_id': chain[-1]['id'],
    }
    qualifiers = _qualifier_pairs(chain)
    if qualifiers:
        entry['qualifiers'] = qualifiers
    return entry


def public_entry(entry: dict) -> dict:
    """The payload for POST /api/new: no private (underscore) keys."""
    return {
        **{k: v for k, v in entry.items() if not k.startswith('_') and k != 'links'},
        'links': [{k: v for k, v in l.items() if not k.startswith('_')} for l in entry['links']],
    }


def content_hash(entries: list[dict]) -> str:
    payload = json.dumps(sorted((normalise_entry(public_entry(e)) for e in entries),
                                key=lambda e: json.dumps(e, sort_keys=True)), sort_keys=True)
    return hashlib.sha256(payload.encode()).hexdigest()


def normalise_entry(entry: dict) -> dict:
    """Order-independent, comparable form; also used on what the resolver returns (drift check)."""
    links = sorted(
        [{'linktype': l['linktype'], 'href': l['href'], 'title': l.get('title'), 'type': l.get('type'),
          'hreflang': sorted(l.get('hreflang') or []), 'context': sorted(l.get('context') or [])}
         for l in entry.get('links', [])],
        key=lambda l: json.dumps(l, sort_keys=True))
    return {'anchor': entry['anchor'], 'defaultLinktype': entry.get('defaultLinktype'),
            'qualifiers': sorted(json.dumps(q, sort_keys=True) for q in entry.get('qualifiers') or []),
            'links': links}


# --------------------------------------------------------------------------------------------
# Single-answer check (publish blocker)
# --------------------------------------------------------------------------------------------

def _request_space(entry: dict) -> tuple[list[str], list[str | None], list[str]]:
    langs = {h for l in entry['links'] for h in l['hreflang'] if h != 'und'}
    markets = {c for l in entry['links'] for c in l.get('context', [])}
    media = {l['type'] for l in entry['links']} | {DEFAULT_MEDIA}
    # 'und' = no Accept-Language header; 'zz' / 'ZZ' = a language / market nobody configured
    return sorted(langs) + ['und', 'zz'], sorted(markets) + [None, 'ZZ'], sorted(media)


def blocking(issues: list[dict], strict: bool = False) -> list[dict]:
    """Errors block publishing. Warnings (limits of Resolver CE v3 outside the brand's control) only
    block when strict=True (env STRICT_SINGLE_ANSWER=1)."""
    return [i for i in issues if i['severity'] == 'error' or strict]


def validate_entries(entries: list[dict]) -> list[dict]:
    """Single-answer check. Every issue has severity 'error' (publish blocked) or 'warning'.

    It replays the resolver's matching for every combination of configured languages (plus 'no
    header'), configured markets (plus 'none') and media types. A combination that would give more
    than one link is an error. Combinations with a language or market nobody configured are only
    warnings: Resolver CE v3 matches media type (rule 7) before the 'und' fallback (rule 8), so an
    unlisted language gets a choice list whenever a link type has 2+ links - the layer cannot prevent it.
    """
    issues: list[dict] = []
    for entry in entries:
        scope_id = entry['_scope_id']
        default_lt = entry.get('defaultLinktype')
        by_lt = linkset_of(entry)
        if not default_lt:
            issues.append(_issue('no-default-linktype', scope_id, 'No default link type is set for this identifier '
                                 '(set one on this level or a level above).'))
            continue
        if not by_lt.get(default_lt):
            issues.append(_issue('no-default-link', scope_id, f'No link of the default type {default_lt}, so the '
                                 'resolver would have no gs1:defaultLink.', linktype=default_lt))
            continue
        langs, markets, medias = _request_space(entry)
        seen: dict[tuple, dict] = {}
        for lt, docs in by_lt.items():
            for lang in langs:
                for market in markets:
                    for media in medias:
                        step, matched = match_cascade(docs, [lang], market, [media])
                        unlisted = lang == 'zz' or market == 'ZZ'
                        example = {'language': lang, 'market': market}
                        if len(matched) > 1:
                            refs = tuple(sorted(d['_ref'] for d in matched))
                            issue = seen.setdefault((lt, refs), _issue(
                                'unlisted', scope_id, '', linktype=lt, refs=list(refs), examples=[],
                                severity='warning'))
                            if not unlisted and issue['severity'] == 'warning':
                                issue['severity'], issue['examples'] = 'error', []
                                issue['code'] = 'no-fallback' if lang == 'und' else 'tie'
                            if not unlisted or issue['severity'] == 'warning':
                                issue['examples'].append(example)
                        elif (len(matched) == 1 and matched[0].get('context') and market not in matched[0]['context']
                              and lang != 'zz'):
                            ref = matched[0]['_ref']
                            issue = seen.setdefault((lt, (ref,)), _issue(
                                'market-leak', scope_id, '', linktype=lt, refs=[ref], examples=[],
                                severity='warning'))
                            issue['examples'].append(example)
        for issue in seen.values():
            titles = {d['_ref']: d['title'] for d in by_lt[issue['linktype']]}
            names = ' and '.join(f'"{titles[r]}"' for r in issue['refs'])
            ex = issue['examples'][0]
            who = (f"language '{ex['language']}'" if ex['language'] != 'und' else 'no language preference') + \
                  (f", market {ex['market']}" if ex['market'] else ', no market')
            lt = issue['linktype']
            issue['message'] = {
                'market-leak': f"{names} is limited to one market but would still be served to a visitor with "
                               f"{who}: Resolver CE v3 treats market as a preference, not a restriction.",
                'no-fallback': f"No fallback for {lt}: a visitor with {who} matches nothing specific, so the "
                               f"resolver would offer a choice between {names}. Add a link for any language and "
                               "market, set a fallback language, or a final fallback.",
                'tie': f"Tie for {lt}: a visitor with {who} matches both {names}. "
                       "Make their language or market different.",
                'unlisted': f"A visitor whose language or market is not configured (e.g. {who}) would get a choice "
                            f"between {names}: Resolver CE v3 cannot avoid this for {lt}.",
            }[issue['code']]
            issues.append(issue)
    issues.extend(_validate_qualifier_paths(entries))
    return issues


def _validate_qualifier_paths(entries: list[dict]) -> list[dict]:
    """CE v3 matches an entry if ANY path qualifier appears in it, so a request for a full
    qualifier path can match several entries. That would not be a single answer."""
    issues = []
    for entry in entries:
        quals = entry.get('qualifiers') or []
        path = [(next(iter(q)), next(iter(q.values()))) for q in quals]
        if not path:
            continue
        concrete = [(a, v) for a, v in path if not v.startswith('{')]
        hits = [e for e in entries if _path_matches(concrete, e.get('qualifiers') or [])]
        if len(hits) > 1:
            issues.append(_issue(
                'ambiguous-qualifiers', entry['_scope_id'],
                'A scan of ' + '/'.join(f'{a}/{v}' for a, v in path) + ' matches several levels at once '
                f'({len(hits)} entries) because Resolver CE v3 matches any qualifier it finds. Remove the '
                'overlapping qualifier-level entries.', refs=[]))
    return issues


def _issue(code, scope_id, message, **extra) -> dict:
    return {'code': code, 'severity': 'error', 'scope_id': scope_id, 'message': message, **extra}


# --------------------------------------------------------------------------------------------
# Simulator
# --------------------------------------------------------------------------------------------

STEPS = ['Read the request', 'Full list asked for?', 'Build the candidates', 'Pick one and redirect']


def simulate(entries: list[dict], request: dict) -> dict:
    """Runs a scan against compiled entries and explains it in the four-step wording."""
    linktype = request.get('linktype') or None
    langs = request.get('languages') or ['und']
    market = request.get('market') or None
    result = resolve_document(entries, request)
    steps = [
        {'title': STEPS[0], 'text': f"Link type: {linktype or 'none (use the default)'}; language: "
                                    f"{', '.join(langs)}; market: {market or 'none'}."},
    ]
    if result['kind'] == 'linkset':
        steps += [{'title': STEPS[1], 'text': 'Yes: the whole list of links is returned, no redirect.'}]
        return {**_public(result), 'steps': steps, 'path': {'linkset': True}}
    steps.append({'title': STEPS[1], 'text': 'No: one destination is wanted.'})
    if result['kind'] in ('no-entry', 'no-linktype', 'ambiguous-entries'):
        steps.append({'title': STEPS[2], 'text': {'no-entry': 'No data exists for this identifier/qualifier path.',
                                                  'no-linktype': f"No links of type {result.get('linktype')}.",
                                                  'ambiguous-entries': 'Several qualifier entries match.'}[result['kind']]})
        return {**_public(result), 'steps': steps, 'path': {}}
    matched = result['matched']
    steps.append({'title': STEPS[2], 'text': f"{len(result['entry']['links'])} links on this identifier; "
                  f"{len(matched)} candidate(s) after narrowing by media type, language, market "
                  f"(resolver rule {result['step']})."})
    if result['status'] == 307:
        winner = matched[0]
        steps.append({'title': STEPS[3], 'text': f"Redirect (307) to {winner['href']}"})
        path = {'ref': winner['_ref'], 'linktype': result['linktype'], 'scope_id': result['entry']['_scope_id'],
                'language': next((h for h in winner['hreflang'] if h != 'und'), 'und'),
                'market': (winner.get('context') or [None])[0]}
    else:
        steps.append({'title': STEPS[3], 'text': f"Cannot pick one: {len(matched)} links tie, the resolver would "
                                                 "answer 300 Multiple Choices."})
        path = {'refs': [m['_ref'] for m in matched], 'linktype': result['linktype'],
                'scope_id': result['entry']['_scope_id']}
    return {**_public(result), 'steps': steps, 'path': path}


def _public(result: dict) -> dict:
    out = {'status': result['status'], 'kind': result['kind'], 'rule': result.get('step')}
    if result.get('matched'):
        out['links'] = [{k: v for k, v in m.items() if not k.startswith('_')} for m in result['matched']]
        out['location'] = out['links'][0]['href'] if result['status'] == 307 else None
    return out
