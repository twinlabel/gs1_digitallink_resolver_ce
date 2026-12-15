import React, { useMemo, useState } from 'react';
import { AlertTriangle, Download, FileText } from '@/components/icons.jsx';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { QrImage } from '@/components/qr-code.jsx';
import { DEFAULT_STYLE, OPTIONS, MIN_MODULE_MM, guidelineFor, hasError, moduleMm, safeFileName, styleProblems } from '@/lib/qr.js';
import { downloadSvg, download, makePdf, svgToPng } from '@/lib/qr-render.js';
import { useWorkspace } from '@/lib/workspace.jsx';
import { cn } from '@/lib/utils';

function Pick({ label, value, options, onChange, disabled }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger className="h-8 w-full"><SelectValue>{options.find(([v]) => v === value)?.[1] || value}</SelectValue></SelectTrigger>
        <SelectContent>{options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
}

function Colour({ label, value, onChange, disabled }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div className="flex items-center gap-2">
        <input type="color" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-8 w-10 cursor-pointer rounded-md border bg-transparent p-0.5 disabled:cursor-not-allowed" />
        <code className="text-xs text-muted-foreground">{value}</code>
      </div>
    </div>
  );
}

export function Problems({ problems }) {
  if (!problems.length) return <p className="text-xs text-emerald-600 dark:text-emerald-400">Style follows the GS1 recommendations.</p>;
  return (
    <ul className="space-y-1">
      {problems.map((p) => (
        <li key={p.text} className={cn('flex gap-1.5 text-xs', p.level === 'error' ? 'text-destructive' : 'text-amber-600 dark:text-amber-400')}>
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{p.text}
        </li>
      ))}
    </ul>
  );
}

// The style controls, used both for guidelines and for free design.
export function StyleEditor({ style, onChange, disabled }) {
  const s = { ...DEFAULT_STYLE, ...style };
  const set = (k) => (v) => onChange({ ...s, [k]: v });
  return (
    <div className="grid grid-cols-2 gap-3">
      <Pick label="Dots" value={s.dots} options={OPTIONS.dots} onChange={set('dots')} disabled={disabled} />
      <Pick label="Frame" value={s.frame} options={OPTIONS.frame} onChange={set('frame')} disabled={disabled} />
      <Pick label="Corner squares" value={s.cornersSquare} options={OPTIONS.cornersSquare} onChange={set('cornersSquare')} disabled={disabled} />
      <Pick label="Corner dots" value={s.cornersDot} options={OPTIONS.cornersDot} onChange={set('cornersDot')} disabled={disabled} />
      <Colour label="Code colour" value={s.fg} onChange={set('fg')} disabled={disabled} />
      <Colour label="Background" value={s.bg} onChange={set('bg')} disabled={disabled} />
      {s.frame === 'circle' && <Colour label="Circle colour" value={s.frameColor} onChange={set('frameColor')} disabled={disabled} />}
      {s.frame === 'circle' && (
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">Border width ({s.frameWidth})</Label>
          <input type="range" min={1} max={8} step={1} value={s.frameWidth} disabled={disabled}
            onChange={(e) => onChange({ ...s, frameWidth: Number(e.target.value) })} className="h-8 w-full accent-[var(--ring)]" />
        </div>
      )}
      {s.frame === 'circle' && (
        <label className="flex items-center gap-2 self-end pb-1.5 text-xs text-muted-foreground">
          <input type="checkbox" checked={!!s.pattern} disabled={disabled} onChange={(e) => onChange({ ...s, pattern: e.target.checked })} />
          Fill with the dot style
        </label>
      )}
      <Pick label="Error correction" value={s.ec} options={OPTIONS.ec} onChange={set('ec')} disabled={disabled} />
    </div>
  );
}

const SOURCE = { corporate: 'corporate guideline', brand: 'brand guideline' };

// Generator for one product (or batch/serial level): follows the guideline when there is one, or free design.
export function QrPanel({ view }) {
  const ws = useWorkspace();
  const brand = view.breadcrumb.find((b) => b.kind === 'brand');
  const guide = guidelineFor(ws.views[ws.tree?.id]?.settings, brand && ws.views[brand.id]?.settings);
  const [mode, setMode] = useState(guide ? 'guideline' : 'custom');
  const [custom, setCustom] = useState({ ...DEFAULT_STYLE, ...(guide?.style || {}) });
  const [sizeMm, setSizeMm] = useState(30);
  const [ready, setReady] = useState(null);
  const [busy, setBusy] = useState(false);

  const useGuide = guide && (mode === 'guideline' || guide.locked);
  const style = useMemo(() => ({ ...DEFAULT_STYLE, ...(useGuide ? guide.style : custom) }), [useGuide, guide, custom]);
  const problems = styleProblems(style);
  const link = view.digitalLink;
  if (!link) {
    return <p className="text-sm text-muted-foreground">Set a resolver domain on the brand first. The QR code encodes the product&apos;s Digital Link, which needs it.</p>;
  }

  const name = safeFileName(`gs1-${link.split('/01/')[1]?.replace(/\//g, '-') || view.scope.name}`);
  const blocked = hasError(problems) || !ready;
  const mm = ready ? moduleMm(Number(sizeMm) || 0, ready.count, style.frame, { width: Number(style.frameWidth), pattern: style.pattern }) : 0;

  const run = async (fn) => {
    setBusy(true);
    try { await fn(); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const pdf = () => run(async () => {
    makePdf([{ png: await svgToPng(ready.svg), title: view.scope.name, caption: link.replace('https://', '') }], Number(sizeMm) || 30, `${name}.pdf`);
  });
  const png = () => run(async () => download(await svgToPng(ready.svg), `${name}.png`));

  return (
    <div className="space-y-4">
      {guide && (
        <div className="flex gap-1 rounded-lg bg-muted p-1 text-xs">
          {[['guideline', `Follow ${SOURCE[guide.source]}`], ['custom', 'Design freely']].map(([v, l]) => (
            <button key={v} disabled={guide.locked && v === 'custom'} onClick={() => setMode(v)}
              className={cn('flex-1 rounded-md px-2 py-1 transition-all disabled:cursor-not-allowed disabled:opacity-50',
                (useGuide ? 'guideline' : 'custom') === v ? 'bg-card font-medium shadow-sm' : 'text-muted-foreground')}>
              {l}
            </button>
          ))}
        </div>
      )}
      {guide?.locked && <p className="text-xs text-muted-foreground">The corporate guideline is mandatory, so free design is off.</p>}
      {!guide && <p className="text-xs text-muted-foreground">No guideline is set, so you can design freely. A corporate admin or brand manager can set one on the QR codes page.</p>}

      <div className="flex justify-center rounded-xl border bg-white p-4">
        <QrImage data={link} style={style} size={200} onReady={setReady} />
      </div>
      <code className="block rounded-md bg-muted px-2 py-1 text-xs break-all">{link}</code>

      {!useGuide && <StyleEditor style={custom} onChange={setCustom} />}
      <Problems problems={problems} />

      <div className="space-y-1">
        <Label htmlFor="qr-size" className="text-xs text-muted-foreground">Printed width (mm)</Label>
        <Input id="qr-size" type="number" min={8} max={120} value={sizeMm} onChange={(e) => setSizeMm(e.target.value)} className="h-8 w-28" />
        {ready && mm > 0 && mm < MIN_MODULE_MM && (
          <p className="flex gap-1.5 text-xs text-amber-600 dark:text-amber-400">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />One square would print {mm.toFixed(2)} mm wide. Below about {MIN_MODULE_MM} mm, scanning gets unreliable. Print larger.
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={blocked || busy} onClick={() => downloadSvg(ready.svg, `${name}.svg`)}><Download className="size-4" /> SVG</Button>
        <Button size="sm" variant="outline" disabled={blocked || busy} onClick={png}><Download className="size-4" /> PNG</Button>
        <Button size="sm" variant="outline" disabled={blocked || busy} onClick={pdf}><FileText className="size-4" /> Printable PDF</Button>
      </div>
    </div>
  );
}
