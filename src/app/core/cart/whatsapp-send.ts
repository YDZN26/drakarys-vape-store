// Opening WhatsApp with the order (spec 09, 9.57–9.58). Browsers allow a new window only
// in the same tap, so when the prices must be read again first, an "Abriendo WhatsApp…"
// window is opened right away and sent to WhatsApp afterwards. The address with the
// message is never logged.

/** Data read less than this long ago is sent without reading it again. */
export const FRESH_ENOUGH_MS = 60_000;
/** A new reading slower than this closes the waiting window and offers "Reintentar". */
export const CHECK_TIMEOUT_MS = 8_000;
/** sessionStorage: WhatsApp was opened in this tab ("Ya envié mi pedido, vaciar carrito"). */
export const ORDER_OPENED_KEY = 'drakarys_order_opened';

/** Opens WhatsApp in a new window; null when the browser blocked it. */
export function openWhatsAppWindow(view: Window, url: string): Window | null {
  const opened = view.open(url, '_blank');
  if (opened) opened.opener = null;
  return opened;
}

/** The waiting window, never blank: "Abriendo WhatsApp…". null when the browser blocked it. */
export function openWaitingWindow(view: Window, text: string, lang: 'es' | 'en'): Window | null {
  const waiting = view.open('', '_blank');
  if (!waiting) return null;
  try {
    const doc = waiting.document;
    doc.documentElement.lang = lang;
    doc.title = text;
    doc.body.style.cssText =
      'margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font:600 20px system-ui,sans-serif;color:#10131f;background:#ffffff';
    doc.body.textContent = text;
  } catch {
    // The window is usable even if its text could not be written.
  }
  waiting.opener = null;
  return waiting;
}

/** Resolves true when the work finished in time, false after `ms`. */
export function withinTime(work: Promise<unknown>, ms: number): Promise<boolean> {
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(false), ms);
    work.then(
      () => (clearTimeout(timer), resolve(true)),
      () => (clearTimeout(timer), resolve(true)),
    );
  });
}

/** What the preview shows: WhatsApp's bold (*text*) and list ("* ") as they will be seen. */
export interface PreviewLine {
  bullet: boolean;
  parts: { text: string; bold: boolean }[];
}

export function previewLines(message: string): PreviewLine[] {
  return message.split('\n').map(raw => {
    const bullet = raw.startsWith('* ');
    const line = bullet ? raw.slice(2) : raw;
    const parts: PreviewLine['parts'] = [];
    const bold = /\*([^*\s](?:[^*]*[^*\s])?)\*/g;
    let last = 0;
    for (let m = bold.exec(line); m; m = bold.exec(line)) {
      if (m.index > last) parts.push({ text: line.slice(last, m.index), bold: false });
      parts.push({ text: m[1], bold: true });
      last = m.index + m[0].length;
    }
    if (last < line.length) parts.push({ text: line.slice(last), bold: false });
    return { bullet, parts };
  });
}
