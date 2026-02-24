/* login.js — handles login and registration form submission */

const API = '';  // Same origin — no base URL needed

function showAlert(msg, type = 'error') {
  const el = document.getElementById('alert');
  el.textContent = msg;
  el.className = `alert alert-${type} show`;
}

function hideAlert() {
  const el = document.getElementById('alert');
  el.className = 'alert';
}

function switchTab(tab) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
  document.getElementById(`tab-${tab}-btn`).classList.add('active');
  document.getElementById(`tab-${tab}`).classList.add('active');
  hideAlert();
}

function setLoading(btnId, loading) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  btn.disabled = loading;
  btn.textContent = loading ? 'Please wait...' : (btnId === 'login-btn' ? 'Login' : 'Create Account');
}

async function handleLogin(e) {
  e.preventDefault();
  hideAlert();
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;

  if (!email || !password) {
    return showAlert('Please enter your email and password.');
  }

  setLoading('login-btn', true);
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();

    if (!res.ok) {
      return showAlert(data.error || 'Login failed. Please try again.');
    }

    // Store auth data
    localStorage.setItem('token', data.token);
    localStorage.setItem('role', data.role);
    localStorage.setItem('userName', data.name);

    // Redirect based on role
    if (data.role === 'invigilator') {
      window.location.href = '/dashboard.html';
    } else {
      window.location.href = '/exam.html';
    }
  } catch (err) {
    showAlert('Network error. Is the server running?');
  } finally {
    setLoading('login-btn', false);
  }
}

async function handleRegister(e) {
  e.preventDefault();
  hideAlert();
  const name = document.getElementById('reg-name').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  const role = document.getElementById('reg-role').value;

  if (!name || !email || !password) {
    return showAlert('All fields are required.');
  }
  if (password.length < 6) {
    return showAlert('Password must be at least 6 characters.');
  }

  setLoading('register-btn', true);
  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, role })
    });

    const data = await res.json();

    if (!res.ok) {
      return showAlert(data.error || 'Registration failed.');
    }

    // Store auth data
    localStorage.setItem('token', data.token);
    localStorage.setItem('role', data.role);
    localStorage.setItem('userName', data.name);

    showAlert('Account created! Redirecting...', 'success');
    setTimeout(() => {
      if (data.role === 'invigilator') {
        window.location.href = '/dashboard.html';
      } else {
        window.location.href = '/exam.html';
      }
    }, 800);
  } catch (err) {
    showAlert('Network error. Is the server running?');
  } finally {
    setLoading('register-btn', false);
  }
}

// Redirect if already logged in
(function checkAuth() {
  const token = localStorage.getItem('token');
  const role = localStorage.getItem('role');
  if (token && role) {
    window.location.href = role === 'invigilator' ? '/dashboard.html' : '/exam.html';
  }
})();
