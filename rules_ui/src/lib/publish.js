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
