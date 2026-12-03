import { ReactNode } from 'react';
import { faintText, rowList } from '../../ui';

interface Props {
  /** "Today", "Yesterday", "Thu 29 Oct". */
  title: string;
  /** The quiet line on the right: "5 reached out · 2 to contact". */
  summary: string;
  children: ReactNode;
}

// One day of work in a low-contrast box: the raised fill on the white page is
// all that sets it apart, so a long list reads as days without adding lines or
// borders. Rows inside hover one step darker, the same as everywhere else.
export default function DayGroup({ title, summary, children }: Props) {
  return (
    <section className="rounded-card bg-raised dark:bg-raised-dark px-1 pb-1" aria-label={title}>
      <header className="flex items-baseline justify-between gap-3 px-3 pt-2.5 pb-1.5">
        <h3 className="text-[12px] font-semibold text-ink-soft dark:text-ink-softdark">{title}</h3>
        <span className={`text-[11px] tabular-nums truncate ${faintText}`}>{summary}</span>
      </header>
      <ul className={rowList}>{children}</ul>
    </section>
  );
}
