import {
  AppUser, EngineTier, LeadPotential, Lead, Offer, OfferState, PainState, Prospect, ProspectRole,
  ProspectStatus, ServiceId, SkipReason,
} from './types.js';

// The lead engine is Ashim's own tool. Firestore enforces the same rule
// (firestore.rules, canUseEngine): the owner always, anyone else only once the
// owner sets their profile's leadEngine flag. Only the owner may set it.
export const ENGINE_OWNER_EMAIL = 'ashimkaflebiz@gmail.com';

const isOwner = (user: Pick<AppUser, 'email'> | null | undefined) =>
  (user?.email ?? '').toLowerCase() === ENGINE_OWNER_EMAIL;

export function canUseEngine(user: AppUser | null | undefined): boolean {
  if (!user || user.role === 'client') return false;
  return isOwner(user) || user.leadEngine === true;
}

/** Granting the engine to others is the owner's call alone. */
export function canManageEngine(user: AppUser | null | undefined): boolean {
  return isOwner(user);
}

// ─── Labels ──────────────────────────────────────────────────────────────────

export const SERVICES: { id: ServiceId; label: string }[] = [
  { id: 'seo', label: 'SEO' },
  { id: 'website', label: 'Website' },
  { id: 'social', label: 'Social media' },
  { id: 'gmb', label: 'Google profile' },
  { id: 'ads', label: 'Ads' },
];

export function serviceLabel(id: ServiceId | undefined): string {
  return SERVICES.find((s) => s.id === id)?.label ?? '';
}

const ROLE_LABELS: Record<ProspectRole, string> = {
  agent: 'Realtor',
  team: 'Team lead',
  'broker-owner': 'Broker-owner',
  'loan-officer': 'Loan officer',
  'mortgage-broker': 'Mortgage broker',
};

export const roleLabel = (role: ProspectRole) => ROLE_LABELS[role] ?? 'Realtor';

export const PAIN_STATES: { id: PainState; label: string; hint: string }[] = [
  { id: 'guess', label: 'Our guess', hint: 'Seen in public data, not confirmed yet' },
  { id: 'confirmed', label: 'Confirmed', hint: 'They said so on the call' },
  { id: 'wrong', label: 'Not true', hint: 'They told us it is not a problem' },
];

export const SKIP_REASONS: { id: SkipReason; label: string }[] = [
  { id: 'not-fit', label: 'Not a fit' },
  { id: 'too-small', label: 'Too small' },
  { id: 'has-agency', label: 'Already has an agency' },
  { id: 'duplicate', label: 'Already a lead' },
  { id: 'bad-data', label: 'Wrong or stale data' },
  { id: 'other', label: 'Other' },
];

export const skipReasonLabel = (id: SkipReason | undefined) =>
  SKIP_REASONS.find((r) => r.id === id)?.label ?? 'Skipped';

export const PROSPECT_VIEWS: { id: ProspectStatus; label: string }[] = [
  { id: 'new', label: 'To review' },
  { id: 'assigned', label: 'Assigned' },
  { id: 'skipped', label: 'Skipped' },
];

export function tierPotential(tier: EngineTier): LeadPotential {
  return tier === 'A' ? 3 : tier === 'B' ? 2 : 1;
}

export function tierOf(score: number): EngineTier {
  return score >= 70 ? 'A' : score >= 50 ? 'B' : 'C';
}

const place = (p: Pick<Prospect, 'city' | 'state'>) => [p.city, p.state].filter(Boolean).join(', ');

/** "Realtor · eXp Realty · Frisco, TX". */
export function prospectLine(p: Prospect): string {
  return [roleLabel(p.role), p.company, place(p)].filter(Boolean).join(' · ');
}

// ─── Services on a lead ──────────────────────────────────────────────────────

/** A tap on a service chip: not offered → suggested → interested → not offered. */
export function nextOfferState(state: OfferState | undefined): OfferState | undefined {
  return state === undefined ? 'suggested' : state === 'suggested' ? 'interested' : undefined;
}

export function setOffer(offers: Offer[], service: ServiceId, state: OfferState | undefined): Offer[] {
  const rest = offers.filter((o) => o.service !== service);
  if (!state) return rest;
  const at = offers.findIndex((o) => o.service === service);
  const next = { service, state };
  if (at === -1) return [...rest, next];
  const out = [...offers];
  out[at] = next;
  return out;
}

// ─── Handing a prospect over ─────────────────────────────────────────────────

type Person = { email: string; name: string };

/**
 * The lead a prospect becomes when it is taken or assigned. Its pain points
 * arrive as guesses: the call is where they are confirmed or ruled out.
 * Fields with no value are left out, because Firestore refuses undefined.
 */
export function prospectToLead(p: Prospect, assignee: Person, by: Person, now: number): Omit<Lead, 'id'> {
  const out: Record<string, unknown> = {
    name: (p.business ?? '').trim() || p.name,
    contactName: (p.business ?? '').trim() ? p.name : undefined,
    source: 'engine',
    status: 'new',
    potential: tierPotential(p.tier),
    note: p.stats ?? '',
    industry: [roleLabel(p.role), p.company].filter(Boolean).join(' · '),
    location: place(p) || undefined,
    phone: p.phone,
    email: p.email,
    website: p.website,
    instagram: p.instagram,
    facebook: p.facebook,
    tiktok: p.tiktok,
    social: p.linkedin ?? p.youtube,
    ownerEmail: by.email,
    ownerName: by.name,
    assigneeEmail: assignee.email,
    assigneeName: assignee.name,
    createdAt: now,
    updatedAt: now,
    statusAt: now,
    painPoints: p.painPoints.map((pp, i) => {
      const point: Record<string, unknown> = { id: `pp${i}`, text: pp.text };
      if (pp.service) point.service = pp.service;
      if (pp.evidence) point.evidence = pp.evidence;
      point.state = 'guess';
      return point;
    }),
    offers: p.offers.map((service) => ({ service, state: 'suggested' })),
    engine: Object.fromEntries(
      Object.entries({
        prospectId: p.id, score: p.score, tier: p.tier, signals: p.signals,
        whyNow: p.whyNow, opener: p.opener, auditUrl: p.auditUrl,
      }).filter(([, v]) => v !== undefined && v !== ''),
    ),
  };
  for (const key of Object.keys(out)) {
    if (out[key] === undefined || out[key] === '') {
      if (key !== 'note') delete out[key];
    }
  }
  return out as unknown as Omit<Lead, 'id'>;
}

// ─── Import ──────────────────────────────────────────────────────────────────

const ROLES: ProspectRole[] = ['agent', 'team', 'broker-owner', 'loan-officer', 'mortgage-broker'];
const SERVICE_IDS = SERVICES.map((s) => s.id);
const TEXT_FIELDS = [
  'business', 'company', 'city', 'state', 'phone', 'email', 'emailSource', 'website', 'instagram',
  'facebook', 'tiktok', 'linkedin', 'youtube', 'whyNow', 'opener', 'auditUrl', 'stats',
] as const;

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/**
 * Prospects from a JSON file: a list, or { prospects: [...] }. Bad rows are
 * reported by number and skipped; everything missing gets a safe default, so
 * the engine's output can grow without breaking the import.
 */
export function parseProspectImport(
  text: string,
  now: number,
): { prospects: Omit<Prospect, 'id'>[]; errors: string[] } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { prospects: [], errors: ['That file is not JSON.'] };
  }
  const rows = Array.isArray(data) ? data : (data as { prospects?: unknown })?.prospects;
  if (!Array.isArray(rows)) return { prospects: [], errors: ['Expected a list of prospects.'] };

  const prospects: Omit<Prospect, 'id'>[] = [];
  const errors: string[] = [];
  rows.forEach((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const name = str(r.name);
    if (!name) {
      errors.push(`Row ${i + 1} has no name`);
      return;
    }
    const score = typeof r.score === 'number' && Number.isFinite(r.score) ? Math.max(0, Math.min(100, r.score)) : 0;
    const tier = r.tier === 'A' || r.tier === 'B' || r.tier === 'C' ? r.tier : tierOf(score);
    const p: Record<string, unknown> = {
      name,
      role: ROLES.includes(r.role as ProspectRole) ? r.role : 'agent',
      score,
      tier,
      signals: Array.isArray(r.signals) ? r.signals.map(str).filter(Boolean) : [],
      painPoints: (Array.isArray(r.painPoints) ? r.painPoints : [])
        .map((pp) => {
          if (typeof pp === 'string') return { text: pp.trim() };
          const o = (pp ?? {}) as Record<string, unknown>;
          const out: Record<string, unknown> = { text: str(o.text) };
          if (SERVICE_IDS.includes(o.service as ServiceId)) out.service = o.service;
          if (str(o.evidence)) out.evidence = str(o.evidence);
          return out;
        })
        .filter((pp) => pp.text),
      offers: (Array.isArray(r.offers) ? r.offers : []).filter((s): s is ServiceId => SERVICE_IDS.includes(s as ServiceId)),
      status: 'new',
      foundAt: typeof r.foundAt === 'number' ? r.foundAt : now,
      updatedAt: now,
    };
    for (const key of TEXT_FIELDS) {
      const v = str(r[key]);
      if (v) p[key] = v;
    }
    prospects.push(p as unknown as Omit<Prospect, 'id'>);
  });
  return { prospects, errors };
}
