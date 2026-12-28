// Delivery location of the order (spec 09, 4.7): the customer's current position or a
// Google Maps link pasted in "Zona o dirección". Same privacy as the name: only in
// sessionStorage, never in the database, the console, the page address or analytics.

/** Longest Google Maps link accepted. A longer one is not cut (that would break it): it is ignored. */
export const MAP_LINK_MAX = 500;
/** Worse than this, the customer is asked to check the position on the map. */
export const ACCURACY_WARNING_M = 100;
export const LOCATE_TIMEOUT_MS = 10_000;

export interface GpsPosition {
  lat: number;
  lng: number;
  /** Meters, as the browser gives them. */
  accuracy: number;
}

/** The last one the customer set wins when there are both. */
export type LocationSource = 'gps' | 'link';

const GOOGLE_HOST = /^(www\.)?google\.(com|[a-z]{2}|com\.[a-z]{2}|co\.[a-z]{2})$/;
const MAPS_HOST = /^maps\.google\.(com|[a-z]{2}|com\.[a-z]{2}|co\.[a-z]{2})$/;

/** Only https Google Maps links: maps.app.goo.gl, goo.gl/maps, maps.google.*, google.* /maps. */
export function isMapsLink(text: string): boolean {
  // eslint-disable-next-line no-control-regex
  if (text.length > MAP_LINK_MAX || /[\s\u0000-\u001f\u007f-\u009f]/.test(text)) return false;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
  const host = url.hostname.toLowerCase();
  if (host === 'maps.app.goo.gl') return url.pathname.length > 1;
  if (host === 'goo.gl') return url.pathname.startsWith('/maps/');
  if (MAPS_HOST.test(host)) return true;
  return GOOGLE_HOST.test(host) && (url.pathname === '/maps' || url.pathname.startsWith('/maps/'));
}

export interface ZoneParts {
  /** The text without links (it is cleaned and cut later, with the rest of the customer's text). */
  text: string;
  /** The first Google Maps link, untouched. */
  link: string | null;
  /** There was a link that is not from Google Maps: it is left out of the message. */
  otherLink: boolean;
}

/**
 * Takes the links out of "Zona o dirección" before any cleaning, so that the cleaning
 * (which removes `_` and `~`) and the length limit never touch a link.
 */
export function splitZone(zone: string): ZoneParts {
  let link: string | null = null;
  let otherLink = false;
  const text = zone.replace(/https?:\/\/[^\s]+/gi, found => {
    // A link pasted at the end of a sentence: the punctuation is not part of it.
    const candidate = found.replace(/[.,;:!?)\]]+$/, '');
    if (!link && isMapsLink(candidate)) link = candidate;
    else otherLink = true;
    return ' ';
  });
  return { text, link, otherLink };
}

/** Removes the Google Maps link from the zone, keeping the rest of what was written. */
export function removeLink(zone: string, link: string): string {
  return zone.split(link).join(' ').replace(/\s+/g, ' ').trim();
}

/** A Google Maps search link for a position (6 decimals: about 10 cm). */
export function gpsLink(position: GpsPosition): string {
  return `https://www.google.com/maps/search/?api=1&query=${position.lat.toFixed(6)},${position.lng.toFixed(6)}`;
}

/**
 * Asks the browser for the current position. Fails when there is no permission, when the
 * browser cannot, and after 10 s (also when the permission question is left unanswered).
 */
export function locate(geolocation: Geolocation | undefined, timeoutMs = LOCATE_TIMEOUT_MS): Promise<GpsPosition> {
  return new Promise((resolve, reject) => {
    if (!geolocation) {
      reject(new Error('unavailable'));
      return;
    }
    let done = false;
    const timer = setTimeout(() => finish(() => reject(new Error('timeout'))), timeoutMs);
    function finish(action: () => void): void {
      if (done) return;
      done = true;
      clearTimeout(timer);
      action();
    }
    try {
      geolocation.getCurrentPosition(
        p => finish(() => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy })),
        () => finish(() => reject(new Error('denied'))),
        { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 },
      );
    } catch {
      finish(() => reject(new Error('unavailable')));
    }
  });
}
