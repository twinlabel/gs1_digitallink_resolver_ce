import React, { useEffect, useState } from 'react';
import { ExternalLink, Globe, ShieldAlert } from '@/components/icons.jsx';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { api } from '@/api.js';

const hostOf = (url) => { try { return new URL(url).host; } catch { return url; } };

// A phone-shaped frame around a page. Give it `url` (an external page, checked for framing limits) or `html`
// (a page we render ourselves, always allowed). Extension point: richer previews (screenshots, QR, other devices) go here.
export function PhonePreview({ url, html, className, width = 250 }) {
  const [check, setCheck] = useState(null); // null = checking, otherwise { embeddable: true | false | null, reason }
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
    if (html || !url) { setCheck({ embeddable: true, reason: '' }); return undefined; }
    let live = true;
    setCheck(null);
    api.previewCheck(url).then((r) => live && setCheck(r)).catch(() => live && setCheck({ embeddable: null, reason: '' }));
    return () => { live = false; };
  }, [url, html]);

  const blocked = check?.embeddable === false;
  return (
    <div className={cn('mx-auto', className)} style={{ width }}>
      <div className="rounded-[2.1rem] border-[7px] border-foreground/90 bg-foreground/90 shadow-lg">
        <div className="relative overflow-hidden rounded-[1.6rem] bg-background" style={{ aspectRatio: '9 / 17.5' }}>
          <div className="absolute inset-x-0 top-0 z-10 flex h-9 items-center justify-center bg-background/95 pt-1.5 backdrop-blur">
            <span className="absolute top-1.5 h-1.5 w-14 rounded-full bg-foreground/80" />
          </div>
          <div className="absolute inset-x-2 top-9 z-10 flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-[10px] text-muted-foreground">
            <Globe className="size-3 shrink-0" />
            <span className="truncate">{html ? 'your page' : hostOf(url || '')}</span>
          </div>
          <div className="absolute inset-x-0 top-[4.2rem] bottom-0">
            {!url && !html && <Empty text="Nothing to preview yet" />}
            {(url || html) && check === null && <Skeleton className="m-3 h-40" />}
            {blocked && (
              <div className="flex h-full flex-col items-center justify-center gap-2 p-5 text-center text-xs text-muted-foreground">
                <ShieldAlert className="size-6 text-amber-600" />
                <p className="font-medium text-foreground">This site does not allow a preview</p>
                <p>{check.reason}. Visitors can still open it normally.</p>
                <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                  Open in a new tab <ExternalLink className="size-3" />
                </a>
              </div>
            )}
            {check && !blocked && (html || url) && (
              <>
                {!loaded && <Skeleton className="absolute inset-3 h-40" />}
                <iframe
                  key={html ? 'doc' : url}
                  title="Phone preview"
                  {...(html ? { srcDoc: html, sandbox: '' } : { src: url, sandbox: 'allow-scripts allow-same-origin allow-forms allow-popups', referrerPolicy: 'no-referrer' })}
                  onLoad={() => setLoaded(true)}
                  className={cn('h-full w-full border-0 bg-white transition-opacity', loaded ? 'opacity-100' : 'opacity-0')} />
              </>
            )}
          </div>
        </div>
      </div>
      {url && check?.embeddable === null && (
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          Blank? The site may block previews. <a className="underline" href={url} target="_blank" rel="noopener noreferrer">Open it in a new tab</a>.
        </p>
      )}
    </div>
  );
}

function Empty({ text }) {
  return <div className="flex h-full items-center justify-center p-6 text-center text-xs text-muted-foreground">{text}</div>;
}
