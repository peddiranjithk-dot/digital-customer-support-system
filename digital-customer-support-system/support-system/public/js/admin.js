// admin.js — admin dashboard interactions

let token = sessionStorage.getItem('adminToken') || null;
let currentFilter = '';
let openTicketId = null;

const loginView = document.getElementById('loginView');
const dashView = document.getElementById('dashView');
const logoutLink = document.getElementById('logoutLink');

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function authHeaders() {
  return { 'Content-Type': 'application/json', 'X-Admin-Token': token };
}

function showApp() {
  loginView.style.display = 'none';
  dashView.style.display = 'block';
  logoutLink.style.display = 'inline';
  loadStats();
  loadTickets();
}

function showLogin() {
  loginView.style.display = 'block';
  dashView.style.display = 'none';
  logoutLink.style.display = 'none';
}

if (token) showApp(); else showLogin();

// ---- Login / logout ----------------------------------------------------
document.getElementById('loginBtn').addEventListener('click', async () => {
  const password = document.getElementById('password').value;
  const notice = document.getElementById('loginNotice');
  notice.classList.remove('show');
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Login failed');
    token = data.token;
    sessionStorage.setItem('adminToken', token);
    showApp();
  } catch (err) {
    notice.textContent = err.message;
    notice.className = 'notice show error';
  }
});

document.getElementById('password').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('loginBtn').click();
});

logoutLink.addEventListener('click', async (e) => {
  e.preventDefault();
  await fetch('/api/admin/logout', { method: 'POST', headers: authHeaders() }).catch(() => {});
  sessionStorage.removeItem('adminToken');
  token = null;
  showLogin();
});

// ---- Stats ----------------------------------------------------------------
async function loadStats() {
  const res = await fetch('/api/admin/stats', { headers: authHeaders() });
  if (res.status === 401) return showLogin();
  const s = await res.json();
  const row = document.getElementById('statsRow');
  row.innerHTML = `
    <div class="stat"><div class="n">${s.total}</div><div class="label">Total tickets</div></div>
    <div class="stat"><div class="n">${s.open}</div><div class="label">Open</div></div>
    <div class="stat"><div class="n">${s.inProgress}</div><div class="label">In progress</div></div>
    <div class="stat"><div class="n" style="color:var(--urgent)">${s.urgent}</div><div class="label">Urgent &amp; unresolved</div></div>
  `;
}

// ---- Ticket queue -----------------------------------------------------------
const statusLabel = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved', closed: 'Closed' };

async function loadTickets() {
  const url = currentFilter ? `/api/admin/tickets?status=${currentFilter}` : '/api/admin/tickets';
  const res = await fetch(url, { headers: authHeaders() });
  if (res.status === 401) return showLogin();
  const tickets = await res.json();
  const body = document.getElementById('ticketTableBody');
  body.innerHTML = '';

  if (!tickets.length) {
    body.innerHTML = `<tr><td colspan="6" class="hint" style="padding:24px;">No tickets in this view.</td></tr>`;
    return;
  }

  tickets.forEach((t) => {
    const tr = document.createElement('tr');
    tr.className = 'ticket-row';
    tr.innerHTML = `
      <td><span class="ticket-code">${t.code}</span></td>
      <td>${escapeHtml(t.name)}</td>
      <td>${escapeHtml(t.subject)}</td>
      <td><span class="pill ${t.priority}">${t.priority}</span></td>
      <td><span class="pill ${t.status}">${statusLabel[t.status]}</span></td>
      <td class="hint">${new Date(t.updatedAt + 'Z').toLocaleString()}</td>
    `;
    tr.addEventListener('click', () => openModal(t.id));
    body.appendChild(tr);
  });
}

document.getElementById('filters').addEventListener('click', (e) => {
  const chip = e.target.closest('.filter-chip');
  if (!chip) return;
  [...document.getElementById('filters').children].forEach((c) => c.classList.remove('active'));
  chip.classList.add('active');
  currentFilter = chip.dataset.status;
  loadTickets();
});

// ---- Ticket detail modal -----------------------------------------------------
const backdrop = document.getElementById('modalBackdrop');

function renderThread(container, replies) {
  container.innerHTML = '';
  if (!replies.length) {
    container.innerHTML = '<div class="hint">No replies yet.</div>';
    return;
  }
  replies.forEach((r) => {
    const div = document.createElement('div');
    div.className = `msg ${r.author}`;
    div.innerHTML = `
      <div class="who">${r.author === 'agent' ? 'Support agent' : 'Customer'}</div>
      <div>${escapeHtml(r.message)}</div>
      <div class="when">${new Date(r.createdAt + 'Z').toLocaleString()}</div>
    `;
    container.appendChild(div);
  });
}

async function openModal(id) {
  const res = await fetch(`/api/admin/tickets/${id}`, { headers: authHeaders() });
  if (res.status === 401) return showLogin();
  const t = await res.json();
  openTicketId = t.id;

  document.getElementById('modalCode').textContent = t.code;
  document.getElementById('modalSubject').textContent = t.subject;
  document.getElementById('modalMeta').textContent =
    `${escapeHtml(t.name)} · ${t.email} · ${t.category} · submitted ${new Date(t.createdAt + 'Z').toLocaleString()}`;
  document.getElementById('modalStatus').value = t.status;
  document.getElementById('modalPriority').value = t.priority;
  document.getElementById('modalReply').value = '';
  renderThread(document.getElementById('modalThread'), [
    { author: 'customer', message: t.message, createdAt: t.createdAt },
    ...t.replies,
  ]);

  backdrop.classList.add('show');
}

function closeModal() {
  backdrop.classList.remove('show');
  openTicketId = null;
}

document.getElementById('modalClose').addEventListener('click', closeModal);
backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });

document.getElementById('modalSave').addEventListener('click', async () => {
  if (!openTicketId) return;
  const status = document.getElementById('modalStatus').value;
  const priority = document.getElementById('modalPriority').value;
  await fetch(`/api/admin/tickets/${openTicketId}`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ status, priority }),
  });
  closeModal();
  loadStats();
  loadTickets();
});

document.getElementById('modalReplyBtn').addEventListener('click', async () => {
  if (!openTicketId) return;
  const message = document.getElementById('modalReply').value.trim();
  if (!message) return;
  await fetch(`/api/admin/tickets/${openTicketId}/replies`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ message }),
  });
  openModal(openTicketId);
  loadStats();
  loadTickets();
});
