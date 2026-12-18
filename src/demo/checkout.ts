/*
 * Demo mode: a stand-in for Razorpay checkout. PayQuoteModal finds `window.Razorpay` already set,
 * so the real script is never loaded and no money moves. "Pay" calls the same success handler.
 */
interface CheckoutOptions {
  amount?: number;
  currency?: string;
  order_id?: string;
  description?: string;
  handler?: (res: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => void;
  modal?: { ondismiss?: () => void };
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, style: Partial<CSSStyleDeclaration>, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  Object.assign(node.style, style);
  // The app's dark theme recolours text; keep the dialog readable on its white card.
  if (style.color) node.style.setProperty('color', style.color, 'important');
  if (text) node.textContent = text;
  return node;
}

const money = (minor: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(minor / 100);

class DemoCheckout {
  private readonly opts: CheckoutOptions;

  constructor(opts: CheckoutOptions) {
    this.opts = opts;
  }

  open(): void {
    const opts = this.opts;
    const overlay = el('div', {
      position: 'fixed',
      inset: '0',
      zIndex: '2147483000',
      background: 'rgba(15,23,42,0.55)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '16px',
      fontFamily: 'inherit',
    });
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Demo payment');

    const card = el('div', {
      background: '#fff',
      color: '#0f172a',
      borderRadius: '16px',
      padding: '20px',
      width: '100%',
      maxWidth: '360px',
      boxShadow: '0 20px 50px rgba(0,0,0,0.25)',
    });
    card.append(
      el('p', { margin: '0', fontSize: '12px', fontWeight: '700', color: '#D95236', textTransform: 'uppercase', letterSpacing: '0.04em' }, 'Demo payment'),
      el('p', { margin: '8px 0 0', fontSize: '24px', fontWeight: '800', color: '#0f172a' }, money(opts.amount ?? 0)),
      el('p', { margin: '4px 0 0', fontSize: '13px', color: '#475569' }, opts.description ?? ''),
      el('p', { margin: '12px 0 0', fontSize: '12px', color: '#64748b' }, 'This is demo mode. No card is needed and no money moves.'),
    );

    const row = el('div', { display: 'flex', gap: '8px', marginTop: '16px' });
    const button = (label: string, primary: boolean) =>
      el('button', {
        flex: '1',
        minHeight: '44px',
        borderRadius: '12px',
        border: primary ? '0' : '1px solid #cbd5e1',
        background: primary ? '#EE6B50' : '#fff',
        color: primary ? '#fff' : '#0f172a',
        fontWeight: '700',
        fontSize: '14px',
        cursor: 'pointer',
      }, label);
    const cancel = button('Cancel', false);
    const pay = button(`Pay ${money(opts.amount ?? 0)}`, true);
    cancel.type = pay.type = 'button';
    row.append(cancel, pay);
    card.append(row);
    overlay.append(card);

    const close = () => overlay.remove();
    cancel.addEventListener('click', () => {
      close();
      opts.modal?.ondismiss?.();
    });
    pay.addEventListener('click', () => {
      close();
      const stamp = Date.now().toString(36);
      opts.handler?.({
        razorpay_payment_id: `pay_demo_${stamp}`,
        razorpay_order_id: opts.order_id ?? '',
        razorpay_signature: `sig_demo_${stamp}`,
      });
    });
    document.body.append(overlay);
    pay.focus();
  }
}

export function installDemoCheckout(): void {
  (window as unknown as { Razorpay?: unknown }).Razorpay = DemoCheckout;
}
