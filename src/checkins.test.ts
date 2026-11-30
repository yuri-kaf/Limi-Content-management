import { describe, it, expect } from 'vitest';
import {
  addTasks, carryOver, checkinId, dayLabel, dayState, editTask, previousCheckin, progress,
  removeTask, splitPoints, teamRoster, teamSummary, toggleTask,
} from './checkins';
import { AppUser, Checkin, CheckinTask } from './types';

let n = 0;
const makeId = () => `t${++n}`;

function checkin(over: Partial<Checkin> & Pick<Checkin, 'day' | 'userId'>): Checkin {
  return {
    id: checkinId(over.day, over.userId),
    userName: over.userId.toUpperCase(),
    tasks: [],
    blockers: '',
    tomorrow: '',
    createdAt: 1,
    updatedAt: 1,
    ...over,
  };
}

const task = (text: string, done = false, extra = false): CheckinTask =>
  ({ id: text, text, done, ...(extra ? { extra: true } : {}) });

describe('splitPoints', () => {
  it('splits lines and strips every common bullet', () => {
    expect(splitPoints('- edit reel\n• call Roshan\n1. post carousel\n2) caption\n[ ] thumbnail\n* fix logo'))
      .toEqual(['edit reel', 'call Roshan', 'post carousel', 'caption', 'thumbnail', 'fix logo']);
  });

  it('drops blanks and repeats, keeps the first spelling', () => {
    expect(splitPoints('Edit reel\n\n  edit   REEL \nshoot')).toEqual(['Edit reel', 'shoot']);
  });

  it('keeps a number that is part of the point', () => {
    expect(splitPoints('3 reels for Everest')).toEqual(['3 reels for Everest']);
  });
});

describe('task edits', () => {
  it('adds planned points undone and extras done', () => {
    const plan = addTasks([], ['a'], { makeId });
    expect(plan[0]).toMatchObject({ text: 'a', done: false });
    expect(plan[0].extra).toBeUndefined();
    const more = addTasks(plan, ['b'], { makeId, extra: true, by: 'Ashim' });
    expect(more[1]).toMatchObject({ text: 'b', done: true, extra: true, addedBy: 'Ashim' });
  });

  it('toggles, edits and removes by id', () => {
    const tasks = [task('a'), task('b')];
    expect(toggleTask(tasks, 'a')[0].done).toBe(true);
    expect(editTask(tasks, 'b', '  new   text ')[1].text).toBe('new text');
    expect(editTask(tasks, 'b', '   ')).toHaveLength(1);
    expect(removeTask(tasks, 'a').map((t) => t.id)).toEqual(['b']);
  });
});

describe('progress and state', () => {
  it('counts planned points apart from extras', () => {
    const c = checkin({ day: '2026-11-30', userId: 'u', tasks: [task('a', true), task('b'), task('x', true, true)] });
    expect(progress(c)).toEqual({ planned: 2, done: 1, extras: 1 });
  });

  it('reads the day state', () => {
    expect(dayState(undefined)).toBe('none');
    expect(dayState(checkin({ day: 'd', userId: 'u' }))).toBe('none');
    expect(dayState(checkin({ day: 'd', userId: 'u', tasks: [task('a')] }))).toBe('planned');
    expect(dayState(checkin({ day: 'd', userId: 'u', blockers: 'waiting on files' }))).toBe('planned');
    expect(dayState(checkin({ day: 'd', userId: 'u', closedAt: 5 }))).toBe('closed');
  });
});

describe('carrying the plan over', () => {
  const all = [
    checkin({ day: '2026-11-26', userId: 'u' }),
    checkin({ day: '2026-11-28', userId: 'u', tomorrow: '- shoot\n- edit', tasks: [task('edit'), task('post', true), task('caption')] }),
    checkin({ day: '2026-11-29', userId: 'other' }),
  ];

  it('finds the last check-in before the day, across a day off', () => {
    expect(previousCheckin(all, 'u', '2026-11-30')?.day).toBe('2026-11-28');
    expect(previousCheckin(all, 'u', '2026-11-26')).toBeUndefined();
  });

  it("offers last night's plan, then unticked points, without repeats", () => {
    const prev = previousCheckin(all, 'u', '2026-11-30');
    expect(carryOver(prev, undefined)).toEqual(['shoot', 'edit', 'caption']);
  });

  it('leaves out what is already on today', () => {
    const prev = previousCheckin(all, 'u', '2026-11-30');
    const today = checkin({ day: '2026-11-30', userId: 'u', tasks: [task('Shoot')] });
    expect(carryOver(prev, today)).toEqual(['edit', 'caption']);
  });
});

describe('teamRoster', () => {
  const user = (id: string, name: string, role: AppUser['role'] = 'social-media-manager'): AppUser =>
    ({ id, name, email: `${id}@x`, role, assignedClientIds: [], createdAt: 1 });

  it('lists every team user, never clients, with me first', () => {
    const users = [user('b', 'Bina'), user('a', 'Anil'), user('c', 'Client Co', 'client'), user('me', 'Zed', 'admin')];
    const day = '2026-11-30';
    const roster = teamRoster([checkin({ day, userId: 'b' })], users, day, 'me');
    expect(roster.map((m) => m.userId)).toEqual(['me', 'a', 'b']);
    expect(roster.find((m) => m.userId === 'b')?.checkin?.day).toBe(day);
    expect(roster.find((m) => m.userId === 'a')?.checkin).toBeUndefined();
  });

  it('puts people with a plan for the day before those without', () => {
    const day = '2026-11-30';
    const users = [user('a', 'Anil'), user('z', 'Zara')];
    const roster = teamRoster([checkin({ day, userId: 'z', tasks: [task('x')] })], users, day);
    expect(roster.map((m) => m.userId)).toEqual(['z', 'a']);
  });

  it('without the user list, builds the team from recent check-ins', () => {
    const roster = teamRoster(
      [checkin({ day: '2026-11-28', userId: 'x', userName: 'Old name' }), checkin({ day: '2026-11-29', userId: 'x', userName: 'New name' })],
      [],
      '2026-11-30'
    );
    expect(roster).toEqual([{ userId: 'x', name: 'New name' }]);
  });

  it('summarises the day', () => {
    const day = '2026-11-30';
    const roster = teamRoster(
      [
        checkin({ day, userId: 'a', tasks: [task('x')], blockers: 'no files' }),
        checkin({ day, userId: 'b', tasks: [task('y')], closedAt: 9 }),
        checkin({ day: '2026-11-29', userId: 'c' }),
      ],
      [],
      day
    );
    expect(teamSummary(roster)).toEqual({ people: 3, planned: 2, closed: 1, blocked: 1 });
  });
});

describe('dayLabel', () => {
  it('names nearby days', () => {
    expect(dayLabel('2026-11-30', '2026-11-30')).toBe('Today');
    expect(dayLabel('2026-11-29', '2026-11-30')).toBe('Yesterday');
    expect(dayLabel('2026-12-01', '2026-11-30')).toBe('Tomorrow');
    expect(dayLabel('2026-11-27', '2026-11-30')).toMatch(/27/);
  });
});
