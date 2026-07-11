# Digital Customer Support System

A simple full-stack base project for a customer support / ticketing system.

## Features

- **Customer site** (`/`) — submit a support ticket, get a tracking code (e.g. `TCK-1001`),
  look up a ticket by code, reply to your own ticket, and browse an FAQ accordion.
- **Admin dashboard** (`/admin.html`) — password-protected queue view with live stats,
  status/priority filters, and a detail panel to reply and update each ticket.
- **REST API** backing both pages (see below).
- **SQLite** storage (`better-sqlite3`) — zero setup, single file database, seeded with
  sample FAQs on first run.

## Tech stack

- Node.js + Express (server, `server.js`)
- better-sqlite3 (storage, `db.js`)
- Vanilla HTML/CSS/JS front end (`public/`) — no build step required

## Getting started

```bash
npm install
npm start
```

Then open:
- http://localhost:3000 — customer site
- http://localhost:3000/admin.html — admin dashboard (default password: `admin123`)

To change the admin password, set the `ADMIN_PASSWORD` environment variable:

```bash
ADMIN_PASSWORD=your-new-password npm start
```

The SQLite database file (`support.db`) is created automatically on first run.

## Project structure

```
support-system/
├── server.js            Express app + all API routes
├── db.js                SQLite schema + FAQ seed data
├── package.json
└── public/
    ├── index.html        Customer site
    ├── admin.html         Admin dashboard
    ├── css/styles.css     Shared design system
    └── js/
        ├── main.js         Customer site logic
        └── admin.js        Admin dashboard logic
```

## API overview

| Method | Route                              | Description                          |
|--------|-------------------------------------|---------------------------------------|
| POST   | `/api/tickets`                      | Create a ticket                       |
| GET    | `/api/tickets/:code`                | Get a ticket + replies by code        |
| POST   | `/api/tickets/:code/replies`        | Customer reply on their ticket        |
| GET    | `/api/faqs`                         | List FAQs                             |
| POST   | `/api/admin/login`                  | Admin login → returns a session token |
| POST   | `/api/admin/logout`                 | Invalidate admin token                |
| GET    | `/api/admin/tickets`                | List tickets (optional `?status=`)    |
| GET    | `/api/admin/tickets/:id`            | Get a ticket by id                    |
| PATCH  | `/api/admin/tickets/:id`            | Update status/priority                |
| POST   | `/api/admin/tickets/:id/replies`    | Agent reply on a ticket               |
| GET    | `/api/admin/stats`                  | Dashboard counts                      |

Admin routes require an `X-Admin-Token` header with the token returned from login.

## Notes for production use

This is a **base project** meant to be extended. Before shipping it for real:
- Replace the single shared admin password with real user accounts and hashed passwords.
- Add email notifications when a ticket is created or replied to.
- Add pagination to the admin ticket list.
- Move the in-memory admin token set to a persistent session store if you run multiple
  server instances.
