// main.js — customer-facing interactions

const priorityPicker = document.getElementById('priorityPicker');
let selectedPriority = 'low';

priorityPicker.addEventListener('click', (e) => {
  const opt = e.target.closest('.priority-opt');
  if (!opt) return;
  [...priorityPicker.children].forEach((c) => c.classList.remove('active'));
  opt.classList.add('active');
  selectedPriority = opt.dataset.p;
});

function showNotice(el, message, type) {
  el.textContent = message;
  el.className = `notice show ${type}`;
}

// ---- Submit ticket ------------------------------------------------------
const ticketForm = document.getElementById('ticketForm');
const submitNotice = document.getElementById('submitNotice');
const submitResult = document.getElementById('submitResult');
const resultCode = document.getElementById('resultCode');

ticketForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  submitNotice.classList.remove('show');

  const payload = {
    name: document.getElementById('name').value.trim(),
    email: document.getElementById('email').value.trim(),
    category: document.getElementById('category').value,
    priority: selectedPriority,
    subject: document.getElementById('subject').value.trim(),
    message: document.getElementById('message').value.trim(),
  };

  try {
    const res = await fetch('/api/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Something went wrong');

    ticketForm.reset();
    [...priorityPicker.children].forEach((c) => c.classList.remove('active'));
    priorityPicker.children[0].classList.add('active');
    selectedPriority = 'low';

    resultCode.textContent = data.code;
    submitResult.style.display = 'block';
  } catch (err) {
    showNotice(submitNotice, err.message, 'error');
  }
});

// ---- Track ticket ---------------------------------------------------------
const trackBtn = document.getElementById('trackBtn');
const trackNotice = document.getElementById('trackNotice');
const ticketView = document.getElementById('ticketView');
let currentTrackCode = null;

const statusLabel = {
  open: 'Open',
  in_progress: 'In progress',
  resolved: 'Resolved',
  closed: 'Closed',
};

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
      <div class="who">${r.author === 'agent' ? 'Support agent' : 'You'}</div>
      <div>${escapeHtml(r.message)}</div>
      <div class="when">${new Date(r.createdAt + 'Z').toLocaleString()}</div>
    `;
    container.appendChild(div);
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

async function loadTicket(code) {
  trackNotice.classList.remove('show');
  const res = await fetch(`/api/tickets/${encodeURIComponent(code)}`);
  const data = await res.json();
  if (!res.ok) {
    ticketView.style.display = 'none';
    showNotice(trackNotice, data.error || 'Ticket not found', 'error');
    return;
  }
  currentTrackCode = data.code;
  document.getElementById('viewCode').textContent = data.code;
  const statusPill = document.getElementById('viewStatus');
  statusPill.textContent = statusLabel[data.status] || data.status;
  statusPill.className = `pill ${data.status}`;
  document.getElementById('viewSubject').textContent = data.subject;
  document.getElementById('viewMeta').textContent =
    `${data.category} · submitted ${new Date(data.createdAt + 'Z').toLocaleString()}`;
  renderThread(document.getElementById('viewThread'), data.replies);
  ticketView.style.display = 'block';
}

trackBtn.addEventListener('click', () => {
  const code = document.getElementById('trackCode').value.trim();
  if (!code) return showNotice(trackNotice, 'Enter a ticket code first', 'error');
  loadTicket(code);
});

document.getElementById('trackCode').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') trackBtn.click();
});

document.getElementById('replyBtn').addEventListener('click', async () => {
  const message = document.getElementById('replyMessage').value.trim();
  if (!message || !currentTrackCode) return;
  const res = await fetch(`/api/tickets/${encodeURIComponent(currentTrackCode)}/replies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });
  if (res.ok) {
    document.getElementById('replyMessage').value = '';
    loadTicket(currentTrackCode);
  }
});

// ---- FAQ accordion ----------------------------------------------------------
async function loadFaqs() {
  const res = await fetch('/api/faqs');
  const faqs = await res.json();
  const list = document.getElementById('faqList');
  list.innerHTML = '';
  faqs.forEach((f) => {
    const item = document.createElement('div');
    item.className = 'faq-item';
    item.innerHTML = `
      <div class="faq-q">${escapeHtml(f.question)}<span class="chev">+</span></div>
      <div class="faq-a">${escapeHtml(f.answer)}</div>
    `;
    item.querySelector('.faq-q').addEventListener('click', () => {
      item.classList.toggle('open');
    });
    list.appendChild(item);
  });
}
loadFaqs();
