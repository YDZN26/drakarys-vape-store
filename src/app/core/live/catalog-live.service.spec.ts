import { DOCUMENT } from '@angular/common';
import { EnvironmentInjector, createEnvironmentInjector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CategoryService } from '../../catalog/services/category.service';
import { AgeGateService } from '../age-gate/age-gate.service';
import { CatalogStatus, CatalogStore, RefreshPart } from '../catalog-data/catalog-store.service';
import { CatalogLiveService, HIDDEN_CLOSE_MS, POLL_MS, RETRY_MS, START_DELAY_MS } from './catalog-live.service';
import { LIVE_CLOCK, LIVE_TRANSPORT } from './live-transport';
import { MIN_GAP_MS, QUIET_MS, SPREAD_MS } from './refresh-queue';
import { FakeLiveClock, FakeLiveTransport, settle } from './testing/fake-live';

class FakeDocument extends EventTarget {
  visibilityState: 'visible' | 'hidden' = 'visible';
  readonly defaultView = Object.assign(new EventTarget(), { navigator: { onLine: true } });
}

/** With chance 0.5, a signal is read 2 + 1.5 = 3.5 seconds later. */
const JOIN_MS = QUIET_MS + 0.5 * SPREAD_MS;

describe('CatalogLiveService (spec 09, 9.85)', () => {
  let clock: FakeLiveClock;
  let transport: FakeLiveTransport;
  let doc: FakeDocument;
  let status: ReturnType<typeof signal<CatalogStatus>>;
  let readAt: ReturnType<typeof signal<number>>;
  let refresh: jasmine.Spy;
  let categories: jasmine.Spy;
  let pending: ReturnType<typeof signal<boolean>>;
  let verified: boolean;
  let injector: EnvironmentInjector;
  let live: CatalogLiveService;

  const create = (t: FakeLiveTransport = transport): { injector: EnvironmentInjector; live: CatalogLiveService } => {
    const env = createEnvironmentInjector(
      [
        { provide: DOCUMENT, useValue: doc },
        { provide: LIVE_CLOCK, useValue: clock },
        { provide: LIVE_TRANSPORT, useValue: t },
        { provide: CatalogStore, useValue: { status, readAt, refresh } },
        { provide: CategoryService, useValue: { refresh: categories } },
        { provide: AgeGateService, useValue: { pending, isVerified: () => verified } },
        CatalogLiveService,
      ],
      TestBed.inject(EnvironmentInjector),
    );
    return { injector: env, live: env.get(CatalogLiveService) };
  };
  /** What each reading asked for. */
  const reads = () => refresh.calls.all().map(c => Array.from(c.args[0] as Set<RefreshPart>).sort().join('+'));
  const setVisible = (visible: boolean) => {
    doc.visibilityState = visible ? 'visible' : 'hidden';
    doc.dispatchEvent(new Event('visibilitychange'));
  };
  const connected = async () => {
    live.start();
    TestBed.tick();
    await clock.advance(START_DELAY_MS);
  };

  beforeEach(() => {
    clock = new FakeLiveClock();
    transport = new FakeLiveTransport();
    doc = new FakeDocument();
    status = signal<CatalogStatus>('ready');
    readAt = signal(clock.time);
    refresh = jasmine.createSpy('refresh').and.callFake(() => {
      readAt.set(clock.time);
      return Promise.resolve();
    });
    categories = jasmine.createSpy('categories refresh').and.returnValue(Promise.resolve());
    pending = signal(false);
    verified = true;
    ({ injector, live } = create());
  });

  afterEach(() => {
    if (!(injector as unknown as { destroyed: boolean }).destroyed) injector.destroy();
  });

  describe('connection', () => {
    it('only after the page is shown, then a moment later: it never delays the first load', async () => {
      TestBed.tick();
      await clock.advance(60_000);
      expect(transport.opened).toBe(0);
      live.start();
      TestBed.tick();
      await clock.advance(START_DELAY_MS - 1);
      expect(transport.opened).toBe(0);
      await clock.advance(1);
      expect(transport.opened).toBe(1);
      expect(live.state()).toBe('live');
    });

    it('waits for the first reading of the page to finish', async () => {
      status.set('loading');
      await connected();
      await clock.advance(2000);
      expect(transport.opened).toBe(0);
      status.set('ready');
      await clock.advance(500);
      expect(transport.opened).toBe(1);
    });

    it('only once the age is confirmed', async () => {
      verified = false;
      pending.set(true);
      await connected();
      await clock.advance(10_000);
      expect(transport.opened).toBe(0);
      verified = true;
      pending.set(false);
      TestBed.tick();
      await clock.advance(START_DELAY_MS);
      expect(transport.opened).toBe(1);
    });

    it('one connection per tab, however many times it is started', async () => {
      await connected();
      live.start();
      live.start();
      TestBed.tick();
      await clock.advance(START_DELAY_MS * 3);
      expect(transport.opened).toBe(1);
      expect(transport.open_).toBe(1);
    });

    it('two tabs: each its own connection; a signal in one does not read in the other', async () => {
      const other = new FakeLiveTransport();
      const second = create(other);
      await connected();
      second.live.start();
      TestBed.tick();
      await clock.advance(START_DELAY_MS);
      expect([transport.opened, other.opened]).toEqual([1, 1]);
      other.send({ tabla: 'producto' });
      await clock.advance(JOIN_MS);
      expect(refresh).toHaveBeenCalledTimes(1);
      second.injector.destroy();
      expect(other.open_).toBe(0);
      expect(transport.open_).toBe(1);
    });
  });

  describe('signals', () => {
    beforeEach(async () => connected());

    it('a product signal reads only products, 2 to 5 seconds later', async () => {
      transport.send({ tabla: 'producto' });
      await clock.advance(JOIN_MS - 1);
      expect(refresh).not.toHaveBeenCalled();
      await clock.advance(1);
      expect(reads()).toEqual(['products']);
      expect(categories).not.toHaveBeenCalled();
    });

    it('promotion tables read the promotions; a category, the categories', async () => {
      transport.send({ tabla: 'promocion_grupo' });
      await clock.advance(JOIN_MS);
      expect(reads()).toEqual(['promotions']);
      await clock.advance(MIN_GAP_MS);
      transport.send({ tabla: 'categoria' });
      await clock.advance(JOIN_MS);
      expect(categories).toHaveBeenCalledTimes(1);
      expect(reads()).toEqual(['promotions', '']);
    });

    it('many signals in a row are joined into one reading', async () => {
      for (const tabla of ['producto', 'producto', 'promocion', 'promocion_producto', 'producto', 'categoria']) {
        transport.send({ tabla });
        await clock.advance(200);
      }
      await clock.advance(JOIN_MS);
      expect(reads()).toEqual(['products+promotions']);
      expect(categories).toHaveBeenCalledTimes(1);
    });

    it('never more than one reading every 10 seconds; the last signal is read afterwards', async () => {
      transport.send({ tabla: 'producto' });
      await clock.advance(JOIN_MS);
      const first = clock.time;
      transport.send({ tabla: 'promocion' });
      await clock.advance(MIN_GAP_MS - 1 - (clock.time - first));
      expect(refresh).toHaveBeenCalledTimes(1);
      await clock.advance(1);
      expect(reads()).toEqual(['products', 'promotions']);
    });

    it('a signal during a reading is never lost', async () => {
      let finish!: () => void;
      refresh.and.callFake(() => new Promise<void>(resolve => (finish = resolve)));
      transport.send({ tabla: 'producto' });
      await clock.advance(JOIN_MS);
      transport.send({ tabla: 'producto' });
      await clock.advance(60_000);
      expect(refresh).toHaveBeenCalledTimes(1); // the first one is still reading
      refresh.and.returnValue(Promise.resolve());
      finish();
      await settle();
      await clock.advance(MIN_GAP_MS);
      expect(reads()).toEqual(['products', 'products']);
    });

    it('unknown or false signals change nothing and break nothing', async () => {
      for (const payload of [undefined, null, 'producto', 42, [], {}, { tabla: 'usuarios' }, { tabla: 5 }, { tabla: { x: 1 } }, { table: 'producto' }]) {
        expect(() => transport.send(payload)).not.toThrow();
      }
      await clock.advance(60_000);
      expect(refresh).not.toHaveBeenCalled();
      expect(categories).not.toHaveBeenCalled();
    });

    it('its content is never data: a price in it is ignored, only the database is read', async () => {
      transport.send({ tabla: 'producto', precio: 1, producto_id: 37, stock: 999 });
      await clock.advance(JOIN_MS);
      expect(refresh.calls.mostRecent().args).toEqual([new Set(['products'])]);
    });

    it('a failed reading breaks nothing: the next signal reads again', async () => {
      refresh.and.returnValue(Promise.reject(new Error('down')));
      transport.send({ tabla: 'producto' });
      await clock.advance(JOIN_MS);
      refresh.and.returnValue(Promise.resolve());
      transport.send({ tabla: 'producto' });
      await clock.advance(MIN_GAP_MS);
      expect(refresh).toHaveBeenCalledTimes(2);
      expect(live.state()).toBe('live');
    });
  });

  describe('hidden tab and internet', () => {
    beforeEach(async () => connected());

    it('closes after a minute hidden; back in view it connects again and reads everything', async () => {
      setVisible(false);
      await clock.advance(HIDDEN_CLOSE_MS - 1);
      expect(transport.open_).toBe(1);
      await clock.advance(1);
      expect(transport.open_).toBe(0);
      expect(live.state()).toBe('off');
      setVisible(true);
      expect(transport.opened).toBe(2);
      await clock.advance(1);
      expect(reads()).toEqual(['products+promotions']);
      expect(categories).toHaveBeenCalledTimes(1);
    });

    it('hidden less than a minute: the same connection, nothing read again', async () => {
      setVisible(false);
      await clock.advance(HIDDEN_CLOSE_MS - 1000);
      setVisible(true);
      await clock.advance(1000);
      expect(transport.opened).toBe(1);
      expect(refresh).not.toHaveBeenCalled();
    });

    it('nothing is read while hidden; what was asked is read when it comes back', async () => {
      transport.send({ tabla: 'producto' });
      setVisible(false);
      await clock.advance(30_000);
      expect(refresh).not.toHaveBeenCalled();
      setVisible(true);
      await clock.advance(1);
      expect(reads()).toEqual(['products']);
    });

    it('without internet it closes; back online it connects and reads', async () => {
      doc.defaultView.navigator.onLine = false;
      doc.defaultView.dispatchEvent(new Event('offline'));
      expect(transport.open_).toBe(0);
      doc.defaultView.navigator.onLine = true;
      doc.defaultView.dispatchEvent(new Event('online'));
      expect(transport.opened).toBe(2);
      await clock.advance(1);
      expect(reads()).toEqual(['products+promotions']);
    });
  });

  describe('every 5 minutes', () => {
    it('reads everything in view even without signals; not while hidden', async () => {
      await connected();
      await clock.advance(POLL_MS);
      expect(reads()).toEqual(['products+promotions']);
      await clock.advance(POLL_MS);
      expect(refresh).toHaveBeenCalledTimes(2);
      setVisible(false);
      await clock.advance(POLL_MS * 3);
      expect(refresh).toHaveBeenCalledTimes(2);
    });

    it('back in view after more than 5 minutes, it reads right away', async () => {
      await connected();
      setVisible(false);
      await clock.advance(POLL_MS + 1000);
      setVisible(true);
      await clock.advance(1);
      expect(refresh).toHaveBeenCalledTimes(1);
    });

    it('without a connection the 5 minutes still keep the page up to date', async () => {
      transport.answer = 'failed';
      await connected();
      await clock.advance(POLL_MS);
      expect(refresh).toHaveBeenCalled();
    });
  });

  describe('when it cannot connect (connection limit, refused)', () => {
    it('three tries at most, quietly; then only when the tab or internet comes back', async () => {
      transport.answer = 'failed';
      await connected();
      expect(transport.opened).toBe(1);
      expect(live.state()).toBe('failed');
      await clock.advance(RETRY_MS[0]);
      expect(transport.opened).toBe(2);
      await clock.advance(RETRY_MS[1]);
      expect(transport.opened).toBe(3);
      await clock.advance(POLL_MS * 4);
      expect(transport.opened).toBe(3);
      expect(transport.open_).toBe(0);
      setVisible(false);
      setVisible(true);
      expect(transport.opened).toBe(4);
    });

    it('an error while opening is the same as a refusal', async () => {
      transport.answer = 'throw';
      await connected();
      expect(live.state()).toBe('failed');
      transport.answer = 'subscribed';
      await clock.advance(RETRY_MS[0]);
      expect(live.state()).toBe('live');
    });

    it('a connection that drops later is tried again', async () => {
      transport.answer = null;
      await connected();
      transport.current!.status('subscribed');
      transport.current!.status('failed');
      expect(transport.open_).toBe(0);
      transport.answer = 'subscribed';
      await clock.advance(RETRY_MS[0]);
      expect(live.state()).toBe('live');
      await clock.advance(1);
      expect(reads()).toEqual(['products+promotions']); // what changed meanwhile
    });
  });

  describe('nothing left open', () => {
    it('one connection and only its own timers, whatever the customer does', async () => {
      await connected();
      for (let i = 0; i < 5; i++) {
        setVisible(false);
        setVisible(true);
        transport.send({ tabla: 'producto' });
      }
      expect(transport.open_).toBe(1);
      // The 5-minute timer and the pending reading, nothing else.
      expect(live.timersSet).toBe(2);
    });

    it('closing the app closes the connection and every timer and listener', async () => {
      await connected();
      transport.send({ tabla: 'producto' });
      setVisible(false);
      injector.destroy();
      expect(transport.open_).toBe(0);
      expect(clock.pending).toBe(0);
      setVisible(true);
      doc.defaultView.dispatchEvent(new Event('online'));
      expect(transport.opened).toBe(1);
    });
  });
});

