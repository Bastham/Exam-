/* report.js — renders the student credibility report */

const token     = localStorage.getItem('token');
const role      = localStorage.getItem('role');
const sessionId = localStorage.getItem('lastSessionId');

// Auth guard
if (!token || role !== 'student') {
  window.location.href = '/login.html';
}

function logout() {
  localStorage.clear();
  window.location.href = '/login.html';
}

function show(id) { document.getElementById(id).style.display = 'block'; }
function hide(id) { document.getElementById(id).style.display = 'none'; }

// Severity label config
const SEVERITY_LABELS = {
  tab_switch:          { label: 'Tab Switch',            sev: 'high' },
  window_blur:         { label: 'Window Blur',           sev: 'medium' },
  window_resize:       { label: 'Window Resize',         sev: 'low' },
  right_click:         { label: 'Right Click',           sev: 'low' },
  copy_shortcut:       { label: 'Copy (Ctrl+C)',         sev: 'high' },
  paste_shortcut:      { label: 'Paste (Ctrl+V)',        sev: 'high' },
  cut_shortcut:        { label: 'Cut (Ctrl+X)',          sev: 'high' },
  select_all_shortcut: { label: 'Select All (Ctrl+A)',   sev: 'low' },
  devtools_open:       { label: 'DevTools Opened',       sev: 'high' },
  fullscreen_exit:     { label: 'Fullscreen Exit',       sev: 'medium' },
  mouse_leave:         { label: 'Mouse Left Window',     sev: 'low' },
  clipboard_copy:      { label: 'Clipboard Copy',        sev: 'medium' }
};

function severityBadge(sev) {
  const map = { high: 'badge-danger', medium: 'badge-warning', low: 'badge-info' };
  return `<span class="badge ${map[sev] || 'badge-info'}">${sev || 'low'}</span>`;
}

function formatTime(isoStr) {
  try {
    return new Date(isoStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch { return isoStr; }
}

function formatDuration(startIso, endIso) {
  try {
    const diff = new Date(endIso) - new Date(startIso);
    const mins = Math.floor(diff / 60000);
    const secs = Math.floor((diff % 60000) / 1000);
    return `${mins}m ${secs}s`;
  } catch { return 'N/A'; }
}

function renderCredibilityGauge(score) {
  const circle = document.getElementById('cred-circle');
  const scoreEl = document.getElementById('cred-score');
  const badge = document.getElementById('cred-badge');

  scoreEl.textContent = score;

  if (score >= 75) {
    circle.className = 'score-circle high';
    scoreEl.style.color = 'var(--success)';
    badge.className = 'badge badge-success';
    badge.textContent = '✅ Trustworthy';
  } else if (score >= 50) {
    circle.className = 'score-circle medium';
    scoreEl.style.color = 'var(--warning)';
    badge.className = 'badge badge-warning';
    badge.textContent = '⚠️ Suspicious';
  } else {
    circle.className = 'score-circle low';
    scoreEl.style.color = 'var(--danger)';
    badge.className = 'badge badge-danger';
    badge.textContent = '🚨 Flagged';
  }
}

async function loadReport() {
  if (!sessionId) {
    hide('report-loading');
    show('report-error');
    document.getElementById('report-error-msg').textContent = 'No session found. Please complete an exam first.';
    return;
  }

  try {
    const res = await fetch(`/api/dashboard/session/${sessionId}`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to load report');
    }

    const session = await res.json();

    // Fill student name
    document.getElementById('report-student-name').textContent = session.student?.name || '';
    document.getElementById('report-subtitle').textContent =
      `${session.exam?.title || 'Exam'} — Submitted ${new Date(session.endTime).toLocaleString()}`;

    // Credibility gauge
    renderCredibilityGauge(session.credibilityScore);

    // Stats
    document.getElementById('exam-score-val').textContent = `${session.score}%`;
    document.getElementById('total-violations-val').textContent = session.violations?.length || 0;
    document.getElementById('exam-duration-val').textContent = formatDuration(session.startTime, session.endTime);

    // AI report
    document.getElementById('ai-report-text').textContent =
      session.credibilityReport || 'No AI report available.';

    // Violations table
    const violations = session.violations || [];
    if (violations.length === 0) {
      hide('violations-table-wrap');
      show('no-violations-msg');
    } else {
      document.getElementById('violation-table-subtitle').textContent =
        `${violations.length} event(s) recorded`;

      const tbody = document.getElementById('violations-tbody');
      tbody.innerHTML = violations.map((v, i) => {
        const info = SEVERITY_LABELS[v.type] || { label: v.type, sev: 'low' };
        return `
          <tr>
            <td>${i + 1}</td>
            <td>${info.label}</td>
            <td>${formatTime(v.timestamp)}</td>
            <td style="font-size:0.82rem; color:var(--text-secondary); max-width:220px; word-break:break-word;">${v.detail || '—'}</td>
            <td>${severityBadge(info.sev)}</td>
          </tr>
        `;
      }).join('');
    }

    hide('report-loading');
    show('report-content');
  } catch (err) {
    hide('report-loading');
    show('report-error');
    document.getElementById('report-error-msg').textContent = err.message;
  }
}

loadReport();
