// server.js — Digital Customer Support System
const express = require('express');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// --- Simple admin auth -------------------------------------------------
// Base project: one shared admin password + in-memory session tokens.
// Swap for real auth (hashed passwords, users table, JWT, etc.) before
// using this in production.
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const activeTokens = new Set();

function makeToken() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function requireAdmin(req, res, next) {
  const token = req.headers['x-admin-token'];
  if (token && activeTokens.has(token)) return next();
  return res.status(401).json({ error: 'Unauthorized' });
}

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- Helpers -------------------------------------------------------------
function nextTicketCode() {
  const row = db.prepare('SELECT COUNT(*) AS n FROM tickets').get();
  return `TCK-${1000 + row.n + 1}`;
}

function serializeTicket(t) {
  return {
    id: t.id,
    code: t.code,
    name: t.name,
    email: t.email,
    subject: t.subject,
    message: t.message,
    category: t.category,
    priority: t.priority,
    status: t.status,
    createdAt: t.created_at,
    updatedAt: t.updated_at,
  };
}

// =========================================================================
// Public API
// =========================================================================

// Create a new support ticket
app.post('/api/tickets', (req, res) => {
  const { name, email, subject, message, category, priority } = req.body || {};

  if (!name || !email || !subject || !message) {
    return res.status(400).json({ error: 'name, email, subject and message are required' });
  }
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(email)) {
    return res.status(400).json({ error: 'Please provide a valid email address' });
  }

  const allowedPriority = ['low', 'normal', 'urgent'];
  const finalPriority = allowedPriority.includes(priority) ? priority : 'normal';
  const code = nextTicketCode();

  const info = db
    .prepare(
      `INSERT INTO tickets (code, name, email, subject, message, category, priority, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'open')`
    )
    .run(code, name.trim(), email.trim(), subject.trim(), message.trim(), category || 'general', finalPriority);

  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(serializeTicket(ticket));
});

// Look up a ticket (with its reply thread) by code
app.get('/api/tickets/:code', (req, res) => {
  const ticket = db.prepare('SELECT * FROM tickets WHERE code = ?').get(req.params.code.toUpperCase());
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  const replies = db
    .prepare('SELECT id, author, message, created_at AS createdAt FROM ticket_replies WHERE ticket_id = ? ORDER BY id ASC')
    .all(ticket.id);

  res.json({ ...serializeTicket(ticket), replies });
});

// Customer adds a reply to their own ticket
app.post('/api/tickets/:code/replies', (req, res) => {
  const { message } = req.body || {};
  if (!message || !message.trim()) return res.status(400).json({ error: 'message is required' });

  const ticket = db.prepare('SELECT * FROM tickets WHERE code = ?').get(req.params.code.toUpperCase());
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  db.prepare('INSERT INTO ticket_replies (ticket_id, author, message) VALUES (?, ?, ?)').run(
    ticket.id,
    'customer',
    message.trim()
  );
  db.prepare(`UPDATE tickets SET status = 'open', updated_at = datetime('now') WHERE id = ?`).run(ticket.id);

  res.status(201).json({ ok: true });
});

// FAQs
app.get('/api/faqs', (req, res) => {
  const faqs = db.prepare('SELECT id, question, answer, category FROM faqs ORDER BY id ASC').all();
  res.json(faqs);
});

// =========================================================================
// Admin API
// =========================================================================

app.post('/api/admin/login', (req, res) => {
  const { password } = req.body || {};
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Incorrect password' });
  }
  const token = makeToken();
  activeTokens.add(token);
  res.json({ token });
});

app.post('/api/admin/logout', requireAdmin, (req, res) => {
  activeTokens.delete(req.headers['x-admin-token']);
  res.json({ ok: true });
});

// List tickets, newest first, optional ?status= filter
app.get('/api/admin/tickets', requireAdmin, (req, res) => {
  const { status } = req.query;
  const rows = status
    ? db.prepare('SELECT * FROM tickets WHERE status = ? ORDER BY id DESC').all(status)
    : db.prepare('SELECT * FROM tickets ORDER BY id DESC').all();
  res.json(rows.map(serializeTicket));
});

app.get('/api/admin/tickets/:id', requireAdmin, (req, res) => {
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
  const replies = db
    .prepare('SELECT id, author, message, created_at AS createdAt FROM ticket_replies WHERE ticket_id = ? ORDER BY id ASC')
    .all(ticket.id);
  res.json({ ...serializeTicket(ticket), replies });
});

// Update status / priority
app.patch('/api/admin/tickets/:id', requireAdmin, (req, res) => {
  const { status, priority } = req.body || {};
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  const allowedStatus = ['open', 'in_progress', 'resolved', 'closed'];
  const allowedPriority = ['low', 'normal', 'urgent'];

  const newStatus = allowedStatus.includes(status) ? status : ticket.status;
  const newPriority = allowedPriority.includes(priority) ? priority : ticket.priority;

  db.prepare(`UPDATE tickets SET status = ?, priority = ?, updated_at = datetime('now') WHERE id = ?`).run(
    newStatus,
    newPriority,
    ticket.id
  );
  res.json(serializeTicket(db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticket.id)));
});

// Agent reply
app.post('/api/admin/tickets/:id/replies', requireAdmin, (req, res) => {
  const { message } = req.body || {};
  if (!message || !message.trim()) return res.status(400).json({ error: 'message is required' });

  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  db.prepare('INSERT INTO ticket_replies (ticket_id, author, message) VALUES (?, ?, ?)').run(
    ticket.id,
    'agent',
    message.trim()
  );
  db.prepare(`UPDATE tickets SET status = 'in_progress', updated_at = datetime('now') WHERE id = ?`).run(ticket.id);

  res.status(201).json({ ok: true });
});

// Simple dashboard stats
app.get('/api/admin/stats', requireAdmin, (req, res) => {
  const total = db.prepare('SELECT COUNT(*) AS n FROM tickets').get().n;
  const open = db.prepare(`SELECT COUNT(*) AS n FROM tickets WHERE status = 'open'`).get().n;
  const inProgress = db.prepare(`SELECT COUNT(*) AS n FROM tickets WHERE status = 'in_progress'`).get().n;
  const resolved = db.prepare(`SELECT COUNT(*) AS n FROM tickets WHERE status IN ('resolved','closed')`).get().n;
  const urgent = db.prepare(`SELECT COUNT(*) AS n FROM tickets WHERE priority = 'urgent' AND status NOT IN ('resolved','closed')`).get().n;
  res.json({ total, open, inProgress, resolved, urgent });
});

app.listen(PORT, () => {
  console.log(`Digital Customer Support System running at http://localhost:${PORT}`);
  console.log(`Admin password: ${ADMIN_PASSWORD} (set ADMIN_PASSWORD env var to change it)`);
});
