import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, History, ListChecks, Moon, Plus, Sun,
} from '../icons';
import { useAuth } from '../contexts/AuthContext';
import { CheckinOwner, useCheckins, useUsers } from '../store';
import { Checkin, CheckinTask } from '../types';
import { addDays, dayOf } from '../leads';
import {
  TeamMember, addTasks, carryOver, dayLabel, dayState, editTask, extras, planned,
  previousCheckin, progress, removeTask, shortDay, teamRoster, teamSummary, toggleTask,
} from '../checkins';
import { generateId, runWrite } from '../utils';
import { AddPoints, AutoSaveText, TaskRow } from '../components/tasks/TaskBits';
import {
  shellPad, heading, faintText, bodyText, card, btnIcon, btnGhostSm, btnPrimary, btnGhost,
  chip, segmented, segItem, sectionLabel, countChip, emptyState, emptyTitle, emptyBody, badge,
} from '../ui';

type View = 'me' | 'team';

// After 3 pm the page leans towards the night check-in.
const EVENING_HOUR = 15;

function time(ms: number) {
  return new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

// The team's daily check-in. In the morning brief each person's points go in
// (by them, or by whoever runs the brief, from the Team view). At night they
// tick what got done, add anything extra, note blockers and write tomorrow's
// plan, which becomes the next morning's starting list.
export default function TasksPage() {
  const { currentUser } = useAuth();
  const [params, setParams] = useSearchParams();
  const today = dayOf(Date.now());

  // A day change at midnight should move "Today" along with it.
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, []);

  const maxDay = addDays(today, 1);
  const rawDay = params.get('day');
  const day = rawDay && /^\d{4}-\d{2}-\d{2}$/.test(rawDay) && rawDay <= maxDay ? rawDay : today;
  const view: View = params.get('view') === 'team' ? 'team' : 'me';

  const isAdmin = currentUser?.role === 'admin';
  // Three weeks back covers a person's last check-in and the team roster.
  const fromDay = addDays(day < today ? day : today, -21);
  const { checkins, loading, changeTasks, setText, setClosed } = useCheckins(fromDay);
  const { users } = useUsers(isAdmin);

  const me: CheckinOwner | null = currentUser
    ? { id: currentUser.id, name: currentUser.name || currentUser.email }
    : null;

  const team = useMemo(
    () => teamRoster(checkins, users, day, currentUser?.id),
    [checkins, users, day, currentUser?.id]
  );
  const summary = teamSummary(team);

  function setParam(key: string, value: string | null) {
    setParams((p) => {
      const n = new URLSearchParams(p);
      if (value === null) n.delete(key);
      else n.set(key, value);
      return n;
    }, { replace: true });
  }

  const goDay = (d: string) => setParam('day', d === today ? null : d);

  if (!me) return null;

  const mine = checkins.find((c) => c.userId === me.id && c.day === day);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className={`${shellPad} py-6 pb-16`}>
        <div className="flex items-start gap-3 flex-wrap">
          <div className="min-w-0 flex-1">
            <h1 className={`${heading} text-[22px] leading-8 font-normal`}>Daily tasks</h1>
            <p className={`text-[13px] ${faintText}`}>
              {new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
            </p>
          </div>

          <div className="flex items-center gap-1">
            <button className={btnIcon} onClick={() => goDay(addDays(day, -1))} aria-label="Previous day">
              <ChevronLeft size={20} />
            </button>
            <button
              className={`${btnGhostSm} min-w-[104px]`}
              onClick={() => goDay(today)}
              title="Back to today"
            >
              {dayLabel(day, today)}
            </button>
            <button
              className={`${btnIcon} disabled:opacity-30 disabled:pointer-events-none`}
              onClick={() => goDay(addDays(day, 1))}
              disabled={day >= maxDay}
              aria-label="Next day"
            >
              <ChevronRight size={20} />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap mt-4">
          <div className={segmented} role="tablist" aria-label="Whose tasks">
            <button role="tab" aria-selected={view === 'me'} className={segItem(view === 'me')} onClick={() => setParam('view', null)}>
              My day
            </button>
            <button role="tab" aria-selected={view === 'team'} className={segItem(view === 'team')} onClick={() => setParam('view', 'team')}>
              Team
              {summary.people > 0 && (
                <span className="tabular-nums opacity-80">{summary.planned}/{summary.people}</span>
              )}
            </button>
          </div>
          {view === 'team' && !loading && summary.people > 0 && (
            <p className={`text-[12px] ${faintText}`}>
              {summary.planned} planned · {summary.closed} closed the day
              {summary.blocked > 0 && (
                <span className="text-warning-text dark:text-warning-textdark font-medium"> · {summary.blocked} blocked</span>
              )}
            </p>
          )}
        </div>

        {loading ? (
          <div className={`${card} mt-4 h-48 animate-pulse`} />
        ) : view === 'me' ? (
          <MyDay
            day={day}
            today={today}
            me={me}
            checkin={mine}
            previous={previousCheckin(checkins, me.id, day)}
            changeTasks={changeTasks}
            setText={setText}
            setClosed={setClosed}
          />
        ) : team.length === 0 ? (
          <div className={emptyState}>
            <ListChecks size={28} className={faintText} />
            <p className={emptyTitle}>No one has checked in yet</p>
            <p className={emptyBody}>
              Everyone shows up here once they add their first points. Start with your own on My day.
            </p>
          </div>
        ) : (
          // Columns rather than a grid: cards differ a lot in height, and a
          // grid row is as tall as its tallest card.
          <div className="columns-1 md:columns-2 min-[1400px]:columns-3 gap-4 mt-4">
            {team.map((m) => (
              <PersonCard
                key={m.userId}
                member={m}
                day={day}
                me={me}
                onOpenMine={() => setParam('view', null)}
                changeTasks={changeTasks}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

type Actions = ReturnType<typeof useCheckins>;

// ─── My day ──────────────────────────────────────────────────────────────────

interface MyDayProps {
  day: string;
  today: string;
  me: CheckinOwner;
  checkin?: Checkin;
  previous?: Checkin;
  changeTasks: Actions['changeTasks'];
  setText: Actions['setText'];
  setClosed: Actions['setClosed'];
}

function MyDay({ day, today, me, checkin, previous, changeTasks, setText, setClosed }: MyDayProps) {
  const [dismissed, setDismissed] = useState<string | null>(null);
  const plan = planned(checkin);
  const extra = extras(checkin);
  const p = progress(checkin);
  const closed = dayState(checkin) === 'closed';
  const suggestions = carryOver(previous, checkin);
  const evening = day < today || (day === today && new Date().getHours() >= EVENING_HOUR);

  const tasks = (change: (t: CheckinTask[]) => CheckinTask[], what: string) =>
    runWrite(() => changeTasks(day, me, change), what);

  const add = (texts: string[], extraDone = false) =>
    tasks((t) => addTasks(t, texts, { makeId: generateId, extra: extraDone }), 'add the point');

  const showCarry = suggestions.length > 0 && !closed && dismissed !== `${day}:${previous?.day}`;

  return (
    <div className="mt-4 grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-4 items-start">
      <div className="flex flex-col gap-4 min-w-0">
        {/* Where the day stands, in one line: morning asks for the plan,
            evening for the check-in. */}
        <div className={`flex items-center gap-2 text-[13px] ${bodyText}`}>
          {closed ? (
            <CheckCircle2 size={18} className="text-success-text dark:text-success-textdark" />
          ) : evening ? (
            <Moon size={18} className={faintText} />
          ) : (
            <Sun size={18} className={faintText} />
          )}
          {closed
            ? `Day closed at ${time(checkin!.closedAt!)}. ${p.done} of ${p.planned} done${p.extras ? `, ${p.extras} extra` : ''}.`
            : evening
              ? 'Tick what got done, add anything extra, then note blockers and tomorrow.'
              : 'Add the points you are taking on today, one per line or paste a list.'}
        </div>

        {showCarry && (
          <section className={`${card} p-4`} aria-label="From your last plan">
            <div className="flex items-center gap-2 mb-2">
              <History size={18} className={faintText} />
              <h2 className={`${sectionLabel} flex-1`}>
                From your plan on {shortDay(previous!.day)}
              </h2>
              <button className={btnGhostSm} onClick={() => setDismissed(`${day}:${previous?.day}`)}>Hide</button>
              <button className={btnGhostSm} onClick={() => add(suggestions)}>
                <Plus size={16} /> Add all
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button key={s} className={chip(false)} onClick={() => add([s])} title="Add to today">
                  <Plus size={14} />
                  {s}
                </button>
              ))}
            </div>
          </section>
        )}

        <section className={`${card} p-4`}>
          <div className="flex items-center gap-2 mb-1">
            <h2 className={`${heading} text-[15px] flex-1`}>
              {day === today ? "Today's plan" : `Plan for ${dayLabel(day, today).toLowerCase() === 'tomorrow' ? 'tomorrow' : shortDay(day)}`}
            </h2>
            {p.planned > 0 && (
              <span className={countChip}>{p.done}/{p.planned} done</span>
            )}
          </div>
          {p.planned > 0 && <ProgressBar done={p.done} total={p.planned} />}
          <ul className="mt-2">
            {plan.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                canToggle
                ownerName={me.name}
                onToggle={() => tasks((all) => toggleTask(all, t.id), 'tick the point')}
                onEdit={(text) => tasks((all) => editTask(all, t.id, text), 'edit the point')}
                onRemove={() => tasks((all) => removeTask(all, t.id), 'remove the point')}
              />
            ))}
          </ul>
          <AddPoints placeholder="Add a point" onAdd={(texts) => add(texts)} />
        </section>

        <section className={`${card} p-4`}>
          <h2 className={`${heading} text-[15px]`}>Done on top</h2>
          <p className={`text-[12px] mb-1 ${faintText}`}>Anything you did that was not on the plan.</p>
          <ul>
            {extra.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                canToggle
                ownerName={me.name}
                onToggle={() => tasks((all) => toggleTask(all, t.id), 'tick the point')}
                onEdit={(text) => tasks((all) => editTask(all, t.id, text), 'edit the point')}
                onRemove={() => tasks((all) => removeTask(all, t.id), 'remove the point')}
              />
            ))}
          </ul>
          <AddPoints placeholder="Add something extra you did" onAdd={(texts) => add(texts, true)} />
        </section>
      </div>

      <div className="flex flex-col gap-4 min-w-0">
        <section className={`${card} p-4`}>
          <h2 className={`${heading} text-[15px] flex items-center gap-2`}>
            <AlertTriangle size={18} className="text-warning-text dark:text-warning-textdark" />
            Blockers
          </h2>
          <p className={`text-[12px] mb-2 ${faintText}`}>Waiting on a client, missing files, need a decision.</p>
          <AutoSaveText
            key={`b-${day}`}
            label="Blockers"
            value={checkin?.blockers ?? ''}
            placeholder="Nothing blocking? Leave it empty."
            onSave={(v) => runWrite(() => setText(day, me, 'blockers', v), 'save blockers')}
          />
        </section>

        <section className={`${card} p-4`}>
          <h2 className={`${heading} text-[15px]`}>Plan for tomorrow</h2>
          <p className={`text-[12px] mb-2 ${faintText}`}>One point per line. Tomorrow's list starts from these.</p>
          <AutoSaveText
            key={`t-${day}`}
            label="Plan for tomorrow"
            rows={4}
            value={checkin?.tomorrow ?? ''}
            placeholder={'Finish the Everest reel\nCaptions for Shopit'}
            onSave={(v) => runWrite(() => setText(day, me, 'tomorrow', v), 'save tomorrow\'s plan')}
          />
        </section>

        {closed ? (
          <div className="flex items-center gap-3 px-1">
            <span className={`text-[13px] ${bodyText} flex-1`}>Closed at {time(checkin!.closedAt!)}. You can still edit.</span>
            <button className={btnGhost} onClick={() => runWrite(() => setClosed(day, me, false), 'reopen the day')}>
              Reopen
            </button>
          </div>
        ) : (
          <button
            className={`${btnPrimary} w-full`}
            disabled={!checkin}
            onClick={() => runWrite(() => setClosed(day, me, true), 'close the day')}
          >
            <Moon size={18} />
            Close the day
          </button>
        )}
      </div>
    </div>
  );
}

function ProgressBar({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div
      className="h-1.5 rounded-full bg-hover dark:bg-hover-dark overflow-hidden"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-label={`${done} of ${total} done`}
    >
      <div className="h-full rounded-full bg-success transition-[width] duration-300" style={{ width: `${pct}%` }} />
    </div>
  );
}

// ─── Team ────────────────────────────────────────────────────────────────────

interface PersonProps {
  member: TeamMember;
  day: string;
  me: CheckinOwner;
  onOpenMine: () => void;
  changeTasks: Actions['changeTasks'];
}

// One person's day, as the morning brief and the evening read it. Anyone on
// the team can add or fix a point here (that is how the brief gets typed in),
// but only the person ticks their own.
function PersonCard({ member, day, me, onOpenMine, changeTasks }: PersonProps) {
  const c = member.checkin;
  const state = dayState(c);
  const p = progress(c);
  const isMe = member.userId === me.id;
  const owner: CheckinOwner = { id: member.userId, name: member.name };
  const first = member.name.split(/\s+/)[0];

  const tasks = (change: (t: CheckinTask[]) => CheckinTask[], what: string) =>
    runWrite(() => changeTasks(day, owner, change), what);

  return (
    <section className={`${card} p-4 flex flex-col gap-2 break-inside-avoid mb-4`} aria-label={member.name}>
      <div className="flex items-center gap-3">
        <span
          className="flex-shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-full bg-brand-soft dark:bg-brand-softdark text-brand-on dark:text-brand-ondark text-[14px] font-semibold"
          aria-hidden="true"
        >
          {member.name.trim().charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className={`${heading} text-[15px] truncate`}>
            {member.name}
            {isMe && <span className={`ml-1.5 text-[12px] font-normal ${faintText}`}>you</span>}
          </h2>
          <p className={`text-[12px] ${faintText}`}>
            {state === 'none'
              ? 'No plan yet'
              : `${p.done} of ${p.planned} done${p.extras ? ` · ${p.extras} extra` : ''}`}
          </p>
        </div>
        {state === 'closed' ? (
          <span className={`${badge} bg-success-soft dark:bg-success-softdark text-success-text dark:text-success-textdark`}>
            Closed {time(c!.closedAt!)}
          </span>
        ) : state === 'planned' ? (
          <span className={`${badge} bg-info-soft dark:bg-info-softdark text-info-text dark:text-info-textdark`}>
            In progress
          </span>
        ) : null}
      </div>

      {p.planned > 0 && <ProgressBar done={p.done} total={p.planned} />}

      <ul>
        {planned(c).map((t) => (
          <TaskRow
            key={t.id}
            task={t}
            canToggle={isMe}
            ownerName={member.name}
            onToggle={() => tasks((all) => toggleTask(all, t.id), 'tick the point')}
            onEdit={(text) => tasks((all) => editTask(all, t.id, text), 'edit the point')}
            onRemove={() => tasks((all) => removeTask(all, t.id), 'remove the point')}
          />
        ))}
      </ul>
      <AddPoints
        placeholder={isMe ? 'Add a point' : `Add a point for ${first}`}
        onAdd={(texts) =>
          tasks(
            (all) => addTasks(all, texts, { makeId: generateId, by: isMe ? undefined : me.name }),
            'add the point'
          )
        }
      />

      {extras(c).length > 0 && (
        <div className="mt-1">
          <h3 className={sectionLabel}>Done on top</h3>
          <ul className={`mt-1 text-[13px] ${bodyText} space-y-0.5`}>
            {extras(c).map((t) => (
              <li key={t.id} className="flex gap-2">
                <Plus size={16} className="mt-0.5 text-success-text dark:text-success-textdark" />
                <span className="min-w-0 break-words">{t.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {c?.blockers?.trim() && (
        <div className="mt-1 rounded-tile p-3 bg-warning-soft dark:bg-warning-softdark">
          <h3 className="text-[12px] font-semibold text-warning-text dark:text-warning-textdark flex items-center gap-1.5">
            <AlertTriangle size={16} /> Blocked
          </h3>
          <p className="mt-1 text-[13px] leading-5 whitespace-pre-wrap text-ink dark:text-ink-dark">{c.blockers}</p>
        </div>
      )}

      {c?.tomorrow?.trim() && (
        <div className="mt-1">
          <h3 className={sectionLabel}>Tomorrow</h3>
          <p className={`mt-1 text-[13px] leading-5 whitespace-pre-wrap ${bodyText}`}>{c.tomorrow}</p>
        </div>
      )}

      {isMe && (
        <button className={`${btnGhostSm} self-start mt-1`} onClick={onOpenMine}>
          Open my day
        </button>
      )}
    </section>
  );
}
