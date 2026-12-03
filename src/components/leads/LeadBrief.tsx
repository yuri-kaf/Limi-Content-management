import { FormEvent, useState } from 'react';
import { HelpCircle, CheckCircle, XCircle, ExternalLink, Plus, Check, Trash2 } from '../../icons';
import { Lead, Offer, PainPoint, PainState } from '../../types';
import { PAIN_STATES, SERVICES, nextOfferState, serviceLabel, setOffer } from '../../leadEngine';
import { generateId } from '../../utils';
import Menu, { type MenuEntry } from '../m3/Menu';
import { OpenerBlock, ServiceTag, TierBadge } from './EngineBits';
import { bodyText, faintText, focusRing, input, sectionLabel, btnIcon } from '../../ui';

interface Props {
  lead: Lead;
  /** My name, stamped on what I confirm or add. */
  myName: string;
  onBrief: (patch: { painPoints?: PainPoint[]; offers?: Offer[] }, log?: string) => Promise<unknown>;
}

const STATE_ICON: Record<PainState, JSX.Element> = {
  guess: <HelpCircle size={18} className="text-ink-faint dark:text-ink-faintdark" />,
  confirmed: <CheckCircle size={18} className="text-success-text dark:text-success-textdark" />,
  wrong: <XCircle size={18} className="text-ink-faint dark:text-ink-faintdark" />,
};

const quote = (t: string) => `"${t.length > 60 ? `${t.slice(0, 57)}…` : t}"`;

// What we think hurts and what we can do about it. The engine's findings come
// in as guesses; the call turns each into Confirmed or Not true, and anything
// new they say is added as confirmed. The two are never mixed up: a guess
// always shows its question mark.
export default function LeadBrief({ lead, myName, onBrief }: Props) {
  const points = lead.painPoints ?? [];
  const offers = lead.offers ?? [];
  const [draft, setDraft] = useState('');
  const confirmed = points.filter((p) => p.state === 'confirmed').length;
  const guesses = points.filter((p) => p.state === 'guess').length;

  function setState(p: PainPoint, state: PainState) {
    if (p.state === state) return;
    const next = points.map((x) => (x.id === p.id ? { ...x, state, by: myName } : x));
    const verb = state === 'confirmed' ? 'confirmed' : state === 'wrong' ? 'ruled out' : 'set back to a guess';
    onBrief({ painPoints: next }, `${verb} a pain point: ${quote(p.text)}`);
  }

  function remove(p: PainPoint) {
    onBrief({ painPoints: points.filter((x) => x.id !== p.id) }, `removed a pain point: ${quote(p.text)}`);
  }

  function add(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const point: PainPoint = { id: generateId(), text, state: 'confirmed', by: myName };
    onBrief({ painPoints: [...points, point] }, `added a pain point they told us: ${quote(text)}`);
    setDraft('');
  }

  function cycleOffer(o: Offer | undefined, service: Offer['service']) {
    const state = nextOfferState(o?.state);
    const log = state === 'interested' ? `marked them interested in ${serviceLabel(service)}` : undefined;
    onBrief({ offers: setOffer(offers, service, state) }, log);
  }

  return (
    <div className="flex flex-col gap-5">
      {lead.engine && (
        <div className="rounded-card bg-raised dark:bg-raised-dark p-3 flex flex-col gap-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <TierBadge tier={lead.engine.tier} score={lead.engine.score} />
            <span className={`text-[12px] ${faintText}`}>Found by the lead engine</span>
            {lead.engine.auditUrl && (
              <a
                href={lead.engine.auditUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`ml-auto inline-flex items-center gap-1 text-[12px] font-medium text-ink-soft dark:text-ink-softdark hover:text-ink dark:hover:text-ink-dark rounded-chip ${focusRing}`}
              >
                Their audit <ExternalLink size={12} />
              </a>
            )}
          </div>
          {lead.engine.whyNow && (
            <p className={`text-[13px] ${bodyText}`}>
              <span className="font-semibold text-ink dark:text-ink-dark">Why now: </span>
              {lead.engine.whyNow}
            </p>
          )}
        </div>
      )}

      <section>
        <div className="flex items-baseline justify-between gap-2 mb-1.5">
          <p className={sectionLabel}>Pain points</p>
          {points.length > 0 && (
            <span className={`text-[11px] tabular-nums ${faintText}`}>
              {[confirmed > 0 && `${confirmed} confirmed`, guesses > 0 && `${guesses} to check on the call`].filter(Boolean).join(' · ')}
            </span>
          )}
        </div>
        {points.length > 0 && (
          <ul className="flex flex-col gap-0.5 mb-2">
            {points.map((p) => {
              const items: MenuEntry[] = [
                ...PAIN_STATES.map((s) => ({
                  key: s.id,
                  label: s.label,
                  icon: STATE_ICON[s.id],
                  trailing: <span className={`text-[11px] ${faintText}`}>{s.hint}</span>,
                  checked: p.state === s.id,
                  onSelect: () => setState(p, s.id),
                })),
                'divider',
                { key: 'remove', label: 'Remove', icon: <Trash2 size={16} />, danger: true, onSelect: () => remove(p) },
              ];
              return (
                <li key={p.id} className="flex items-start gap-1.5 rounded-tile px-1 py-1 hover:bg-raised dark:hover:bg-raised-dark">
                  <Menu
                    label={`Is this true? ${p.text}`}
                    minWidth={320}
                    items={items}
                    trigger={(t) => (
                      <button
                        type="button"
                        {...t}
                        className={`${btnIcon} !w-7 !h-7 flex-shrink-0`}
                        aria-label={`${PAIN_STATES.find((s) => s.id === p.state)!.label}: ${p.text}. Change`}
                        title={PAIN_STATES.find((s) => s.id === p.state)!.hint}
                      >
                        {STATE_ICON[p.state]}
                      </button>
                    )}
                  />
                  <div className="min-w-0 flex-1 pt-1">
                    <p
                      className={`text-[13px] leading-snug ${
                        p.state === 'wrong' ? 'line-through text-ink-faint dark:text-ink-faintdark' : 'text-ink dark:text-ink-dark'
                      }`}
                    >
                      {p.text}
                    </p>
                    {(p.service || p.evidence || (p.by && p.state !== 'guess')) && (
                      <div className={`flex items-center gap-2 flex-wrap mt-1 text-[11px] ${faintText}`}>
                        {p.service && <ServiceTag service={p.service} />}
                        {p.evidence && (
                          <a
                            href={p.evidence}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex items-center gap-0.5 hover:text-ink dark:hover:text-ink-dark rounded-chip ${focusRing}`}
                          >
                            Proof <ExternalLink size={11} />
                          </a>
                        )}
                        {p.by && p.state !== 'guess' && <span>{p.state === 'confirmed' ? 'Confirmed by' : 'Ruled out by'} {p.by}</span>}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <form onSubmit={add} className="relative">
          <Plus size={15} className={`absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${faintText}`} aria-hidden="true" />
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={points.length ? 'Add what they told you' : 'What is hurting their business?'}
            aria-label="Add a pain point they told you"
            className={`${input} !min-h-9 h-9 !pl-9 text-[13px]`}
          />
        </form>
      </section>

      <section>
        <p className={`${sectionLabel} mb-1.5`}>Services</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Services for this lead">
          {SERVICES.map((s) => {
            const o = offers.find((x) => x.service === s.id);
            const cls =
              o?.state === 'interested'
                ? 'bg-brand-soft dark:bg-brand-softdark text-brand-on dark:text-brand-ondark border-transparent'
                : o?.state === 'suggested'
                  ? 'border-ink-faint/60 dark:border-ink-faintdark/60 text-ink dark:text-ink-dark'
                  : 'border-dashed border-hairline dark:border-hairline-dark text-ink-faint dark:text-ink-faintdark';
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => cycleOffer(o, s.id)}
                aria-pressed={!!o}
                aria-label={`${s.label}: ${o ? (o.state === 'interested' ? 'interested' : 'suggested') : 'not offered'}. Change`}
                className={`inline-flex items-center gap-1 h-7 [@media(hover:none)]:h-9 px-2.5 rounded-full border text-[12px] font-medium transition-colors hover:bg-raised dark:hover:bg-raised-dark ${cls} ${focusRing}`}
              >
                {o?.state === 'interested' && <Check size={13} />}
                {s.label}
              </button>
            );
          })}
        </div>
        <p className={`text-[11px] mt-1.5 ${faintText}`}>Tap once for what we suggest, twice when they're interested.</p>
      </section>

      {lead.engine?.opener && <OpenerBlock text={lead.engine.opener} />}
    </div>
  );
}
