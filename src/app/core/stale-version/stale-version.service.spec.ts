import { TestBed } from '@angular/core/testing';
import { NavigationError, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { WindowRef } from '../window/window-ref.service';
import { StaleVersionService, isStaleChunkError } from './stale-version.service';

describe('StaleVersionService', () => {
  let events: Subject<unknown>;
  let store: Record<string, string>;
  let assign: jasmine.Spy;

  beforeEach(() => {
    events = new Subject();
    store = {};
    assign = jasmine.createSpy('assign');
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { events } },
        {
          provide: WindowRef,
          useValue: {
            nativeWindow: {
              location: { assign },
              sessionStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => (store[k] = v) },
            },
          },
        },
      ],
    });
    TestBed.inject(StaleVersionService);
  });

  it('recognizes the errors of a missing page file', () => {
    expect(isStaleChunkError(new Error('Failed to fetch dynamically imported module: https://x/chunk-ABC.js'))).toBeTrue();
    expect(isStaleChunkError({ message: 'Loading chunk 123 failed.' })).toBeTrue();
    expect(isStaleChunkError(new Error('Cannot read properties of undefined'))).toBeFalse();
  });

  it('opens the requested address again, only once', () => {
    const error = new Error('Failed to fetch dynamically imported module');
    events.next(new NavigationError(1, '/product/37', error));
    events.next(new NavigationError(2, '/product/37', error));
    expect(assign).toHaveBeenCalledOnceWith('/product/37');
  });

  it('other navigation errors do nothing', () => {
    events.next(new NavigationError(1, '/cart', new Error('boom')));
    expect(assign).not.toHaveBeenCalled();
  });
});
