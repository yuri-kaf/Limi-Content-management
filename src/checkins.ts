import { AppUser, Checkin, CheckinTask } from './types.js';
import { addDays } from './leads.js';

// The daily check-in: the points each person takes on at the morning brief,
// ticked off at night, plus what they did on top, what is blocking them and
// what they mean to do tomorrow. One document per person per day.

/** One person's day: a fixed ID, so two devices never make two documents. */
export function checkinId(day: string, userId: string): string {
  return `${day}_${userId}`;
}

// A pasted list comes in every shape: "- a", "• b", "1. c", "2) d", "[ ] e".
const BULLET = /^\s*(?:[-*•·–—>]+|\d{1,2}[.)]|\[[ xX✓]?\])\s*/;

/**
 * Turns typed or pasted text into points: one per line, bullets and
 * numbering stripped, blanks and repeats dropped.
 */
export function splitPoints(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const point = raw.replace(BULLET, '').replace(/\s+/g, ' ').trim();
    const key = point.toLowerCase();
    if (!point || seen.has(key)) continue;
    seen.add(key);
    out.push(point);
  }
  return out;
}

export function addTasks(
  tasks: CheckinTask[],
  texts: string[],
  opts: { extra?: boolean; by?: string; makeId: () => string }
): CheckinTask[] {
  const added = texts.map((text) => {
    const task: CheckinTask = { id: opts.makeId(), text, done: !!opts.extra };
    if (opts.extra) task.extra = true;
    if (opts.by) task.addedBy = opts.by;
    return task;
  });
  return [...tasks, ...added];
}

export function toggleTask(tasks: CheckinTask[], id: string): CheckinTask[] {
  return tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
}

export function editTask(tasks: CheckinTask[], id: string, text: string): CheckinTask[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return removeTask(tasks, id);
  return tasks.map((t) => (t.id === id ? { ...t, text: clean } : t));
}

export function removeTask(tasks: CheckinTask[], id: string): CheckinTask[] {
  return tasks.filter((t) => t.id !== id);
}

export const planned = (c: Checkin | undefined) => (c?.tasks ?? []).filter((t) => !t.extra);
export const extras = (c: Checkin | undefined) => (c?.tasks ?? []).filter((t) => t.extra);

export interface DayProgress {
  planned: number;
  done: number;
  extras: number;
}

export function progress(c: Checkin | undefined): DayProgress {
  const p = planned(c);
  return { planned: p.length, done: p.filter((t) => t.done).length, extras: extras(c).length };
}

/** none: nothing written yet; planned: points are in; closed: the night check-in is done. */
export type DayState = 'none' | 'planned' | 'closed';

export function dayState(c: Checkin | undefined): DayState {
  if (!c) return 'none';
  if (c.closedAt) return 'closed';
  return (c.tasks ?? []).length > 0 || !!c.blockers?.trim() || !!c.tomorrow?.trim() ? 'planned' : 'none';
}

/**
 * The person's last check-in before `day`, whichever day that was: after a
 * Saturday off, Sunday's plan should come from Friday.
 */
export function previousCheckin(checkins: Checkin[], userId: string, day: string): Checkin | undefined {
  let best: Checkin | undefined;
  for (const c of checkins) {
    if (c.userId !== userId || c.day >= day) continue;
    if (!best || c.day > best.day) best = c;
  }
  return best;
}

/**
 * What to start the day from: the plan written for it last night, then any
 * planned point left unticked. Points already on today's list are left out.
 */
export function carryOver(prev: Checkin | undefined, current: Checkin | undefined): string[] {
  if (!prev) return [];
  const have = new Set((current?.tasks ?? []).map((t) => t.text.toLowerCase()));
  const candidates = [
    ...splitPoints(prev.tomorrow ?? ''),
    ...planned(prev).filter((t) => !t.done).map((t) => t.text),
  ];
  const out: string[] = [];
  for (const text of candidates) {
    const key = text.toLowerCase();
    if (have.has(key)) continue;
    have.add(key);
    out.push(text);
  }
  return out;
}

export interface TeamMember {
  userId: string;
  name: string;
  checkin?: Checkin;
}

/**
 * Who belongs on the team view for a day. An admin has the full user list, so
 * whoever has not checked in shows as a gap; anyone else sees the people who
 * have checked in recently, which is the same team in practice. Clients never
 * appear. You come first, then whoever has written something for the day,
 * then the rest, each group by name.
 */
export function teamRoster(
  checkins: Checkin[],
  users: AppUser[],
  day: string,
  meId?: string
): TeamMember[] {
  const byUser = new Map<string, TeamMember>();
  for (const u of users) {
    if (u.role === 'client') continue;
    byUser.set(u.id, { userId: u.id, name: u.name || u.email });
  }
  // Newest first, so a renamed person shows under their latest name.
  const sorted = [...checkins].sort((a, b) => b.day.localeCompare(a.day));
  for (const c of sorted) {
    const member = byUser.get(c.userId) ?? { userId: c.userId, name: c.userName };
    if (c.day === day) member.checkin = c;
    byUser.set(c.userId, member);
  }
  const rank = (m: TeamMember) => (m.userId === meId ? 0 : dayState(m.checkin) === 'none' ? 2 : 1);
  return [...byUser.values()].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

export interface TeamSummary {
  people: number;
  planned: number;
  closed: number;
  blocked: number;
}

export function teamSummary(team: TeamMember[]): TeamSummary {
  let planned = 0;
  let closed = 0;
  let blocked = 0;
  for (const m of team) {
    const state = dayState(m.checkin);
    if (state !== 'none') planned += 1;
    if (state === 'closed') closed += 1;
    if (m.checkin?.blockers?.trim()) blocked += 1;
  }
  return { people: team.length, planned, closed, blocked };
}

/** "Today", "Yesterday", "Tomorrow", else "Fri 28 Nov". */
export function dayLabel(day: string, today: string): string {
  if (day === today) return 'Today';
  if (day === addDays(today, -1)) return 'Yesterday';
  if (day === addDays(today, 1)) return 'Tomorrow';
  return shortDay(day);
}

export function shortDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12).toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short',
  });
}
