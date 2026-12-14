"""Can this URL be shown inside a phone-frame preview? Many sites forbid framing (X-Frame-Options / CSP).

Only a yes/no and a reason leave this module, never the fetched content. Requests to private, loopback and
link-local addresses are refused so the endpoint cannot be used to probe the internal network.
"""
from __future__ import annotations

import ipaddress
import re
import socket
from urllib.parse import urljoin, urlparse

import requests

MAX_REDIRECTS = 3


def _public_host(host: str | None) -> bool:
    if not host:
        return False
    try:
        infos = socket.getaddrinfo(host, None)
    except OSError:
        return False
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if not ip.is_global:
            return False
    return True


def framing_verdict(headers) -> tuple[bool, str]:
    xfo = (headers.get('X-Frame-Options') or '').strip().lower()
    if xfo:
        return False, 'the site sends X-Frame-Options, which forbids showing it inside another page'
    csp = headers.get('Content-Security-Policy') or ''
    m = re.search(r'frame-ancestors\s+([^;]*)', csp, re.I)
    if m and m.group(1).strip() != '*':
        return False, 'the site restricts which pages may frame it (CSP frame-ancestors)'
    return True, ''


def check(url: str, own_prefix: str | None = None) -> dict:
    if own_prefix and url.startswith(own_prefix):
        return {'embeddable': True, 'reason': ''}
    current = url
    for _ in range(MAX_REDIRECTS + 1):
        parts = urlparse(current)
        if parts.scheme not in ('http', 'https') or not _public_host(parts.hostname):
            return {'embeddable': None, 'reason': 'this address cannot be checked from here'}
        try:
            r = requests.get(current, timeout=5, allow_redirects=False, stream=True,
                             headers={'User-Agent': 'resolver-rules-preview-check'})
        except requests.RequestException:
            return {'embeddable': None, 'reason': 'the page did not answer'}
        r.close()
        if r.is_redirect and r.headers.get('Location'):
            current = urljoin(current, r.headers['Location'])
            continue
        ok, why = framing_verdict(r.headers)
        return {'embeddable': ok, 'reason': why}
    return {'embeddable': None, 'reason': 'too many redirects'}
