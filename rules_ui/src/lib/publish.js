import { toast } from 'sonner';
import { api } from '@/api.js';

// Publish one scope (a product, or a whole brand/corporation). Blocking checks come back as 422.
// TODO (coming): route this through a draft/approval step and write an audit-log entry.
export async function publishScope(tid, sid, { force = false, label = 'Published' } = {}) {
  const r = await api.publish(tid, sid, force);
  const results = r.data?.results || [];
  const blocked = results.filter((x) => x.result === 'blocked');
  const drifted = results.filter((x) => x.result === 'drift-blocked');
  if (blocked.length) toast.error('Publishing blocked', { description: 'Fix the checks first. Nothing was published.' });
  else if (drifted.length) toast.warning('Edited in the resolver', { description: 'Someone changed these links outside this tool. Review, then overwrite.' });
  else if (results.every((x) => x.result === 'unchanged')) toast('Already up to date', { description: 'The resolver matches the rules.' });
  else toast.success(label, { description: `${results.filter((x) => x.result === 'published').length} product(s) now live on the resolver.` });
  return r.data;
}

export function skusUnder(node, out = []) {
  if (!node) return out;
  if (node.kind === 'sku') out.push(node);
  node.children.forEach((c) => skusUnder(c, out));
  return out;
}

// Publish many products one by one so the caller can show progress. Products with failing checks are
// skipped and reported; the others still go live (each product is all-or-nothing on its own).
export async function publishBatch(tid, skuIds, { force = false, onProgress } = {}) {
  const tally = { published: 0, unchanged: 0, blocked: [], drift: [], failed: [] };
  for (let i = 0; i < skuIds.length; i += 1) {
    const id = skuIds[i];
    try {
      const r = await api.publish(tid, id, force);
      const x = (r.data?.results || [])[0] || {};
      if (x.result === 'published') tally.published += 1;
      else if (x.result === 'unchanged') tally.unchanged += 1;
      else if (x.result === 'blocked') tally.blocked.push(id);
      else if (x.result === 'drift-blocked') tally.drift.push(id);
      else tally.failed.push(id);
    } catch {
      tally.failed.push(id);
    }
    onProgress?.({ done: i + 1, total: skuIds.length, tally });
  }
  return tally;
}
