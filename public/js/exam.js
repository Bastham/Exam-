/* exam.js — Exam page logic + ALL browser monitoring middleware */

// ── Auth Guard ────────────────────────────────────────────────────────────────
const token = localStorage.getItem('token');
const role  = localStorage.getItem('role');
const userName = localStorage.getItem('userName') || 'Student';

if (!token || role !== 'student') {
  window.location.href = '/login.html';
}

// ── State ─────────────────────────────────────────────────────────────────────
let sessionId     = null;
let examDuration  = 30 * 60; // seconds, updated from server
let timerInterval = null;
let timeLeft      = 0;
let submitted     = false;
let violations    = [];   // All violations collected here, sent at submit
let examQuestions = [];

// Violation copy-counter: tracks clipboard shortcut counts together
const shortcutCount = { copy: 0, cut: 0, paste: 0, selectAll: 0 };

// ── Violation Severity Map ────────────────────────────────────────────────────
const SEVERITY = {
  tab_switch:       'high',
  window_blur:      'medium',
  window_resize:    'low',
  right_click:      'low',
  copy_shortcut:    'high',
  paste_shortcut:   'high',
  cut_shortcut:     'high',
  select_all_shortcut: 'low',
  devtools_open:    'high',
  fullscreen_exit:  'medium',
  mouse_leave:      'low',
  clipboard_copy:   'medium'
};

// ── Violation Logger ──────────────────────────────────────────────────────────
function logViolation(type, detail = '') {
  if (submitted) return;

  const v = { type, timestamp: new Date().toISOString(), detail };
  violations.push(v);

  // Update sidebar counters
  updateCounter(type);

  // Show toast notification
  showToast(formatViolationType(type));

  console.warn(`[PROCTOR] Violation: ${type}`, detail);
}

function formatViolationType(type) {
  const labels = {
    tab_switch:          'Tab switch detected',
    window_blur:         'Window lost focus',
    window_resize:       'Window resized',
    right_click:         'Right-click blocked',
    copy_shortcut:       'Copy (Ctrl+C) blocked',
    paste_shortcut:      'Paste (Ctrl+V) blocked',
    cut_shortcut:        'Cut (Ctrl+X) blocked',
    select_all_shortcut: 'Select-All (Ctrl+A) detected',
    devtools_open:       'DevTools may be open',
    fullscreen_exit:     'Fullscreen exited',
    mouse_leave:         'Cursor left exam window',
    clipboard_copy:      'Content copied to clipboard'
  };
  return labels[type] || type;
}

function updateCounter(type) {
  // Map certain types to combined counter IDs
  const counterId = {
    copy_shortcut:       'cnt-copy',
    paste_shortcut:      'cnt-copy',
    cut_shortcut:        'cnt-copy',
    select_all_shortcut: 'cnt-copy',
    clipboard_copy:      'cnt-copy',
    tab_switch:          'cnt-tab_switch',
    window_blur:         'cnt-window_blur',
    window_resize:       'cnt-window_resize',
    right_click:         'cnt-right_click',
    devtools_open:       'cnt-devtools_open',
    fullscreen_exit:     'cnt-fullscreen_exit',
    mouse_leave:         'cnt-mouse_leave'
  }[type];

  if (counterId) {
    const el = document.getElementById(counterId);
    if (el) el.textContent = parseInt(el.textContent || '0') + 1;
  }
}

// ── Toast Notification ─────────────────────────────────────────────────────────
let toastTimeout = null;
function showToast(msg) {
  const toast = document.getElementById('violation-toast');
  const msgEl = document.getElementById('toast-msg');
  if (!toast || !msgEl) return;
  msgEl.textContent = msg;
  toast.classList.add('show');
  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove('show'), 3000);
}

// ═══════════════════════════════════════════════════════════════════════════════
// ── MONITORING MIDDLEWARE — ALL 8 TRIGGERS ────────────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════════

// 1. TAB SWITCH — detects when student switches to another tab
document.addEventListener('visibilitychange', () => {
  if (submitted) return;
  if (document.visibilityState === 'hidden') {
    logViolation('tab_switch', 'Student switched to another tab or minimized window');
  }
});

// 2. WINDOW BLUR — detects when the browser window itself loses focus
//    (e.g. switching to another application / Alt+Tab)
window.addEventListener('blur', () => {
  if (submitted) return;
  // Small delay to avoid double-logging with tab_switch
  setTimeout(() => {
    if (document.visibilityState === 'visible') {
      logViolation('window_blur', 'Browser window lost focus (alt-tab to another app)');
    }
  }, 200);
});

// 3. WINDOW RESIZE — flags if window becomes smaller than 80% of original size
const originalWidth  = window.innerWidth;
const originalHeight = window.innerHeight;
let resizeViolationCooldown = false;

window.addEventListener('resize', () => {
  if (submitted || resizeViolationCooldown) return;
  const wRatio = window.innerWidth  / originalWidth;
  const hRatio = window.innerHeight / originalHeight;
  if (wRatio < 0.80 || hRatio < 0.80) {
    logViolation('window_resize',
      `Window resized to ${window.innerWidth}x${window.innerHeight} (was ${originalWidth}x${originalHeight})`
    );
    // Cooldown: only log once per 3 seconds to avoid spam
    resizeViolationCooldown = true;
    setTimeout(() => { resizeViolationCooldown = false; }, 3000);
  }
});

// 4. RIGHT-CLICK — prevent context menu and log
document.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (submitted) return;
  logViolation('right_click', 'Right-click context menu attempted');
});

// 5. KEYBOARD SHORTCUTS — Ctrl+C, Ctrl+X, Ctrl+V, Ctrl+A
document.addEventListener('keydown', (e) => {
  if (submitted) return;
  if (!e.ctrlKey && !e.metaKey) return; // Only care about Ctrl/Cmd combos

  const key = e.key.toLowerCase();
  if (key === 'c') {
    e.preventDefault();
    logViolation('copy_shortcut', 'Ctrl+C (copy) detected and blocked');
  } else if (key === 'x') {
    e.preventDefault();
    logViolation('cut_shortcut', 'Ctrl+X (cut) detected and blocked');
  } else if (key === 'v') {
    e.preventDefault();
    logViolation('paste_shortcut', 'Ctrl+V (paste) detected and blocked');
  } else if (key === 'a') {
    // Don't prevent select-all completely (needed for radio), just log it
    logViolation('select_all_shortcut', 'Ctrl+A (select all) detected');
  } else if (key === 'u') {
    // View source attempt
    e.preventDefault();
    logViolation('copy_shortcut', 'Ctrl+U (view source) attempt blocked');
  } else if (key === 's') {
    e.preventDefault(); // Prevent save-as dialogs
  }
});

// 6. CLIPBOARD COPY — captures what text the student actually copied
document.addEventListener('copy', (e) => {
  if (submitted) return;
  const selected = window.getSelection ? window.getSelection().toString() : '';
  const snippet = selected ? selected.slice(0, 100) : '(unknown)';
  logViolation('clipboard_copy', `Text copied to clipboard: "${snippet}"`);
});

// 7. DEVTOOLS DETECTION — uses window size delta trick
//    When DevTools is open in docked mode, the window height shrinks noticeably
let devToolsCheckInterval = null;

function startDevToolsDetection() {
  const THRESHOLD = 160; // DevTools typically takes more than 160px
  let lastDetected = false;

  devToolsCheckInterval = setInterval(() => {
    if (submitted) {
      clearInterval(devToolsCheckInterval);
      return;
    }
    const heightDiff = window.outerHeight - window.innerHeight;
    const widthDiff  = window.outerWidth  - window.innerWidth;
    const isOpen = heightDiff > THRESHOLD || widthDiff > THRESHOLD;

    if (isOpen && !lastDetected) {
      logViolation('devtools_open', `DevTools likely open (height delta: ${heightDiff}px, width delta: ${widthDiff}px)`);
      lastDetected = true;
    } else if (!isOpen) {
      lastDetected = false;
    }
  }, 1500); // Check every 1.5 seconds
}

// 8a. FULLSCREEN EXIT — detect when student exits fullscreen mode
document.addEventListener('fullscreenchange', () => {
  if (submitted) return;
  if (!document.fullscreenElement) {
    logViolation('fullscreen_exit', 'Student exited fullscreen mode');
    // Show prompt again to re-enter
    document.getElementById('fullscreen-prompt').style.display = 'flex';
  } else {
    document.getElementById('fullscreen-prompt').style.display = 'none';
  }
});

// Same for vendor-prefixed versions
document.addEventListener('webkitfullscreenchange', () => {
  if (!document.webkitFullscreenElement && !submitted) {
    logViolation('fullscreen_exit', 'Student exited fullscreen mode (webkit)');
  }
});

// 8b. MOUSE LEAVE — detect when cursor leaves the exam window
//     Cooldown prevents spam when mouse briefly leaves
let mouseLeaveCooldown = false;
document.addEventListener('mouseleave', () => {
  if (submitted || mouseLeaveCooldown) return;
  logViolation('mouse_leave', 'Mouse cursor left the exam window');
  mouseLeaveCooldown = true;
  setTimeout(() => { mouseLeaveCooldown = false; }, 4000);
});

// ═══════════════════════════════════════════════════════════════════════════════
// ── EXAM TIMER ────────────────────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════════

function startTimer(seconds) {
  timeLeft = seconds;
  const timerEl = document.getElementById('timer');

  timerInterval = setInterval(() => {
    if (timeLeft <= 0) {
      clearInterval(timerInterval);
      autoSubmit(); // Time's up — auto-submit
      return;
    }
    timeLeft--;
    const mins = String(Math.floor(timeLeft / 60)).padStart(2, '0');
    const secs = String(timeLeft % 60).padStart(2, '0');
    timerEl.textContent = `${mins}:${secs}`;

    // Visual warning states
    if (timeLeft <= 300) timerEl.className = 'timer-display warning'; // 5 min
    if (timeLeft <= 60)  timerEl.className = 'timer-display danger';  // 1 min
  }, 1000);
}

function autoSubmit() {
  showToast('Time is up! Auto-submitting...');
  setTimeout(confirmSubmit, 1500);
}

// ═══════════════════════════════════════════════════════════════════════════════
// ── EXAM CONTENT RENDERING ────────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════════

function renderQuestions(questions) {
  const col = document.getElementById('questions-col');
  col.innerHTML = '';

  questions.forEach((q, i) => {
    const card = document.createElement('div');
    card.className = 'question-card';
    card.innerHTML = `
      <div class="question-number">Question ${i + 1} of ${questions.length}</div>
      <div class="question-text">${escapeHtml(q.text)}</div>
      <ul class="options-list">
        ${q.options.map((opt, j) => `
          <li>
            <label class="option-label" id="label-${i}-${j}">
              <input type="radio" name="q${i}" value="${j}" onchange="selectOption(${i}, ${j})" />
              ${escapeHtml(opt)}
            </label>
          </li>
        `).join('')}
      </ul>
    `;
    col.appendChild(card);
  });
}

function selectOption(questionIndex, optionIndex) {
  // Remove selected class from all options in this question
  for (let j = 0; j < 4; j++) {
    const lbl = document.getElementById(`label-${questionIndex}-${j}`);
    if (lbl) lbl.classList.remove('selected');
  }
  // Add selected class to chosen option
  const chosen = document.getElementById(`label-${questionIndex}-${optionIndex}`);
  if (chosen) chosen.classList.add('selected');
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}

function collectAnswers() {
  return examQuestions.map((_, i) => {
    const selected = document.querySelector(`input[name="q${i}"]:checked`);
    return selected ? parseInt(selected.value) : -1;
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// ── SUBMIT LOGIC ──────────────────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════════

function submitExam() {
  if (submitted) return;
  const answers = collectAnswers();
  const unanswered = answers.filter(a => a === -1).length;
  const msg = unanswered > 0
    ? `You have ${unanswered} unanswered question(s). Are you sure you want to submit?`
    : 'Are you sure you want to submit your exam?';
  document.getElementById('confirm-msg').textContent = msg;
  document.getElementById('confirm-modal').classList.add('open');
}

function closeConfirm() {
  document.getElementById('confirm-modal').classList.remove('open');
}

async function confirmSubmit() {
  if (submitted) return;
  submitted = true;

  // Disable controls
  clearInterval(timerInterval);
  clearInterval(devToolsCheckInterval);
  document.getElementById('confirm-submit-btn').textContent = 'Submitting...';
  document.getElementById('confirm-submit-btn').disabled = true;
  document.getElementById('cancel-submit-btn').disabled = true;

  const answers = collectAnswers();

  try {
    const res = await fetch('/api/exam/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ sessionId, answers, violations })
    });

    const data = await res.json();

    if (!res.ok) {
      alert(data.error || 'Submission failed. Please contact your invigilator.');
      submitted = false;
      return;
    }

    // Save session ID for report page to fetch
    localStorage.setItem('lastSessionId', data.sessionId);

    // Exit fullscreen before redirecting
    if (document.fullscreenElement) {
      try { await document.exitFullscreen(); } catch (_) {}
    }

    window.location.href = '/report.html';
  } catch (err) {
    alert('Network error during submission. Please contact your invigilator.');
    submitted = false;
    document.getElementById('confirm-submit-btn').textContent = 'Submit Now';
    document.getElementById('confirm-submit-btn').disabled = false;
    document.getElementById('cancel-submit-btn').disabled = false;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// ── FULLSCREEN + INIT ─────────────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════════

async function enterFullscreen() {
  try {
    await document.documentElement.requestFullscreen();
  } catch (err) {
    // Some browsers block fullscreen — log but don't block the exam
    console.warn('Fullscreen not granted:', err.message);
  }
  document.getElementById('fullscreen-prompt').style.display = 'none';
  document.getElementById('exam-content').style.display = 'block';
  document.getElementById('loading-state').style.display = 'none';
}

// Setup fullscreen enter button
document.getElementById('enter-fullscreen-btn').addEventListener('click', enterFullscreen);

async function initExam() {
  // Show name in nav
  document.getElementById('student-name').textContent = userName;

  try {
    // 1. Fetch exam questions
    const examRes = await fetch('/api/exam/questions', {
      headers: { 'Authorization': `Bearer ${token}` }
    });

    if (!examRes.ok) {
      const err = await examRes.json();
      throw new Error(err.error || 'Failed to load exam');
    }

    const examData = await examRes.json();
    examQuestions = examData.questions;
    document.getElementById('exam-title-nav').textContent = examData.title;

    // 2. Start exam session
    const startRes = await fetch('/api/exam/start', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      }
    });

    if (!startRes.ok) {
      const err = await startRes.json();
      throw new Error(err.error || 'Failed to start exam');
    }

    const startData = await startRes.json();
    sessionId = startData.sessionId;
    examDuration = (startData.duration || 30) * 60;

    // 3. Render questions
    renderQuestions(examQuestions);

    // 4. Show fullscreen prompt
    document.getElementById('loading-state').style.display = 'none';
    document.getElementById('fullscreen-prompt').style.display = 'flex';

    // 5. Start timer and DevTools detection (even before fullscreen)
    startTimer(examDuration);
    startDevToolsDetection();

  } catch (err) {
    document.getElementById('loading-state').innerHTML = `
      <div class="text-center" style="padding:2rem;">
        <div style="font-size:2.5rem; margin-bottom:1rem;">😕</div>
        <h2>Could not load exam</h2>
        <p class="mt-1 text-muted">${err.message}</p>
        <button class="btn btn-primary mt-3" onclick="window.location.reload()">Retry</button>
      </div>
    `;
  }
}

// ── Start ─────────────────────────────────────────────────────────────────────
initExam();
