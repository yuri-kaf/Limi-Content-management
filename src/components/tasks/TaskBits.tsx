import { useEffect, useRef, useState } from 'react';
import { Check, Plus, X } from '../../icons';
import { CheckinTask } from '../../types';
import { splitPoints } from '../../checkins';
import {
  btnIconDanger, faintText, focusRing, input, textarea, revealOnGroupHover,
} from '../../ui';

// ─── One point on a list ─────────────────────────────────────────────────────

interface RowProps {
  task: CheckinTask;
  /** Only the person ticks their own points. */
  canToggle: boolean;
  /** Who is looking, to hide "added by" on points they wrote themselves. */
  ownerName?: string;
  onToggle: () => void;
  onEdit: (text: string) => void;
  onRemove: () => void;
}

export function TaskRow({ task, canToggle, ownerName, onToggle, onEdit, onRemove }: RowProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(task.text);

  function save() {
    setEditing(false);
    if (draft.trim() !== task.text) onEdit(draft);
  }

  return (
    <li className="group flex items-start gap-2.5 min-h-10 py-1.5 px-1 rounded-tile">
      <button
        type="button"
        role="checkbox"
        aria-checked={task.done}
        aria-label={task.done ? `Mark "${task.text}" not done` : `Mark "${task.text}" done`}
        disabled={!canToggle}
        onClick={onToggle}
        title={canToggle ? undefined : 'Only they tick their own points'}
        className={`mt-px flex-shrink-0 inline-flex items-center justify-center w-[22px] h-[22px] rounded-full border-2 transition-colors disabled:cursor-default ${focusRing} ${
          task.done
            ? 'bg-success border-success text-white'
            : 'border-ink-faint dark:border-ink-faintdark enabled:hover:border-success-text dark:enabled:hover:border-success-textdark'
        }`}
      >
        {task.done && <Check size={14} strokeWidth={3} />}
      </button>

      {editing ? (
        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save();
            if (e.key === 'Escape') {
              setDraft(task.text);
              setEditing(false);
            }
          }}
          className={`${input} !min-h-8 !py-1 -my-1`}
          aria-label="Edit point"
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            setDraft(task.text);
            setEditing(true);
          }}
          className={`flex-1 min-w-0 text-left text-[14px] leading-[22px] break-words rounded-chip ${focusRing} ${
            task.done ? `line-through ${faintText}` : 'text-ink dark:text-ink-dark'
          }`}
          title="Edit"
        >
          {task.text}
          {task.addedBy && task.addedBy !== ownerName && (
            <span className={`ml-2 text-[11px] no-underline ${faintText}`}>from {task.addedBy}</span>
          )}
        </button>
      )}

      {!editing && (
        <button
          type="button"
          onClick={onRemove}
          className={`${btnIconDanger} !w-7 !h-7 -my-0.5 flex-shrink-0 ${revealOnGroupHover}`}
          aria-label={`Remove "${task.text}"`}
        >
          <X size={16} />
        </button>
      )}
    </li>
  );
}

// ─── Adding points ───────────────────────────────────────────────────────────

interface AddProps {
  placeholder: string;
  onAdd: (texts: string[]) => void;
}

// Enter adds one. Pasting a list (from WhatsApp, Notes, the brief) adds every
// line as its own point, bullets and numbers stripped.
export function AddPoints({ placeholder, onAdd }: AddProps) {
  const [value, setValue] = useState('');

  function commit(text: string) {
    const points = splitPoints(text);
    if (points.length) onAdd(points);
    setValue('');
  }

  return (
    <div className="flex items-center gap-2 mt-1">
      <span className={`flex-shrink-0 w-[22px] ml-1 inline-flex justify-center ${faintText}`} aria-hidden="true">
        <Plus size={18} />
      </span>
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit(value);
          }
        }}
        onPaste={(e) => {
          const text = e.clipboardData.getData('text');
          if (/\r?\n/.test(text.trim())) {
            e.preventDefault();
            commit(`${value}\n${text}`);
          }
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        className={`${input} !bg-transparent hover:!bg-hover/60 dark:hover:!bg-hover-dark/60`}
      />
    </div>
  );
}

// ─── Text that saves itself ──────────────────────────────────────────────────

interface TextProps {
  value: string;
  onSave: (value: string) => Promise<unknown> | void;
  placeholder: string;
  label: string;
  rows?: number;
}

// Saves a moment after typing stops and again on leaving the field, so nobody
// has to find a Save button at 9 at night. While the field is being edited, a
// change arriving from the database does not overwrite what is being typed.
export function AutoSaveText({ value, onSave, placeholder, label, rows = 3 }: TextProps) {
  const [draft, setDraft] = useState(value);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const focused = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const last = useRef(value);

  useEffect(() => {
    if (!focused.current && !timer.current) {
      setDraft(value);
      last.current = value;
    }
  }, [value]);

  async function flush(text: string) {
    clearTimeout(timer.current);
    timer.current = undefined;
    if (text === last.current) return;
    last.current = text;
    setState('saving');
    try {
      await onSave(text);
      setState('saved');
    } catch {
      setState('idle');
    }
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="relative">
      <textarea
        value={draft}
        rows={rows}
        placeholder={placeholder}
        aria-label={label}
        onFocus={() => {
          focused.current = true;
        }}
        onBlur={() => {
          focused.current = false;
          void flush(draft);
        }}
        onChange={(e) => {
          const text = e.target.value;
          setDraft(text);
          setState('idle');
          clearTimeout(timer.current);
          timer.current = setTimeout(() => void flush(text), 900);
        }}
        className={`${textarea} leading-5`}
      />
      <span className={`absolute right-2 bottom-1.5 text-[11px] pointer-events-none ${faintText}`} aria-live="polite">
        {state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : ''}
      </span>
    </div>
  );
}
