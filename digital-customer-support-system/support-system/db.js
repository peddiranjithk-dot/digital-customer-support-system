// db.js — SQLite setup for the Digital Customer Support System
const path = require('path');
const Database = require('better-sqlite3');

const db = new Database(path.join(__dirname, 'support.db'));
db.pragma('journal_mode = WAL');

// ---- Schema ----------------------------------------------------------
db.exec(`
  CREATE TABLE IF NOT EXISTS tickets (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    code          TEXT UNIQUE NOT NULL,
    name          TEXT NOT NULL,
    email         TEXT NOT NULL,
    subject       TEXT NOT NULL,
    message       TEXT NOT NULL,
    category      TEXT NOT NULL DEFAULT 'general',
    priority      TEXT NOT NULL DEFAULT 'normal',
    status        TEXT NOT NULL DEFAULT 'open',
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS ticket_replies (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id     INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    author        TEXT NOT NULL,      -- 'customer' | 'agent'
    message       TEXT NOT NULL,
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS faqs (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    question      TEXT NOT NULL,
    answer        TEXT NOT NULL,
    category      TEXT NOT NULL DEFAULT 'general'
  );
`);

// ---- Seed FAQ data (only once) ---------------------------------------
const faqCount = db.prepare('SELECT COUNT(*) AS n FROM faqs').get().n;
if (faqCount === 0) {
  const insertFaq = db.prepare(
    'INSERT INTO faqs (question, answer, category) VALUES (?, ?, ?)'
  );
  const seed = [
    ['How long does it take to get a reply?', 'Most tickets receive a first response within one business day. Urgent priority tickets are reviewed first.', 'general'],
    ['How do I check the status of my ticket?', 'Use the "Track a ticket" box on the home page and enter the ticket code you received after submitting (e.g. TCK-1001).', 'tickets'],
    ['Can I update a ticket after submitting it?', 'Yes. Open your ticket with its code and use the reply box at the bottom to add more details at any time.', 'tickets'],
    ['What does ticket priority mean?', 'Low priority is for general questions, Normal for standard issues, and Urgent for anything blocking your work — urgent tickets are queued first.', 'tickets'],
    ['How do I reset my account password?', 'Go to the login page of your account and select "Forgot password". If you don\u2019t receive an email within a few minutes, open a ticket and we\u2019ll help directly.', 'account'],
    ['Do you offer refunds?', 'Refund eligibility depends on your plan and purchase date. Open a billing ticket with your order number and an agent will confirm what applies to you.', 'billing'],
  ];
  const insertMany = db.transaction((rows) => {
    for (const row of rows) insertFaq.run(...row);
  });
  insertMany(seed);
}

module.exports = db;
