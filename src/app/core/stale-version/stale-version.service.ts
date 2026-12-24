import { DestroyRef, Injectable, inject } from '@angular/core';
import { NavigationError, Router } from '@angular/router';
import { WindowRef } from '../window/window-ref.service';

const KEY = 'drakarys_stale_reload';

/** Errors the browser gives when a page file of an older version is no longer on the server. */
export function isStaleChunkError(error: unknown): boolean {
  const text = String((error as { message?: string } | null)?.message ?? error ?? '');
  return /Loading chunk [\w-]+ failed|ChunkLoadError|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i.test(text);
}

/**
 * After a new version is published, a tab that stayed open still asks for the files of the
 * old one, which no longer exist. Then the requested address is opened again (only once per
 * address and visit), so the visitor gets the new version instead of a page that does nothing.
 */
@Injectable({ providedIn: 'root' })
export class StaleVersionService {
  private readonly windowRef = inject(WindowRef);

  constructor() {
    const subscription = inject(Router).events.subscribe(event => {
      if (event instanceof NavigationError && isStaleChunkError(event.error)) this.reload(event.url);
    });
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
  }

  reload(url: string): void {
    const win = this.windowRef.nativeWindow;
    try {
      if (win.sessionStorage.getItem(KEY) === url) return;
      win.sessionStorage.setItem(KEY, url);
    } catch {
      return; // without sessionStorage there is no way to avoid a loop: do nothing
    }
    win.location.assign(url);
  }
}
