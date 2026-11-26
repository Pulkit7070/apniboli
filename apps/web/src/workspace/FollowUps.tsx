import { useState } from 'react';
import type { FormEvent } from 'react';

type FollowUp = {
  id: string;
  title: string;
  due: string;
  status: 'open' | 'resolved';
};

const storageKey = 'apniboli.follow-ups.v1';

function localDate(offset = 0) {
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
    'status' in value && (value.status === 'open' || value.status === 'resolved')
  );
}

function loadQueue(): FollowUp[] {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved !== null) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.every(isFollowUp)) return parsed;
    }
  } catch {
    // Fall back to fictional examples when storage cannot be read.
  }

  return [
    { id: 'example-1', title: 'Case A-104 · Confirm callback time', due: localDate(-1), status: 'open' },
    { id: 'example-2', title: 'Case A-108 · Send appointment reminder', due: localDate(), status: 'open' },
    { id: 'example-3', title: 'Case A-112 · Confirm receipt of registration form', due: localDate(2), status: 'open' },
    { id: 'example-4', title: 'Case A-096 · Verify contact details', due: localDate(-2), status: 'resolved' },
  ];
}

function duePriority(due: string, today: string) {
  if (due < today) return 'Overdue';
  if (due === today) return 'Due today';
  return 'Upcoming';
}

export function FollowUps() {
  const [queue, setQueue] = useState(loadQueue);
  const [title, setTitle] = useState('');
  const [today] = useState(localDate);
  const [due, setDue] = useState(today);
  const [storageError, setStorageError] = useState(false);

  const orderedQueue = [...queue].sort((left, right) =>
    left.status.localeCompare(right.status) || left.due.localeCompare(right.due),
  );

  function saveQueue(next: FollowUp[]) {
    setQueue(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }

  function addFollowUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle || !due) return;

    saveQueue([...queue, { id: crypto.randomUUID(), title: trimmedTitle, due, status: 'open' }]);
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
      {orderedQueue.length === 0 ? (
        <p>No follow-ups yet.</p>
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
              {orderedQueue.map((item) => {
                const isOpen = item.status === 'open';
                const action = isOpen ? 'Resolve' : 'Reopen';
                return (
                  <tr key={item.id}>
                    <th scope="row">{item.title}</th>
                    <td><span className="ws-chip">{isOpen ? 'Open' : 'Resolved'}</span></td>
                    <td><time dateTime={item.due}>{item.due}</time></td>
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
