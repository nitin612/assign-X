/* Demo mode: a slim notice so nobody mistakes sample data for real work. Built with DOM APIs, outside React. */
import { resetState } from './store';

const HIDE_KEY = 'assignx.demo.bannerHidden';
const SIGN_IN_PATHS = ['/login', '/auth', '/create', '/work/new'];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, style: Partial<CSSStyleDeclaration>, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  Object.assign(node.style, style);
  if (text) node.textContent = text;
  return node;
}

function readHidden(): boolean {
  try {
    return sessionStorage.getItem(HIDE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeHidden(hidden: boolean): void {
  try {
    if (hidden) sessionStorage.setItem(HIDE_KEY, '1');
    else sessionStorage.removeItem(HIDE_KEY);
  } catch {
    /* ignore */
  }
}

const linkButton = (label: string) => {
  const b = el('button', {
    background: 'transparent',
    border: '0',
    color: '#fff',
    textDecoration: 'underline',
    font: 'inherit',
    fontWeight: '700',
    cursor: 'pointer',
    padding: '4px 2px',
  }, label);
  b.type = 'button';
  return b;
};

export function mountDemoBanner(): void {
  if (document.getElementById('assignx-demo-banner')) return;

  const bar = el('div', {
    position: 'fixed',
    left: '10px',
    right: '10px',
    bottom: '10px',
    margin: '0 auto',
    width: 'fit-content',
    zIndex: '2147482000',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '6px 10px 6px 14px',
    borderRadius: '999px',
    background: 'rgba(15,23,42,0.92)',
    color: '#fff',
    fontSize: '12px',
    lineHeight: '1.35',
    boxShadow: '0 6px 20px rgba(0,0,0,0.2)',
    fontFamily: 'inherit',
  });
  bar.id = 'assignx-demo-banner';
  bar.setAttribute('role', 'status');

  const text = el('span', {});
  const reset = linkButton('Reset');
  reset.title = 'Start again with fresh sample data';
  const hide = linkButton('Hide');
  const chip = linkButton('Demo');
  Object.assign(chip.style, { textDecoration: 'none', padding: '2px 6px' });
  chip.title = 'Show demo mode notice';

  const render = () => {
    const hidden = readHidden();
    const signIn = SIGN_IN_PATHS.some((p) => window.location.pathname.startsWith(p));
    text.textContent = signIn
      ? 'Demo mode: sign in with demo@assignx.in and any 6-digit code, or any password.'
      : 'Demo mode: sample data, nothing is real.';
    text.style.display = reset.style.display = hide.style.display = hidden ? 'none' : '';
    chip.style.display = hidden ? '' : 'none';
    bar.style.padding = hidden ? '4px 8px' : '6px 10px 6px 14px';
  };

  reset.addEventListener('click', () => {
    resetState();
    window.location.reload();
  });
  hide.addEventListener('click', () => {
    writeHidden(true);
    render();
  });
  chip.addEventListener('click', () => {
    writeHidden(false);
    render();
  });

  bar.append(chip, text, reset, hide);
  document.body.append(bar);
  render();

  // The app routes with the History API; keep the sign-in hint in step with the page.
  let last = window.location.pathname;
  window.setInterval(() => {
    if (window.location.pathname !== last) {
      last = window.location.pathname;
      render();
    }
  }, 500);
}
