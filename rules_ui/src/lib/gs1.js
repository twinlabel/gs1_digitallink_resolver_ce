// Client-side mirror of the rules-service checks (rules_service/src/service.py), for instant feedback.
// The server stays the authority and repeats every check.
export function expectedCheckDigit(first13) {
  const total = [...first13].reduce((sum, d, i) => sum + Number(d) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (total % 10)) % 10;
}

export function gtinProblem(value) {
  const v = (value || '').trim();
  if (!v) return null;
  if (!/^\d{14}$/.test(v)) return 'A GTIN here is 14 digits (pad GTIN-13 with a leading 0).';
  const want = expectedCheckDigit(v.slice(0, 13));
  return want === Number(v[13]) ? null : `Check digit is wrong: the last digit should be ${want}.`;
}

export const QUALIFIER_AIS = [['22', 'Variant'], ['10', 'Batch/lot'], ['21', 'Serial']];

export function qualifierProblem(ai, value) {
  const v = (value || '').trim();
  if (!v) return null;
  return /^[A-Za-z0-9._-]{1,20}$/.test(v) ? null : `AI ${ai} is 1-20 characters: letters, digits, "-", "." or "_".`;
}
