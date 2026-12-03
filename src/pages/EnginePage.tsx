import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search, Lock, MoreHorizontal, Upload, Radar, X, Mail, Phone, Globe, Instagram, Facebook, Link2,
  HelpCircle, ExternalLink, UserPlus, SkipNext, ChevronDown, RotateCcw, ArrowRight, Users, Check,
} from '../icons';
import { useFeedback } from '../components/m3/Feedback';
import Menu from '../components/m3/Menu';
import { Prospect, ProspectStatus, EngineTier, SkipReason, AppUser } from '../types';
import { useLeads, useProspects, useUsers } from '../store';
import { useAuth } from '../contexts/AuthContext';
import { dayOf, groupByDay, dayTitle, teamPeople, profileUrl, websiteUrl, telUrl } from '../leads';
import {
  PROSPECT_VIEWS, SKIP_REASONS, canManageEngine, parseProspectImport, prospectLine, skipReasonLabel,
} from '../leadEngine';
import { runWrite } from '../utils';
import DayGroup from '../components/leads/DayGroup';
import { Initial, OpenerBlock, PersonMenu, ServiceTag, TierBadge } from '../components/leads/EngineBits';
import {
  shellPad, faintText, bodyText, btnPrimarySm, btnGhostSm, btnIcon, workspaceTab, workspaceTabList,
  card, input, segmented, segItem, sectionLabel, heading, emptyState, emptyTitle, emptyBody, focusRing,
  focusRingInset, sheetOverlay, sheetPanel, btnPrimary,
} from '../ui';

type TierFilter = 'all' | EngineTier;
type Person = { email: string; name: string };

const matches = (p: Prospect, q: string) => {
  const t = q.trim().toLowerCase();
  if (!t) return true;
  return [p.name, p.business, p.company, p.city, p.state, p.whyNow, p.email]
    .some((s) => (s ?? '').toLowerCase().includes(t));
};

// When a prospect's row was last decided, for the Assigned and Skipped tabs.
const viewDay = (p: Prospect) => dayOf(p.status === 'new' ? p.foundAt : p.updatedAt);
const VIEW_VERB: Record<ProspectStatus, string> = { new: 'found', assigned: 'assigned', skipped: 'skipped' };

// Ashim's private inbox of what the lead engine found. It is a triage queue,
// not a second CRM: every prospect gets one decision (take it, hand it to
// someone, or skip it) and the queue empties. Whatever is taken becomes an
// ordinary lead on the Leads page, with the engine's findings as guesses.
export default function EnginePage() {
  const navigate = useNavigate();
  const { notify } = useFeedback();
  const [params, setParams] = useSearchParams();
  const { currentUser } = useAuth();
  const { prospects, loading, assignProspect, skipProspect, restoreProspect, importProspects } = useProspects();
  const { leads } = useLeads();
  const isAdmin = currentUser?.role === 'admin';
  const { users, updateUser } = useUsers(isAdmin);
  const people = useMemo(() => teamPeople(users, leads, currentUser), [users, leads, currentUser]);
  const me: Person = { email: currentUser?.email ?? '', name: currentUser?.name ?? 'Me' };

  const view = (PROSPECT_VIEWS.some((v) => v.id === params.get('view')) ? params.get('view') : 'new') as ProspectStatus;
  const selectedId = params.get('p');
  const [query, setQuery] = useState('');
  const [tier, setTier] = useState<TierFilter>('all');
  const [accessOpen, setAccessOpen] = useState(false);
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches);
  const fileRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const counts = useMemo(() => {
    const c: Record<ProspectStatus, number> = { new: 0, assigned: 0, skipped: 0 };
    prospects.forEach((p) => { c[p.status] += 1; });
    return c;
  }, [prospects]);

  const inView = useMemo(() => prospects.filter((p) => p.status === view && matches(p, query)), [prospects, view, query]);
  const tierCounts = useMemo(() => {
    const c: Record<TierFilter, number> = { all: inView.length, A: 0, B: 0, C: 0 };
    inView.forEach((p) => { c[p.tier] += 1; });
    return c;
  }, [inView]);

  // Best first inside each day; days newest first.
  const visible = useMemo(
    () => inView.filter((p) => tier === 'all' || p.tier === tier).sort((a, b) => b.score - a.score),
    [inView, tier]
  );
  const groups = useMemo(() => groupByDay(visible, viewDay), [visible]);
  const ordered = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const selected = ordered.find((p) => p.id === selectedId) ?? (wide ? ordered[0] : undefined);

  const today = dayOf(Date.now());
  const newest = prospects.reduce((m, p) => Math.max(m, p.foundAt), 0);
  const aNew = prospects.filter((p) => p.status === 'new' && p.tier === 'A').length;
  const granted = users.filter((u) => u.leadEngine && u.role !== 'client' && u.email !== me.email);

  function setParam(key: string, value: string | null) {
    setParams((p) => {
      const n = new URLSearchParams(p);
      if (value) n.set(key, value);
      else n.delete(key);
      return n;
    }, { replace: true });
  }

  function setView(next: ProspectStatus) {
    setParams((p) => {
      const n = new URLSearchParams(p);
      if (next === 'new') n.delete('view');
      else n.set('view', next);
      n.delete('p');
      return n;
    }, { replace: true });
    setTier('all');
  }

  // After a decision the next prospect opens, so a morning's queue is worked
  // top to bottom without reaching for the list.
  function advanceFrom(p: Prospect) {
    const i = ordered.findIndex((x) => x.id === p.id);
    const next = ordered[i + 1] ?? ordered[i - 1];
    setParam('p', next && next.id !== p.id && wide ? next.id : null);
  }

  async function assign(p: Prospect, to: Person) {
    const ok = await runWrite(() => assignProspect(p, to), 'hand the lead over');
    if (!ok) return;
    advanceFrom(p);
    notify(to.email === me.email ? `${p.name} is in your leads` : `${p.name} handed to ${to.name}`, {
      action: { label: 'Open', onClick: () => navigate(`/leads${to.email === me.email ? '' : '?scope=team'}`) },
    });
  }

  async function skip(p: Prospect, reason: SkipReason) {
    const ok = await runWrite(() => skipProspect(p, reason), 'skip the prospect');
    if (!ok) return;
    advanceFrom(p);
    notify(`Skipped ${p.name}`, { action: { label: 'Undo', onClick: () => runWrite(() => restoreProspect(p), 'restore it') } });
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    const { prospects: list, errors } = parseProspectImport(await file.text(), Date.now());
    const seen = new Set(prospects.map((p) => `${p.name}|${p.company ?? ''}`.toLowerCase()));
    const fresh = list.filter((p) => !seen.has(`${p.name}|${p.company ?? ''}`.toLowerCase()));
    if (fresh.length) await runWrite(() => importProspects(fresh), 'import the prospects');
    const dupes = list.length - fresh.length;
    notify(
      [
        `Imported ${fresh.length} ${fresh.length === 1 ? 'prospect' : 'prospects'}`,
        dupes > 0 && `${dupes} already here`,
        errors.length > 0 && `${errors.length} skipped (${errors[0]})`,
      ].filter(Boolean).join(' · ')
    );
    if (fileRef.current) fileRef.current.value = '';
  }

  // j/k or arrows move, t takes, a and s open their menus, / searches.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (t.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (document.querySelector('[role="menu"]') || (document.querySelector('[aria-modal="true"]') && wide)) return;
      const i = selected ? ordered.findIndex((x) => x.id === selected.id) : -1;
      if (e.key === 'j' || e.key === 'ArrowDown') {
        const n = ordered[Math.min(ordered.length - 1, i + 1)];
        if (n) { e.preventDefault(); setParam('p', n.id); }
      } else if (e.key === 'k' || e.key === 'ArrowUp') {
        const n = ordered[Math.max(0, i - 1)];
        if (n) { e.preventDefault(); setParam('p', n.id); }
      } else if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (selected?.status === 'new' && e.key === 't') {
        e.preventDefault();
        assign(selected, me);
      } else if (selected?.status === 'new' && (e.key === 'a' || e.key === 's')) {
        e.preventDefault();
        document.getElementById(e.key === 'a' ? 'engine-assign' : 'engine-skip')?.click();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const brief = selected && (
    <ProspectBrief
      p={selected}
      people={people}
      me={me}
      onAssign={(to) => assign(selected, to)}
      onSkip={(r) => skip(selected, r)}
      onRestore={() => runWrite(() => restoreProspect(selected), 'restore it')}
      onOpenLead={() => navigate(`/leads?lead=${selected.leadId}${selected.assigneeEmail === me.email ? '' : '&scope=team'}`)}
      onClose={wide ? undefined : () => setParam('p', null)}
    />
  );

  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className={`${shellPad} py-6`}>
        <div className="flex items-center justify-between gap-3 mb-3">
          <p className={`text-[13px] min-w-0 truncate ${faintText}`}>
            {loading
              ? 'Loading…'
              : prospects.length === 0
                ? 'Private to you'
                : [
                    `${counts.new} to review`,
                    aNew > 0 && `${aNew} A-tier`,
                    newest > 0 && `last found ${dayOf(newest) === today ? 'today' : dayTitle(dayOf(newest), today)}`,
                  ].filter(Boolean).join(' · ')}
          </p>
          <div className="flex items-center gap-1 flex-shrink-0">
            <button onClick={() => setAccessOpen(true)} className={btnGhostSm} title="Who can use the lead engine">
              <Lock size={14} />
              {granted.length === 0 ? 'Only you' : `You + ${granted.length}`}
            </button>
            <Menu
              label="Lead engine options"
              align="end"
              minWidth={220}
              items={[{ key: 'import', label: 'Import from file…', icon: <Upload size={16} />, onSelect: () => fileRef.current?.click() }]}
              trigger={(t) => (
                <button type="button" {...t} className={btnIcon} aria-label="More">
                  <MoreHorizontal size={18} />
                </button>
              )}
            />
            <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          </div>
        </div>

        <div className="border-b border-hairline dark:border-hairline-dark mb-3">
          <div className={`${workspaceTabList} h-11`} role="tablist" aria-label="Prospects">
            {PROSPECT_VIEWS.map((v) => (
              <button key={v.id} role="tab" aria-selected={view === v.id} onClick={() => setView(v.id)} className={workspaceTab(view === v.id)}>
                {v.label}
                <span className={`tabular-nums text-[11px] ${view === v.id ? '' : faintText}`}>{counts[v.id]}</span>
              </button>
            ))}
          </div>
        </div>

        {prospects.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 mb-3">
            <label className="relative w-full sm:flex-1 sm:max-w-sm">
              <Search size={16} className={`absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${faintText}`} aria-hidden="true" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, brokerage, city"
                aria-label="Search prospects"
                className={`${input} !min-h-8 h-8 [@media(hover:none)]:h-10 !pl-9 !rounded-full text-[13px]`}
              />
            </label>
            <div className={segmented} role="group" aria-label="Tier">
              {(['all', 'A', 'B', 'C'] as TierFilter[]).map((t) => (
                <button key={t} onClick={() => setTier(t)} aria-pressed={tier === t} className={segItem(tier === t)}>
                  {t === 'all' ? 'All' : t}
                  <span className="tabular-nums opacity-70">{tierCounts[t]}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {loading ? (
          <p className={`text-[13px] ${faintText}`}>Loading…</p>
        ) : ordered.length === 0 ? (
          <div className={emptyState}>
            <div className={`${card} w-12 h-12 flex items-center justify-center`}>
              <Radar size={20} className={faintText} />
            </div>
            {prospects.length === 0 ? (
              <>
                <p className={emptyTitle}>Nothing found yet</p>
                <p className={emptyBody}>
                  Scored realtors and loan officers land here, each with the gaps we found and a first line to send.
                  Until the engine runs on its own, import its file.
                </p>
                <button onClick={() => fileRef.current?.click()} className={`${btnPrimarySm} mt-2`}>
                  <Upload size={14} /> Import from file
                </button>
              </>
            ) : view === 'new' && !query && tier === 'all' ? (
              <>
                <p className={emptyTitle}>All reviewed</p>
                <p className={emptyBody}>Every prospect has been taken, handed over or skipped. New ones arrive with the next run.</p>
              </>
            ) : (
              <>
                <p className={emptyTitle}>None here</p>
                <p className={emptyBody}>Nothing in {PROSPECT_VIEWS.find((v) => v.id === view)!.label} matches.</p>
              </>
            )}
          </div>
        ) : (
          <div className="lg:grid lg:grid-cols-[minmax(320px,400px)_minmax(0,1fr)] lg:gap-5 lg:items-start">
            <div className="flex flex-col gap-3" aria-label="Prospects by day">
              {groups.map((g) => (
                <DayGroup key={g.day} title={dayTitle(g.day, today)} summary={`${g.items.length} ${VIEW_VERB[view]}`}>
                  {g.items.map((p) => (
                    <ProspectRow key={p.id} p={p} active={p.id === selected?.id} onOpen={() => setParam('p', p.id)} />
                  ))}
                </DayGroup>
              ))}
            </div>
            {wide && brief && (
              <div className={`${card} !bg-canvas dark:!bg-canvas-dark border border-hairline dark:border-hairline-dark sticky top-0 max-h-[calc(100dvh-140px)] overflow-y-auto`}>
                {brief}
              </div>
            )}
          </div>
        )}
      </div>

      {!wide && brief && (
        <div className={sheetOverlay} onClick={(e) => { if (e.target === e.currentTarget) setParam('p', null); }}>
          <div className={sheetPanel} role="dialog" aria-modal="true" aria-label={selected.name}>{brief}</div>
        </div>
      )}

      {accessOpen && (
        <AccessDialog
          users={users}
          me={currentUser}
          onClose={() => setAccessOpen(false)}
          onToggle={(u, on) => runWrite(() => updateUser(u.id, { leadEngine: on }), 'change access')}
        />
      )}
    </div>
  );
}

// ─── Row ─────────────────────────────────────────────────────────────────────

function ProspectRow({ p, active, onOpen }: { p: Prospect; active: boolean; onOpen: () => void }) {
  const sub =
    p.status === 'assigned'
      ? `To ${p.assigneeName ?? 'someone'}`
      : p.status === 'skipped'
        ? skipReasonLabel(p.skipReason)
        : p.whyNow || p.painPoints[0]?.text || prospectLine(p);
  return (
    <li>
      <button
        onClick={onOpen}
        aria-current={active ? 'true' : undefined}
        className={`w-full flex items-start gap-3 px-3 py-2 min-h-[52px] rounded-card text-left transition-colors ${focusRingInset} ${
          active ? 'bg-brand-soft/60 dark:bg-brand-softdark/60' : 'hover:bg-hover dark:hover:bg-hover-dark'
        }`}
      >
        <span className="mt-0.5"><TierBadge tier={p.tier} score={p.score} /></span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-1.5 min-w-0">
            <span className="text-[13px] font-medium text-ink dark:text-ink-dark truncate">{p.business || p.name}</span>
            <span className={`text-[12px] truncate ${faintText}`}>{[p.company, p.city].filter(Boolean).join(' · ')}</span>
          </span>
          <span className={`block text-[12px] truncate ${p.status === 'new' && p.whyNow ? bodyText : faintText}`}>{sub}</span>
        </span>
      </button>
    </li>
  );
}

// ─── Brief ───────────────────────────────────────────────────────────────────

interface BriefProps {
  p: Prospect;
  people: Person[];
  me: Person;
  onAssign: (to: Person) => void;
  onSkip: (r: SkipReason) => void;
  onRestore: () => void;
  onOpenLead: () => void;
  onClose?: () => void;
}

// Everything needed to decide in ten seconds, top to bottom: who they are, why
// now, what we found, what we'd sell, and the line to open with. The decision
// buttons stay pinned at the bottom.
function ProspectBrief({ p, people, me, onAssign, onSkip, onRestore, onOpenLead, onClose }: BriefProps) {
  const contacts = [
    p.email && { href: `mailto:${p.email}`, label: p.email, icon: <Mail size={13} />, self: true, title: p.emailSource && `From ${p.emailSource}` },
    p.phone && { href: telUrl(p.phone), label: p.phone, icon: <Phone size={13} />, self: true },
    p.website && { href: websiteUrl(p.website), label: 'Website', icon: <Globe size={13} /> },
    p.instagram && { href: profileUrl('instagram', p.instagram), label: 'Instagram', icon: <Instagram size={13} /> },
    p.facebook && { href: profileUrl('facebook', p.facebook), label: 'Facebook', icon: <Facebook size={13} /> },
    p.tiktok && { href: profileUrl('tiktok', p.tiktok), label: 'TikTok', icon: <Link2 size={13} /> },
    p.linkedin && { href: websiteUrl(p.linkedin), label: 'LinkedIn', icon: <Link2 size={13} /> },
    p.youtube && { href: websiteUrl(p.youtube), label: 'YouTube', icon: <Link2 size={13} /> },
    p.auditUrl && { href: p.auditUrl, label: 'Their audit', icon: <ExternalLink size={13} /> },
  ].filter(Boolean) as { href: string; label: string; icon: JSX.Element; self?: boolean; title?: string }[];

  return (
    <div className="flex flex-col min-h-full">
      <div className="p-5 pb-4 flex flex-col gap-4 flex-1">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className={`${heading} text-[16px] truncate`}>{p.business || p.name}</h2>
              <TierBadge tier={p.tier} score={p.score} />
            </div>
            <p className={`text-[12px] ${faintText}`}>
              {[p.business && p.name, prospectLine(p)].filter(Boolean).join(' · ')}
            </p>
            {p.stats && <p className={`text-[12px] mt-0.5 ${bodyText}`}>{p.stats}</p>}
          </div>
          {onClose && (
            <button onClick={onClose} className={btnIcon} aria-label="Close">
              <X size={18} />
            </button>
          )}
        </div>

        {contacts.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {contacts.map((c) => (
              <a
                key={c.label}
                href={c.href}
                title={c.title || undefined}
                target={c.self ? undefined : '_blank'}
                rel={c.self ? undefined : 'noopener noreferrer'}
                className={`${btnGhostSm} !h-7 !px-2.5 !text-[12px] max-w-full`}
              >
                {c.icon}
                <span className="truncate">{c.label}</span>
              </a>
            ))}
          </div>
        )}

        {p.whyNow && (
          <p className={`rounded-card bg-raised dark:bg-raised-dark px-3 py-2.5 text-[13px] ${bodyText}`}>
            <span className="font-semibold text-ink dark:text-ink-dark">Why now: </span>
            {p.whyNow}
          </p>
        )}

        {p.painPoints.length > 0 && (
          <section>
            <div className="flex items-baseline justify-between gap-2 mb-1.5">
              <p className={sectionLabel}>What we found</p>
              <span className={`text-[11px] ${faintText}`}>Our guesses; the call confirms them</span>
            </div>
            <ul className="flex flex-col gap-1.5">
              {p.painPoints.map((pp, i) => (
                <li key={i} className="flex items-start gap-2">
                  <HelpCircle size={16} className="mt-0.5 flex-shrink-0 text-ink-faint dark:text-ink-faintdark" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[13px] leading-snug text-ink dark:text-ink-dark">{pp.text}</p>
                    {(pp.service || pp.evidence) && (
                      <div className={`flex items-center gap-2 mt-1 text-[11px] ${faintText}`}>
                        {pp.service && <ServiceTag service={pp.service} />}
                        {pp.evidence && (
                          <a href={pp.evidence} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-0.5 hover:text-ink dark:hover:text-ink-dark rounded-chip ${focusRing}`}>
                            Proof <ExternalLink size={11} />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {p.offers.length > 0 && (
          <section>
            <p className={`${sectionLabel} mb-1.5`}>What we can offer</p>
            <div className="flex flex-wrap gap-1.5">
              {p.offers.map((s) => <ServiceTag key={s} service={s} />)}
            </div>
          </section>
        )}

        {p.opener && <OpenerBlock text={p.opener} />}

        {p.signals.length > 0 && (
          <p className={`text-[11px] ${faintText}`}>Signals: {p.signals.join(' · ')}</p>
        )}
      </div>

      {/* The decision, pinned to the bottom of the pane. */}
      <div className="sticky bottom-0 bg-canvas dark:bg-raised-dark border-t border-hairline dark:border-hairline-dark px-5 py-3 flex items-center gap-2 flex-wrap">
        {p.status === 'new' && (
          <>
            <button onClick={() => onAssign(me)} className={btnPrimarySm} title="Take it (T)">
              <Check size={14} /> Take it
            </button>
            <PersonMenu
              people={people.filter((x) => x.email !== me.email)}
              me={me.email}
              label={`Assign ${p.name} to`}
              onPick={onAssign}
              trigger={(t) => (
                <button type="button" id="engine-assign" {...t} className={btnGhostSm} title="Assign to someone (A)">
                  <UserPlus size={14} /> Assign <ChevronDown size={14} />
                </button>
              )}
            />
            <Menu
              label={`Skip ${p.name}`}
              minWidth={200}
              items={SKIP_REASONS.map((r) => ({ key: r.id, label: r.label, onSelect: () => onSkip(r.id) }))}
              trigger={(t) => (
                <button type="button" id="engine-skip" {...t} className={`${btnGhostSm} ml-auto`} title="Skip (S)">
                  <SkipNext size={14} /> Skip
                </button>
              )}
            />
          </>
        )}
        {p.status === 'assigned' && (
          <>
            <span className={`inline-flex items-center gap-1.5 text-[12px] ${bodyText}`}>
              <Initial name={p.assigneeName ?? '?'} />
              With {p.assigneeEmail === me.email ? 'you' : p.assigneeName}
              {p.handledBy && <span className={faintText}> · by {p.handledBy}</span>}
            </span>
            {p.leadId && (
              <button onClick={onOpenLead} className={`${btnGhostSm} ml-auto`}>
                Open lead <ArrowRight size={14} />
              </button>
            )}
          </>
        )}
        {p.status === 'skipped' && (
          <>
            <span className={`text-[12px] ${bodyText}`}>Skipped: {skipReasonLabel(p.skipReason)}</span>
            <button onClick={onRestore} className={`${btnGhostSm} ml-auto`}>
              <RotateCcw size={14} /> Back to review
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// ─── Access ──────────────────────────────────────────────────────────────────

function AccessDialog({
  users, me, onClose, onToggle,
}: {
  users: AppUser[];
  me: AppUser | null;
  onClose: () => void;
  onToggle: (u: AppUser, on: boolean) => void;
}) {
  const owner = canManageEngine(me);
  const team = users.filter((u) => u.role !== 'client' && u.email !== me?.email);
  return (
    <div className={sheetOverlay} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`${sheetPanel} sm:!max-w-md`} role="dialog" aria-modal="true" aria-labelledby="engine-access-title">
        <div className="flex items-start gap-3 p-5 pb-2">
          <div className="min-w-0 flex-1">
            <h2 id="engine-access-title" className={`${heading} text-[16px]`}>Who can use the lead engine</h2>
            <p className={`text-[12px] mt-0.5 ${faintText}`}>
              People you turn on see this page and can take or assign prospects. Leads you hand over show up on
              the Leads page either way.
            </p>
          </div>
          <button onClick={onClose} className={btnIcon} aria-label="Close"><X size={18} /></button>
        </div>
        <ul className="px-3 pb-4">
          <li className="flex items-center gap-3 px-2 h-12">
            <Initial name={me?.name ?? 'Me'} />
            <span className={`flex-1 text-[13px] ${bodyText}`}>{me?.name ?? 'You'}</span>
            <span className={`text-[12px] ${faintText}`}>{owner ? 'Owner' : 'Has access'}</span>
          </li>
          {!owner ? (
            <li className={`px-2 py-2 text-[12px] ${faintText}`}>Only the owner can change who has access.</li>
          ) : team.length === 0 ? (
            <li className={`px-2 py-2 text-[12px] ${faintText}`}>No teammates yet. Add them on the Team page.</li>
          ) : (
            team.map((u) => (
              <li key={u.id} className="flex items-center gap-3 px-2 h-12">
                <Initial name={u.name} />
                <span className={`flex-1 min-w-0 text-[13px] truncate ${bodyText}`}>{u.name}</span>
                <button
                  role="switch"
                  aria-checked={!!u.leadEngine}
                  aria-label={`Lead engine for ${u.name}`}
                  onClick={() => onToggle(u, !u.leadEngine)}
                  className={`relative w-10 h-6 rounded-full transition-colors ${focusRing} ${
                    u.leadEngine ? 'bg-brand' : 'bg-hover dark:bg-hover-dark'
                  }`}
                >
                  <span className={`absolute left-0 top-1 w-4 h-4 rounded-full bg-canvas dark:bg-ink-dark shadow transition-transform ${u.leadEngine ? 'translate-x-5' : 'translate-x-1'}`} />
                </button>
              </li>
            ))
          )}
        </ul>
        <div className="px-5 pb-5">
          <button onClick={onClose} className={`${btnPrimary} w-full`}>
            <Users size={15} /> Done
          </button>
        </div>
      </div>
    </div>
  );
}
