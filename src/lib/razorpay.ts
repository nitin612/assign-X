const RAZORPAY_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

export interface RazorpayInstance {
  open: () => void;
}

export type RazorpayConstructor = new (opts: Record<string, unknown>) => RazorpayInstance;

let inFlight: Promise<RazorpayConstructor> | null = null;

function getWindowRazorpay(): RazorpayConstructor | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
}

/**
 * Loads Razorpay checkout.js on demand. Cleans up failed promises/tags so the user
 * can retry cleanly after transient network failures.
 */
export function loadRazorpayScript(timeoutMs = 15_000): Promise<RazorpayConstructor> {
  const existing = getWindowRazorpay();
  if (existing) return Promise.resolve(existing);
  if (inFlight) return inFlight;

  inFlight = new Promise<RazorpayConstructor>((resolve, reject) => {
    if (typeof document === 'undefined') {
      inFlight = null;
      reject(new Error('Razorpay checkout is only available in a browser.'));
      return;
    }

    const old = document.querySelector<HTMLScriptElement>(`script[src="${RAZORPAY_SCRIPT_URL}"]`);
    if (old) old.remove();

    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT_URL;
    script.async = true;

    const timer = window.setTimeout(() => {
      script.remove();
      inFlight = null;
      reject(new Error('Payment gateway took too long to load. Please retry.'));
    }, timeoutMs);

    script.onload = () => {
      window.clearTimeout(timer);
      const ctor = getWindowRazorpay();
      if (ctor) {
        resolve(ctor);
      } else {
        script.remove();
        inFlight = null;
        reject(new Error('Payment gateway did not initialize. Please retry.'));
      }
    };

    script.onerror = () => {
      window.clearTimeout(timer);
      script.remove();
      inFlight = null;
      reject(new Error('Could not load the payment gateway script. Check your connection and retry.'));
    };

    document.head.appendChild(script);
  });

  return inFlight;
}
