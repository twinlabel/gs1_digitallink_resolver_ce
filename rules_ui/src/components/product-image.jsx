import React, { useEffect, useState } from 'react';
import { ShoppingBag } from '@/components/icons.jsx';
import { productImageUrl } from '@/api.js';
import { cn } from '@/lib/utils';

// A product's image (from the import), or a neutral placeholder when it has none.
export function ProductImage({ tid, sid, has, className, size = 36 }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let live = true;
    setUrl(null);
    if (has) productImageUrl(tid, sid).then((u) => live && setUrl(u));
    return () => { live = false; };
  }, [tid, sid, has]);
  return (
    <span className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-accent text-accent-foreground', className)}
      style={{ width: size, height: size }}>
      {url ? <img src={url} alt="" className="size-full object-contain" loading="lazy" /> : <ShoppingBag size={Math.round(size * 0.45)} />}
    </span>
  );
}
