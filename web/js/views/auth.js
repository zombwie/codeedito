import { api } from '../api.js';
import { h, clear, toast } from '../util.js';

export function renderAuth(root, onLoggedIn) {
  let mode = 'login';

  const render = () => {
    clear(root);
    const card = mode === 'login' ? loginCard() : signupCard();
    root.appendChild(h('div', { class: 'auth-shell' }, card));
  };

  const loginCard = () => {
    const form = h('form', { onSubmit: async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      try {
        await api.post('/api/auth/login', { email: f.get('email'), password: f.get('password') });
        await onLoggedIn();
      } catch (err) {
        toast(err.body?.error || err.message || 'login failed', 'error');
      }
    } }, [
      h('div', { class: 'field' }, [h('label', {}, 'Email'), h('input', { type: 'email', name: 'email', required: true, autocomplete: 'email' })]),
      h('div', { class: 'field' }, [h('label', {}, 'Password'), h('input', { type: 'password', name: 'password', required: true, autocomplete: 'current-password' })]),
      h('button', { class: 'btn primary', style: { width: '100%', justifyContent: 'center' }, type: 'submit' }, 'Sign in'),
      h('div', { style: { marginTop: '12px', textAlign: 'center' } }, [
        h('a', { href: '#', onClick: (e) => { e.preventDefault(); forgotFlow(); } }, 'Forgot password?'),
      ]),
    ]);
    return h('div', { class: 'auth-card' }, [
      h('div', { class: 'brand' }, [h('div', { class: 'logo-mark' }, h('span', {}, 'R')), h('h2', {}, 'Welcome back')]),
      h('p', {}, 'Sign in to your RustBuddy dashboard.'),
      form,
      h('hr', { style: { borderColor: 'var(--line)', margin: '16px 0' } }),
      h('p', { style: { textAlign: 'center', fontSize: '13px' } }, ['New to RustBuddy? ', h('a', { href: '#', onClick: (e) => { e.preventDefault(); mode = 'signup'; render(); } }, 'Create an account')]),
    ]);
  };

  const signupCard = () => {
    const form = h('form', { onSubmit: async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      try {
        await api.post('/api/auth/signup', { email: f.get('email'), password: f.get('password'), display_name: f.get('display_name') });
        await onLoggedIn();
      } catch (err) {
        toast(err.body?.error || err.message || 'signup failed', 'error');
      }
    } }, [
      h('div', { class: 'field' }, [h('label', {}, 'Display name'), h('input', { name: 'display_name', placeholder: 'How should we call you?' })]),
      h('div', { class: 'field' }, [h('label', {}, 'Email'), h('input', { type: 'email', name: 'email', required: true, autocomplete: 'email' })]),
      h('div', { class: 'field' }, [h('label', {}, 'Password'), h('input', { type: 'password', name: 'password', required: true, minlength: 8, autocomplete: 'new-password' })]),
      h('button', { class: 'btn primary', style: { width: '100%', justifyContent: 'center' }, type: 'submit' }, 'Create account'),
    ]);
    return h('div', { class: 'auth-card' }, [
      h('div', { class: 'brand' }, [h('div', { class: 'logo-mark' }, h('span', {}, 'R')), h('h2', {}, 'Get started')]),
      h('p', {}, 'Create your free RustBuddy account.'),
      form,
      h('hr', { style: { borderColor: 'var(--line)', margin: '16px 0' } }),
      h('p', { style: { textAlign: 'center', fontSize: '13px' } }, ['Have an account? ', h('a', { href: '#', onClick: (e) => { e.preventDefault(); mode = 'login'; render(); } }, 'Sign in')]),
    ]);
  };

  function forgotFlow() {
    const email = prompt('Enter your email and we will send a reset link:');
    if (!email) return;
    api.post('/api/auth/forgot', { email }).then(() => toast('If an account exists, a reset link was sent.', 'success')).catch(() => toast('Request failed', 'error'));
  }

  render();
}
