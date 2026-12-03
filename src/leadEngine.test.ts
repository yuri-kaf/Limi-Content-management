import {
  ENGINE_OWNER_EMAIL, canUseEngine, canManageEngine, prospectToLead, prospectLine, parseProspectImport,
  nextOfferState, setOffer, tierPotential,
} from './leadEngine';
import { AppUser, Prospect } from './types';

function user(over: Partial<AppUser> = {}): AppUser {
  return { id: 'u', name: 'U', email: 'u@limi.test', role: 'admin', assignedClientIds: [], createdAt: 1, ...over };
}

function prospect(over: Partial<Prospect> = {}): Prospect {
  return {
    id: 'p1', name: 'Jane Smith', role: 'agent', company: 'eXp Realty', city: 'Frisco', state: 'TX',
    score: 82, tier: 'A', signals: ['Switched brokerage'], status: 'new', foundAt: 1, updatedAt: 1,
    painPoints: [
      { text: 'Google shows her old brokerage first', service: 'seo', evidence: 'https://x.test/s.png' },
      { text: 'Only 9 Google reviews' },
    ],
    offers: ['seo', 'gmb'],
    ...over,
  };
}

describe('engine access', () => {
  it('belongs to the owner, whatever the flag says', () => {
    expect(canUseEngine(user({ email: ENGINE_OWNER_EMAIL }))).toBe(true);
    expect(canUseEngine(user({ email: ENGINE_OWNER_EMAIL.toUpperCase() }))).toBe(true);
    expect(canManageEngine(user({ email: ENGINE_OWNER_EMAIL }))).toBe(true);
  });

  it('is closed to other admins until the owner grants it', () => {
    expect(canUseEngine(user())).toBe(false);
    expect(canUseEngine(user({ leadEngine: true }))).toBe(true);
    expect(canManageEngine(user({ leadEngine: true }))).toBe(false);
  });

  it('never opens to clients or a missing user', () => {
    expect(canUseEngine(user({ role: 'client', leadEngine: true }))).toBe(false);
    expect(canUseEngine(null)).toBe(false);
  });
});

describe('prospectToLead', () => {
  const to = { email: 'i@limi.test', name: 'Ichchha' };

  it('hands the brief over as guesses for the call to confirm', () => {
    const l = prospectToLead(prospect(), to, { email: 'me@limi.test', name: 'Ashim' }, 100);
    expect(l).toMatchObject({
      name: 'Jane Smith', source: 'engine', status: 'new', potential: 3,
      industry: 'Realtor · eXp Realty', location: 'Frisco, TX',
      assigneeEmail: 'i@limi.test', assigneeName: 'Ichchha',
      ownerEmail: 'me@limi.test', ownerName: 'Ashim', createdAt: 100,
      offers: [{ service: 'seo', state: 'suggested' }, { service: 'gmb', state: 'suggested' }],
      engine: { prospectId: 'p1', score: 82, tier: 'A', signals: ['Switched brokerage'] },
    });
    expect(l.painPoints).toEqual([
      { id: 'pp0', text: 'Google shows her old brokerage first', service: 'seo', evidence: 'https://x.test/s.png', state: 'guess' },
      { id: 'pp1', text: 'Only 9 Google reviews', state: 'guess' },
    ]);
  });

  it('names the business after the team and keeps the person as the contact', () => {
    const l = prospectToLead(prospect({ business: 'Smith Home Group' }), to, to, 1);
    expect(l.name).toBe('Smith Home Group');
    expect(l.contactName).toBe('Jane Smith');
  });

  it('writes no empty fields, which Firestore would store as blanks', () => {
    const l = prospectToLead(prospect({ city: undefined, state: undefined, company: undefined }), to, to, 1);
    expect('location' in l).toBe(false);
    expect(l.industry).toBe('Realtor');
    expect(Object.values(l as Record<string, unknown>).includes(undefined)).toBe(false);
  });
});

describe('small helpers', () => {
  it('maps tiers to stars', () => {
    expect([tierPotential('A'), tierPotential('B'), tierPotential('C')]).toEqual([3, 2, 1]);
  });

  it('describes a prospect in one line', () => {
    expect(prospectLine(prospect())).toBe('Realtor · eXp Realty · Frisco, TX');
    expect(prospectLine(prospect({ role: 'loan-officer', company: undefined, city: undefined }))).toBe('Loan officer · TX');
  });

  it('cycles a service from none to suggested to interested and back', () => {
    expect(nextOfferState(undefined)).toBe('suggested');
    expect(nextOfferState('suggested')).toBe('interested');
    expect(nextOfferState('interested')).toBeUndefined();
    expect(setOffer([{ service: 'seo', state: 'suggested' }], 'seo', 'interested')).toEqual([{ service: 'seo', state: 'interested' }]);
    expect(setOffer([{ service: 'seo', state: 'suggested' }], 'seo', undefined)).toEqual([]);
    expect(setOffer([], 'ads', 'suggested')).toEqual([{ service: 'ads', state: 'suggested' }]);
  });
});

describe('parseProspectImport', () => {
  it('takes a list and fills what the engine left out', () => {
    const { prospects, errors } = parseProspectImport(
      JSON.stringify([{ name: 'Ray Lopez', role: 'loan-officer', score: 64, painPoints: ['No website'] }]),
      50,
    );
    expect(errors).toEqual([]);
    expect(prospects[0]).toMatchObject({
      name: 'Ray Lopez', role: 'loan-officer', score: 64, tier: 'B', status: 'new', foundAt: 50,
      painPoints: [{ text: 'No website' }], offers: [], signals: [],
    });
  });

  it('accepts { prospects: [...] } and reports bad rows without dropping good ones', () => {
    const { prospects, errors } = parseProspectImport(
      JSON.stringify({ prospects: [{ name: '' }, { name: 'Ok Agent', score: 'x' }, { name: 'Ann', role: 'pilot' }] }),
      1,
    );
    expect(prospects.map((p) => [p.name, p.score, p.role])).toEqual([['Ok Agent', 0, 'agent'], ['Ann', 0, 'agent']]);
    expect(errors).toEqual(['Row 1 has no name']);
  });

  it('says so when the file is not JSON', () => {
    expect(parseProspectImport('nope', 1).errors).toEqual(['That file is not JSON.']);
  });
});
