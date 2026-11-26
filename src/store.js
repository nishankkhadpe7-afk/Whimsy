import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const id = () => randomBytes(9).toString('hex');
const hour = 3600000;
const decode = row => row && JSON.parse(row.body);

export function openStore(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=4000;
    CREATE TABLE IF NOT EXISTS designs (id TEXT PRIMARY KEY, body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, expires INTEGER NOT NULL, body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS tickets (id TEXT PRIMARY KEY, expires INTEGER NOT NULL, body TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
    CREATE INDEX IF NOT EXISTS tickets_expiry ON tickets(expires);
  `);
  const statement = sql => db.prepare(sql);
  const insertDesign = statement('INSERT INTO designs VALUES (?, ?)');
  const getDesign = statement('SELECT body FROM designs WHERE id = ?');
  const listDesigns = statement('SELECT body FROM designs ORDER BY rowid DESC LIMIT 10 OFFSET ?');
  const getSession = statement('SELECT body FROM sessions WHERE id = ? AND expires > ?');
  const insertSession = statement('INSERT INTO sessions VALUES (?, ?, ?)');
  const updateSession = statement('UPDATE sessions SET body = ? WHERE id = ?');
  const deleteSession = statement('DELETE FROM sessions WHERE id = ?');
  const insertTicket = statement('INSERT INTO tickets VALUES (?, ?, ?)');
  const takeTicket = statement('DELETE FROM tickets WHERE id = ? AND expires > ? AND json_extract(body, \'$.kind\') = ? RETURNING body');
  const getTicket = statement('SELECT body FROM tickets WHERE id = ? AND expires > ?');
  const pruneSessions = statement('DELETE FROM sessions WHERE expires <= ?');
  const pruneTickets = statement('DELETE FROM tickets WHERE expires <= ?');

  return {
    saveDesign(design) {
      const entry = { ...design, id: id() };
      insertDesign.run(entry.id, JSON.stringify(entry));
      return entry;
    },
    design: key => decode(getDesign.get(key)),
    list: (offset = 0) => listDesigns.all(offset).map(decode),
    session(userId, design, kind, state = {}) {
      const entry = { id: id(), userId, design, kind, rev: 0, state, messageId: null };
      const duration = kind === 'dm' ? 90 * 24 * hour : hour;
      insertSession.run(entry.id, Date.now() + duration, JSON.stringify(entry));
      return entry;
    },
    getSession: key => decode(getSession.get(key, Date.now())),
    putSession: entry => updateSession.run(JSON.stringify(entry), entry.id),
    deleteSession: key => deleteSession.run(key),
    ticket(kind, data, duration) {
      const key = id();
      insertTicket.run(key, Date.now() + duration, JSON.stringify({ ...data, kind }));
      return key;
    },
    ticketInfo: key => decode(getTicket.get(key, Date.now())),
    takeTicket: (key, kind) => decode(takeTicket.get(key, Date.now(), kind)),
    prune() {
      pruneSessions.run(Date.now());
      pruneTickets.run(Date.now());
    },
    close: () => db.close(),
  };
}
