// Made-up records for the CRM, the same on every run: a small fixed-seed generator, no library.
// Names and domains are invented; none belong to a real person or company.

/** Mulberry32: a tiny deterministic random generator. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ['Ada', 'Bo', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kai', 'Lu'];
const LAST = ['Arden', 'Birch', 'Cole', 'Dunn', 'Ebert', 'Frost', 'Gale', 'Hart', 'Isle', 'Joss'];
const WORDS = ['North', 'Blue', 'Iron', 'Bright', 'Oak', 'Swift', 'Clear', 'Stone', 'Red', 'Fox'];
const KINDS = ['Labs', 'Works', 'Group', 'Systems', 'Goods', 'Partners'];
const INDUSTRIES = ['Software', 'Retail', 'Health', 'Finance', 'Manufacturing'] as const;
const STAGES = ['Lead', 'Qualified', 'Proposal', 'Won', 'Lost'] as const;
const ACTIVITY = ['Call', 'Email', 'Meeting', 'Note'] as const;
const TITLES = ['CEO', 'CTO', 'Buyer', 'Engineer', 'Analyst', 'Director'];

export interface SeedSizes {
  users: number;
  companies: number;
  contacts: number;
  deals: number;
  activities: number;
}

export const DEFAULT_SIZES: SeedSizes = {
  users: 25,
  companies: 20_000,
  contacts: 100_000,
  deals: 1_000_000,
  activities: 200_000,
};

export function seed(sizes: SeedSizes = DEFAULT_SIZES) {
  const next = random(42);
  const pick = <T>(list: readonly T[]) => list[Math.floor(next() * list.length)]!;
  const person = () => `${pick(FIRST)} ${pick(LAST)}`;
  const day = (offset: number) => new Date(Date.UTC(2026, 0, 1) + offset * 86_400_000);

  const users = Array.from({ length: sizes.users }, (_, i) => {
    const name = person();
    return { id: `u${i}`, name, email: `${name.toLowerCase().replace(' ', '.')}${i}@acme.test` };
  });
  const userId = () => `u${Math.floor(next() * sizes.users)}`;
  const companies = Array.from({ length: sizes.companies }, (_, i) => {
    const name = `${pick(WORDS)} ${pick(WORDS)} ${pick(KINDS)}`;
    return {
      id: `c${i}`,
      name,
      domain: `${name.toLowerCase().replace(/\s+/g, '')}${i}.test`,
      industry: pick(INDUSTRIES),
      ownerId: userId(),
    };
  });
  const companyId = () => `c${Math.floor(next() * sizes.companies)}`;
  const contacts = Array.from({ length: sizes.contacts }, (_, i) => {
    const name = person();
    return {
      id: `p${i}`,
      name,
      email: `${name.toLowerCase().replace(' ', '.')}${i}@example.test`,
      title: pick(TITLES),
      companyId: companyId(),
      ownerId: userId(),
    };
  });
  const deals = Array.from({ length: sizes.deals }, (_, i) => ({
    id: `d${i}`,
    name: `${pick(WORDS)} ${pick(['renewal', 'pilot', 'expansion', 'rollout'])} ${i}`,
    companyId: companyId(),
    ownerId: userId(),
    stage: pick(STAGES),
    amount: Math.round(next() * 200) * 500,
    closeDate: day(Math.floor(next() * 365))
      .toISOString()
      .slice(0, 10),
  }));
  const activities = Array.from({ length: sizes.activities }, (_, i) => ({
    id: `a${i}`,
    kind: pick(ACTIVITY),
    summary: `${pick(['Followed up on', 'Sent pricing for', 'Demoed', 'Noted'])} deal ${i}`,
    dealId: `d${Math.floor(next() * sizes.deals)}`,
    ownerId: userId(),
    at: day(Math.floor(next() * 365)).toISOString(),
  }));
  return { users, companies, contacts, deals, activities };
}
