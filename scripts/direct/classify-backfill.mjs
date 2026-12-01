// Classifies existing direct_jobs rows that have no role yet (Feed backfill).
//   npm run direct:classify            # dry run: counts per role, nothing written
//   npm run direct:classify -- --apply # writes the class columns
// Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.
import { createClient } from '@supabase/supabase-js';
import { classifyJob } from '../../src/lib/direct/classify.ts';

const apply = process.argv.includes('--apply');
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const PAGE = 500;
const counts = {};
let seen = 0;
let lastId = '';
// Keyset pagination by id: updating a row never moves it, and rows that stay
// role=null (non-engineering) are not read twice.
for (;;) {
  const { data, error } = await db
    .from('direct_jobs')
    .select('id,title,description,locations,flags')
    .is('role', null)
    .gt('id', lastId)
    .order('id')
    .limit(PAGE);
  if (error) throw new Error(error.message);
  if (!data.length) break;
  for (const row of data) {
    const c = classifyJob({ title: row.title, description: row.description ?? '', locations: row.locations ?? [], flags: row.flags ?? [] });
    counts[c.role ?? 'none'] = (counts[c.role ?? 'none'] ?? 0) + 1;
    seen++;
    if (!apply) continue;
    const { error: e } = await db
      .from('direct_jobs')
      .update({ role: c.role, seniority: c.seniority, regions: c.regions, open_to_ua: c.openToUa, salary: c.salary, stack: c.stack })
      .eq('id', row.id);
    if (e) throw new Error(e.message);
  }
  lastId = data.at(-1).id;
  if (data.length < PAGE) break;
}
console.log(`${apply ? 'classified' : 'would classify'} ${seen} rows`, counts);
