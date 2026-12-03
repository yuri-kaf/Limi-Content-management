import { ReactNode } from 'react';
import { Copy, Check } from '../../icons';
import { EngineTier, ServiceId } from '../../types';
import { serviceLabel } from '../../leadEngine';
import { useFeedback } from '../m3/Feedback';
import Menu, { type MenuEntry } from '../m3/Menu';
import { btnGhostSm, faintText, inset, bodyText, sectionLabel } from '../../ui';

// A tier is read before anything else on a row, so only A carries colour; B
// and C differ by weight, not by a second and third hue.
const TIER_CLASS: Record<EngineTier, string> = {
  A: 'bg-brand-soft dark:bg-brand-softdark text-brand-on dark:text-brand-ondark',
  B: 'bg-hover dark:bg-hover-dark text-ink dark:text-ink-dark',
  C: 'bg-raised dark:bg-raised-dark text-ink-faint dark:text-ink-faintdark',
};

export function TierBadge({ tier, score }: { tier: EngineTier; score?: number }) {
  return (
    <span
      className={`inline-flex items-center gap-1 h-[22px] px-2 rounded-tile text-[11px] font-semibold tabular-nums whitespace-nowrap ${TIER_CLASS[tier]}`}
      title={score !== undefined ? `Tier ${tier}, score ${score} of 100` : `Tier ${tier}`}
    >
      {tier}
      {score !== undefined && <span className="font-medium opacity-80">{score}</span>}
    </span>
  );
}

export function ServiceTag({ service }: { service: ServiceId }) {
  return (
    <span className="inline-flex items-center h-5 px-1.5 rounded-chip bg-hover dark:bg-hover-dark text-[11px] font-medium text-ink-soft dark:text-ink-softdark whitespace-nowrap">
      {serviceLabel(service)}
    </span>
  );
}

/** The drafted first message, with one tap to copy it. */
export function OpenerBlock({ text }: { text: string }) {
  const { notify } = useFeedback();
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      notify('Opening line copied');
    } catch {
      notify('Could not copy. Select the text instead.');
    }
  }
  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <p className={sectionLabel}>Opening line</p>
        <button onClick={copy} className={`${btnGhostSm} !h-7 !px-2.5 !text-[12px]`}>
          <Copy size={13} /> Copy
        </button>
      </div>
      <p className={`${inset} p-3 text-[13px] leading-relaxed whitespace-pre-wrap select-text ${bodyText}`}>{text}</p>
    </div>
  );
}

type Person = { email: string; name: string };

/** Pick a teammate: assign from the engine, or hand a lead over. */
export function PersonMenu({
  people, current, me, label, onPick, trigger,
}: {
  people: Person[];
  current?: string;
  me?: string;
  label: string;
  onPick: (p: Person) => void;
  trigger: Parameters<typeof Menu>[0]['trigger'];
}) {
  const items: MenuEntry[] = people.map((p) => ({
    key: p.email,
    label: p.email === me ? `${p.name} (me)` : p.name,
    checked: p.email === current,
    icon: p.email === current ? <Check size={16} /> : <Initial name={p.name} />,
    onSelect: () => onPick(p),
  }));
  return <Menu label={label} minWidth={200} items={items} trigger={trigger} />;
}

export function Initial({ name }: { name: string }): ReactNode {
  return (
    <span className="w-5 h-5 rounded-full bg-hover dark:bg-hover-dark flex items-center justify-center text-[10px] font-semibold text-ink-soft dark:text-ink-softdark">
      {(name.trim()[0] ?? '?').toUpperCase()}
    </span>
  );
}

export function EngineEmptyNote({ children }: { children: ReactNode }) {
  return <p className={`text-[12px] ${faintText}`}>{children}</p>;
}
