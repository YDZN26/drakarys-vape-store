import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

const HISTORY_MARK = 'dkSearchPanel';

/**
 * Opens and closes the search panel (spec 09, 4.6).
 * Opening adds a history entry with the SAME address, so the phone's back button
 * closes the panel without leaving the page and the URL never changes.
 */
@Injectable({ providedIn: 'root' })
export class SearchPanelService {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);

  readonly isOpen = signal(false);

  private historyEntryAdded = false;
  private returnFocusTo: HTMLElement | null = null;

  constructor() {
    const win = this.document.defaultView;
    const onPopState = () => {
      if (this.isOpen()) {
        // Back button: the browser already removed our entry.
        this.historyEntryAdded = false;
        this.finishClose(true);
      }
    };
    win?.addEventListener('popstate', onPopState);
    inject(DestroyRef).onDestroy(() => win?.removeEventListener('popstate', onPopState));
  }

  open(trigger?: HTMLElement | null): void {
    if (this.isOpen()) return;
    this.returnFocusTo = trigger ?? (this.document.activeElement as HTMLElement | null);
    const history = this.document.defaultView?.history;
    if (history) {
      history.pushState({ ...(history.state ?? {}), [HISTORY_MARK]: true }, '', this.document.location.href);
      this.historyEntryAdded = true;
    }
    this.isOpen.set(true);
  }

  /** X, Escape or a tap outside: close and drop the extra history entry. */
  close(): void {
    if (!this.isOpen()) return;
    const goBack = this.historyEntryAdded;
    this.historyEntryAdded = false;
    this.finishClose(true);
    if (goBack) {
      this.document.defaultView?.history.back();
    }
  }

  /** Leave the panel for another page; the extra history entry is replaced, not kept. */
  navigateTo(url: string): Promise<boolean> {
    const replaceUrl = this.historyEntryAdded;
    this.historyEntryAdded = false;
    this.finishClose(false);
    return this.router.navigateByUrl(url, { replaceUrl });
  }

  private finishClose(restoreFocus: boolean): void {
    this.isOpen.set(false);
    const target = this.returnFocusTo;
    this.returnFocusTo = null;
    if (restoreFocus && target?.isConnected) {
      setTimeout(() => target.focus());
    }
  }
}
