import { useState } from 'react';
import type { FormEvent } from 'react';

type FollowUp = {
  id: string;
  title: string;
  due: string;
  status: 'open' | 'resolved';
  patient?: string;
};

const storageKey = 'apniboli.follow-ups.v1';

export function localDate(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function isFollowUp(value: unknown): value is FollowUp {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value && typeof value.id === 'string' &&
    'title' in value && typeof value.title === 'string' &&
    'due' in value && typeof value.due === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.due) &&
    'status' in value && (value.status === 'open' || value.status === 'resolved') &&
    (!('patient' in value) || typeof value.patient === 'string')
  );
}

export function loadQueue(): FollowUp[] {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved !== null) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.every(isFollowUp)) return parsed;
    }
  } catch {
    return exampleQueue();
  }

  return exampleQueue();
}

export function persistQueue(queue: FollowUp[]) {
  localStorage.setItem(storageKey, JSON.stringify(queue));
}

function exampleQueue(): FollowUp[] {
  return [
    { id: 'example-1', title: 'Case A-104 · Confirm callback time', due: localDate(-1), status: 'open' },
    { id: 'example-2', title: 'Case A-108 · Send appointment reminder', due: localDate(), status: 'open' },
    { id: 'example-3', title: 'Case A-112 · Confirm receipt of registration form', due: localDate(2), status: 'open' },
    { id: 'example-4', title: 'Case A-096 · Verify contact details', due: localDate(-2), status: 'resolved' },
  ];
}

type Priority = 'Overdue' | 'Due today' | 'Upcoming';
type View = 'Needs action' | Priority | 'Resolved' | 'All';

const views: View[] = ['Needs action', 'Overdue', 'Due today', 'Upcoming', 'Resolved', 'All'];

const emptyMessages: Record<View, string> = {
  'Needs action': 'Nothing is overdue or due today.',
  Overdue: 'No overdue follow-ups.',
  'Due today': 'Nothing is due today.',
  Upcoming: 'No upcoming follow-ups.',
  Resolved: 'No resolved follow-ups yet.',
  All: 'No follow-ups yet.',
};

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatDate(due: string) {
  return dateFormat.format(new Date(`${due}T00:00:00Z`));
}

export function duePriority(due: string, today: string): Priority {
  if (due < today) return 'Overdue';
  if (due === today) return 'Due today';
  return 'Upcoming';
}

function matchesView(item: FollowUp, view: View, today: string) {
  if (view === 'All') return true;
  if (view === 'Resolved') return item.status === 'resolved';
  if (item.status === 'resolved') return false;
  const priority = duePriority(item.due, today);
  return view === 'Needs action' ? priority !== 'Upcoming' : priority === view;
}

export function FollowUps({ initialQuery = "" }: { initialQuery?: string }) {
  const [queue, setQueue] = useState(loadQueue);
  const [title, setTitle] = useState('');
  const [today] = useState(localDate);
  const [due, setDue] = useState(today);
  const [storageError, setStorageError] = useState(false);
  const [view, setView] = useState<View>(initialQuery ? 'All' : 'Needs action');
  const [query, setQuery] = useState(initialQuery);
  const search = query.trim().toLowerCase();

  const searchedQueue = queue.filter((item) => item.title.toLowerCase().includes(search));
  const visibleQueue = searchedQueue
    .filter((item) => matchesView(item, view, today))
    .sort((left, right) =>
      left.status.localeCompare(right.status) ||
      (left.status === 'resolved' ? right.due.localeCompare(left.due) : left.due.localeCompare(right.due)) ||
      left.title.localeCompare(right.title),
    );
  const isFiltered = search !== '' || view !== 'All';

  function saveQueue(next: FollowUp[]) {
    setQueue(next);
    try {
      persistQueue(next);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }

  function addFollowUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle || !due) return;

    const added: FollowUp = { id: crypto.randomUUID(), title: trimmedTitle, due, status: 'open' };
    saveQueue([...queue, added]);
    if (!added.title.toLowerCase().includes(search)) setQuery('');
    if (!matchesView(added, view, today)) setView(duePriority(added.due, today));
    setTitle('');
    setDue(today);
  }

  return (
    <section className="ws-card">
      <p className="ws-eyebrow">Fictional case queue</p>
      <h2>Follow-ups</h2>
      <form onSubmit={addFollowUp}>
        <label>
          Case and follow-up task
          <input
            required
            maxLength={120}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Case A-120 · Confirm callback time"
          />
        </label>
        <label>
          Due date
          <input required type="date" value={due} onChange={(event) => setDue(event.target.value)} />
        </label>
        <button className="ws-button" type="submit" disabled={!title.trim() || !due}>
          Add follow-up
        </button>
      </form>
      {storageError && <p role="alert">Changes could not be saved to this browser.</p>}
      <label style={{ display: 'grid', gap: 5, maxWidth: 360 }}>
        Search follow-ups
        <input
          className="ws-button"
          type="search"
          placeholder="Case number or task"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div role="group" aria-label="Filter follow-ups">
        {views.map((option) => (
          <button
            key={option}
            className="ws-button"
            type="button"
            aria-pressed={view === option}
            onClick={() => setView(option)}
          >
            {option} ({searchedQueue.filter((item) => matchesView(item, option, today)).length})
          </button>
        ))}
      </div>
      <p role="status">
        Showing {visibleQueue.length} of {queue.length} follow-ups
      </p>
      {visibleQueue.length === 0 ? (
        <div style={{ paddingBlock: 24, textAlign: 'center' }}>
          <strong>{search ? 'No follow-ups match your search' : emptyMessages[view]}</strong>
          {isFiltered && queue.length > 0 && (
            <p>
              <button
                className="ws-button"
                type="button"
                onClick={() => {
                  setQuery('');
                  setView('All');
                }}
              >
                Show all follow-ups
              </button>
            </p>
          )}
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="ws-table" aria-label="Follow-up queue">
            <thead>
              <tr>
                <th scope="col">Follow-up</th>
                <th scope="col">Status</th>
                <th scope="col">Due date</th>
                <th scope="col">Due priority</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {visibleQueue.map((item) => {
                const isOpen = item.status === 'open';
                const action = isOpen ? 'Resolve' : 'Reopen';
                return (
                  <tr key={item.id}>
                    <th scope="row">{item.title}</th>
                    <td><span className="ws-chip">{isOpen ? 'Open' : 'Resolved'}</span></td>
                    <td style={{ whiteSpace: 'nowrap' }}><time dateTime={item.due}>{formatDate(item.due)}</time></td>
                    <td>{isOpen ? <span className="ws-chip">{duePriority(item.due, today)}</span> : '—'}</td>
                    <td>
                      <button
                        className="ws-button"
                        type="button"
                        aria-label={`${action} ${item.title}`}
                        onClick={() => saveQueue(queue.map((entry) =>
                          entry.id === item.id
                            ? { ...entry, status: isOpen ? 'resolved' : 'open' }
                            : entry,
                        ))}
                      >
                        {action}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
