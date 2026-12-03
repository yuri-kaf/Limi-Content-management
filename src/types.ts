export type ContentStatus = 'editing' | 'review' | 'to-post' | 'posted' | 'backup';
export type UserRole = 'admin' | 'social-media-manager' | 'client';
export type ClientReview = 'pending' | 'approved' | 'declined';
export type MediaType = 'video' | 'graphic';
export type Platform = 'instagram' | 'facebook' | 'tiktok';

// The macOS-style folder colours a client, business or campaign can carry.
// The hex values live in src/folderColors.ts.
export type FolderColor =
  | 'blue' | 'sky' | 'teal' | 'green' | 'yellow'
  | 'orange' | 'red' | 'pink' | 'purple' | 'graphite';

export type CampaignStatus = 'planning' | 'live' | 'completed';

// Profile only. Credentials live in Firebase Auth, and `id` is the Auth UID —
// a profile document existing is what grants a signed-in account any access.
export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  assignedClientIds: string[];
  /** May use the private lead engine. Only the engine's owner can set it. */
  leadEngine?: boolean;
  createdAt: number;
}

export interface ContentItem {
  id: string;
  title: string;
  driveLink: string;
  driveFileId: string;
  // Optional because content created before graphics support has no value
  // stored. Read it through mediaTypeOf(), which treats absent as 'video'.
  mediaType?: MediaType;
  // Published copy, shown to the client. Read via captionOf(): before the
  // caption migration runs, legacy items still carry this text in `notes`.
  caption?: string;
  hashtags?: string;
  platforms?: Platform[];
  /** Superseded media links, newest last. */
  versions?: Version[];
  // Internal remarks for the team. Historically this held caption copy.
  notes?: string;
  status: ContentStatus;
  createdAt: number;
  scheduledAt?: number;
  uploadedByEmail: string;
  clientReview: ClientReview;
  reviewNote?: string;
  // Absent only on items created before businesses existed. Read it through
  // businessIdOf(), which treats absent as the client's first business.
  businessId?: string;
  /** At most one. Read through campaignIdOf(), which ignores a deleted campaign. */
  campaignId?: string;
  /** The campaign deliverable this item fills, if any. */
  deliverableId?: string;
}

// One thread per content item. System entries are the activity trail —
// status moves and review decisions — so there's a single chronology to read
// rather than two parallel logs.
export interface Comment {
  id: string;
  kind: 'user' | 'system';
  body: string;
  authorEmail: string;
  authorName: string;
  createdAt: number;
  /** Seconds into the video, when the comment refers to a moment. */
  atSeconds?: number;
}

// A public review link. The document ID is the token, and holding it is the
// only credential — so this carries a SNAPSHOT of what a reviewer needs rather
// than granting access to the real content document.
export interface Share {
  id: string;
  clientId: string;
  contentId: string;
  clientName: string;
  title: string;
  mediaLink: string;
  mediaType?: MediaType;
  caption: string;
  hashtags: string;
  createdAt: number;
  createdByEmail: string;
  revoked: boolean;
  decision?: ClientReview;
  decisionNote?: string;
  decidedAt?: number;
  /** When the decision was last written back onto the content item. */
  syncedAt?: number;
}

export type IdeaStatus = 'new' | 'accepted' | 'declined';

export interface Idea {
  id: string;
  title: string;
  description: string;
  /** Anything the submitter wants to point at — refs, Drive files, articles. */
  links: string[];
  status: IdeaStatus;
  createdByEmail: string;
  createdByName: string;
  createdAt: number;
  decisionNote?: string;
  /** Set once an accepted idea has been turned into a content item. */
  convertedContentId?: string;
  /** Absent on ideas submitted before businesses existed — the first business. */
  businessId?: string;
}

export interface Version {
  link: string;
  mediaType?: MediaType;
  replacedAt: number;
  replacedByEmail: string;
}

// One marketing business a client runs. Every client has at least one; a
// client with a single business never sees this layer in the UI.
export interface Business {
  id: string;
  name: string;
  color: FolderColor;
  logoUrl?: string;
  about: string;
  createdAt: number;
}

/** What the business form produces. */
export type BusinessDraft = Omit<Business, 'id' | 'createdAt'>;

// A planned piece of a campaign — "3 Reels". Progress is never stored: it is
// counted from the content whose deliverableId points here.
export interface Deliverable {
  id: string;
  label: string;
  /** Pre-fills the add-content form. Absent means either kind. */
  mediaType?: MediaType;
  /** How many are planned. At least 1. */
  target: number;
}

export interface Campaign {
  id: string;
  businessId: string;
  name: string;
  brief: string;
  status: CampaignStatus;
  // Calendar days as 'YYYY-MM-DD', not timestamps. A day has no time zone: a
  // timestamp saved at midnight in Kathmandu reads as the day before anywhere
  // west of it. ISO days also sort correctly as plain strings.
  startDate?: string;
  endDate?: string;
  color: FolderColor;
  deliverables: Deliverable[];
  createdAt: number;
}

/** What the campaign form produces. */
export type CampaignDraft = Omit<Campaign, 'id' | 'createdAt'>;

// ─── Leads ───────────────────────────────────────────────────────────────────

// Where a lead stands. The pipeline runs new → approached → positive →
// proposal → onboarded; roadblock is a live deal that is stuck; later and
// no-reply are parked (worth another try), denied is closed. The labels,
// groups and colours live in LEAD_STATUSES in src/leads.ts.
export type LeadStatus =
  | 'new' | 'approached' | 'positive' | 'proposal' | 'roadblock'
  | 'later' | 'no-reply' | 'denied' | 'onboarded';

// How the lead was found. Instagram and TikTok are where most come from today;
// the rest are there for whoever sells next.
export type LeadSource =
  | 'instagram' | 'tiktok' | 'facebook' | 'whatsapp' | 'call' | 'email'
  | 'walk-in' | 'referral' | 'event' | 'website' | 'engine' | 'other';

export type LeadLostReason =
  | 'not-interested' | 'no-budget' | 'price' | 'has-agency' | 'in-house'
  | 'bad-fit' | 'unreachable' | 'other';

/** How good a client they would be: 3 is the best. Absent means not rated yet. */
export type LeadPotential = 1 | 2 | 3;

/** What we sell. Labels live in SERVICES in src/leadEngine.ts. */
export type ServiceId = 'seo' | 'website' | 'social' | 'gmb' | 'ads';

/** A pain point starts as our guess from public data; the call confirms it or not. */
export type PainState = 'guess' | 'confirmed' | 'wrong';

export interface PainPoint {
  id: string;
  text: string;
  service?: ServiceId;
  state: PainState;
  /** A link that proves it: a screenshot, a speed report, a search. */
  evidence?: string;
  /** Who last confirmed, rejected or added it. */
  by?: string;
}

/** suggested = what we think fits; interested = what they asked about. */
export type OfferState = 'suggested' | 'interested';

export interface Offer {
  service: ServiceId;
  state: OfferState;
}

export type EngineTier = 'A' | 'B' | 'C';

/** What the lead engine knew when it handed the lead over. */
export interface EngineBrief {
  prospectId: string;
  score: number;
  tier: EngineTier;
  signals: string[];
  whyNow?: string;
  opener?: string;
  auditUrl?: string;
}

export interface Lead {
  id: string;
  /** The business, as the team would call it. */
  name: string;
  /** The person spoken to, when there is one. */
  contactName?: string;
  source: LeadSource;
  status: LeadStatus;
  potential?: LeadPotential;
  /** Handles as typed (with or without @) or full profile URLs. */
  instagram?: string;
  tiktok?: string;
  facebook?: string;
  website?: string;
  /** Any other profile link (LinkedIn, YouTube, X…); Instagram, TikTok and
   *  Facebook go in their own fields. */
  social?: string;
  phone?: string;
  /** The phone number takes WhatsApp, so a chat link is offered. */
  whatsapp?: boolean;
  email?: string;
  /** What they do: cafe, clothing, clinic. */
  industry?: string;
  location?: string;
  /** What kind of lead this is, written for whoever picks it up next. */
  note: string;
  /** A calendar day, 'YYYY-MM-DD', as campaign dates are. */
  followUpOn?: string;
  /** Only on denied leads. */
  lostReason?: LeadLostReason;
  ownerEmail: string;
  ownerName: string;
  createdAt: number;
  updatedAt: number;
  /** When the status last changed, for "Approached 5d". */
  statusAt: number;
  /** The client this lead became, once onboarded. */
  clientId?: string;
  /** Who works the lead. Absent on older leads: whoever added it. */
  assigneeEmail?: string;
  assigneeName?: string;
  /** When it was first reached out to (first left To contact). */
  reachedAt?: number;
  painPoints?: PainPoint[];
  offers?: Offer[];
  engine?: EngineBrief;
}

/** What the lead form produces. */
export type LeadDraft = Omit<
  Lead,
  | 'id' | 'ownerEmail' | 'ownerName' | 'createdAt' | 'updatedAt' | 'statusAt' | 'clientId'
  | 'assigneeEmail' | 'assigneeName' | 'reachedAt' | 'painPoints' | 'offers' | 'engine'
>;

// ─── Lead engine ─────────────────────────────────────────────────────────────

export type ProspectStatus = 'new' | 'assigned' | 'skipped';

export type ProspectRole = 'agent' | 'team' | 'broker-owner' | 'loan-officer' | 'mortgage-broker';

export type SkipReason = 'not-fit' | 'has-agency' | 'duplicate' | 'bad-data' | 'too-small' | 'other';

/** One person the engine found, waiting in the private inbox at prospects/{id}. */
export interface Prospect {
  id: string;
  /** The person. */
  name: string;
  /** Their team or brand, when they trade under one. */
  business?: string;
  role: ProspectRole;
  /** Brokerage or lender. */
  company?: string;
  city?: string;
  state?: string;
  phone?: string;
  email?: string;
  /** Where the email came from: "their website", "brokerage roster". */
  emailSource?: string;
  website?: string;
  instagram?: string;
  facebook?: string;
  tiktok?: string;
  linkedin?: string;
  youtube?: string;
  score: number;
  tier: EngineTier;
  signals: string[];
  painPoints: { text: string; service?: ServiceId; evidence?: string }[];
  offers: ServiceId[];
  whyNow?: string;
  opener?: string;
  auditUrl?: string;
  /** "22 sales in 12 months · avg $480K". */
  stats?: string;
  status: ProspectStatus;
  skipReason?: SkipReason;
  leadId?: string;
  assigneeEmail?: string;
  assigneeName?: string;
  /** Who took, assigned or skipped it. */
  handledBy?: string;
  foundAt: number;
  updatedAt: number;
}

// ─── Daily check-ins ─────────────────────────────────────────────────────────

export interface CheckinTask {
  id: string;
  text: string;
  done: boolean;
  /** Done on top of the plan, added at night. */
  extra?: boolean;
  /** Who wrote the point, when it was not the person themselves (the brief). */
  addedBy?: string;
}

// One person's day, at checkins/{day}_{userId}. The morning brief fills the
// plan; at night the person ticks it, adds extras, blockers and tomorrow.
export interface Checkin {
  id: string;
  /** A calendar day, 'YYYY-MM-DD', in the team's own time. */
  day: string;
  userId: string;
  userName: string;
  tasks: CheckinTask[];
  blockers: string;
  /** Tomorrow's plan, one point per line; it seeds the next day's list. */
  tomorrow: string;
  /** Set when the person closes the day at night. */
  closedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface Client {
  id: string;
  name: string;
  imageUrl?: string;
  about: string;
  /** Folder colour. Absent on clients created before colours existed. */
  color?: FolderColor;
  content: ContentItem[];
  /** Oldest first. The first also holds anything that has no businessId yet. */
  businesses: Business[];
  createdAt: number;
}
