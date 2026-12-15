"""QR code style guidelines.

The code itself is drawn in the browser (qr-code-styling); the rules service only stores the style that a
corporation (for all brands) or a brand (for its products) wants, and refuses styles that would not scan
reliably. The same checks run in the UI (rules_ui/src/lib/qr.js) so users see problems while designing.
"""
from __future__ import annotations

import re

HEX_RE = re.compile(r'^#[0-9a-fA-F]{6}$')
DOTS = ('rounded', 'dots', 'square', 'classy', 'classy-rounded', 'extra-rounded')
CORNER_SQUARES = ('extra-rounded', 'dot', 'square')
CORNER_DOTS = ('dot', 'square')
LEVELS = ('M', 'Q', 'H')  # GS1 recommends medium or higher; L is not offered
FRAMES = ('none', 'circle')
FRAME_WIDTH = (1, 8)  # in code modules
MIN_CONTRAST = 4.5

DEFAULT_STYLE = {'dots': 'rounded', 'cornersSquare': 'extra-rounded', 'cornersDot': 'dot', 'fg': '#0B0B2E',
                 'bg': '#FFFFFF', 'ec': 'M', 'frame': 'circle', 'frameColor': '#0000B5', 'frameWidth': 2, 'pattern': False}


class QrError(ValueError):
    pass


def _luminance(hex_colour: str) -> float:
    def channel(v: int) -> float:
        c = v / 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (int(hex_colour[i:i + 2], 16) for i in (1, 3, 5))
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)


def contrast(fg: str, bg: str) -> float:
    a, b = _luminance(fg), _luminance(bg)
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)


def validate_style(style: dict) -> dict:
    """Fill in defaults, reject unknown values and styles that break scanning (light on dark, low contrast)."""
    out = {**DEFAULT_STYLE, **{k: v for k, v in (style or {}).items() if k in DEFAULT_STYLE}}
    for key, allowed in (('dots', DOTS), ('cornersSquare', CORNER_SQUARES), ('cornersDot', CORNER_DOTS),
                         ('ec', LEVELS), ('frame', FRAMES)):
        if out[key] not in allowed:
            raise QrError(f"{key} must be one of: {', '.join(allowed)}")
    width = out['frameWidth']
    if isinstance(width, bool) or not isinstance(width, int) or not FRAME_WIDTH[0] <= width <= FRAME_WIDTH[1]:
        raise QrError(f'frameWidth must be a whole number from {FRAME_WIDTH[0]} to {FRAME_WIDTH[1]}')
    out['pattern'] = bool(out['pattern'])
    for key in ('fg', 'bg', 'frameColor'):
        if not isinstance(out[key], str) or not HEX_RE.match(out[key]):
            raise QrError(f'{key} must be a colour such as #0B0B2E')
        out[key] = out[key].upper()
    if _luminance(out['fg']) >= _luminance(out['bg']):
        raise QrError('the code must be dark on a light background')
    if contrast(out['fg'], out['bg']) < MIN_CONTRAST:
        raise QrError(f'contrast between code and background is too low (needs at least {MIN_CONTRAST}:1)')
    return out


def validate_qr_settings(kind: str, value: dict) -> dict:
    """tenant: {style, enforce}; brand: {style}. Anything else is not a place for guidelines."""
    if kind not in ('tenant', 'brand'):
        raise QrError('QR guidelines are set per corporation or brand')
    if not isinstance(value, dict):
        raise QrError('qr must be an object')
    out = {'style': validate_style(value.get('style') or {})}
    if kind == 'tenant':
        out['enforce'] = bool(value.get('enforce'))
    return out
