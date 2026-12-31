import { LiveClock, LiveHandlers, LiveTransport } from '../live-transport';

/** A clock whose timers only run when the test moves it; it can say which timers are left. */
export class FakeLiveClock implements LiveClock {
  time = 1_000_000;
  chance = 0.5;
  private next = 1;
  private readonly timers = new Map<number, { at: number; run: () => void }>();

  set(run: () => void, ms: number): number {
    const id = this.next++;
    this.timers.set(id, { at: this.time + ms, run });
    return id;
  }

  clear(id: number): void {
    this.timers.delete(id);
  }

  now(): number {
    return this.time;
  }

  random(): number {
    return this.chance;
  }

  get pending(): number {
    return this.timers.size;
  }

  /** Moves the clock, running each timer at its time (and the promises it starts). */
  async advance(ms: number): Promise<void> {
    const end = this.time + ms;
    for (;;) {
      const due = Array.from(this.timers.entries())
        .filter(([, t]) => t.at <= end)
        .sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (!due) break;
      this.timers.delete(due[0]);
      this.time = due[1].at;
      due[1].run();
      await settle();
    }
    this.time = end;
    await settle();
  }
}

/** Lets pending promises (readings, their finally) finish. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

/** The channel, without a network: the test decides what it answers. */
export class FakeLiveTransport implements LiveTransport {
  opened = 0;
  closed = 0;
  current: LiveHandlers | null = null;
  /** What the next open() answers right away; null waits for the test. */
  answer: 'subscribed' | 'failed' | 'throw' | null = 'subscribed';

  open(handlers: LiveHandlers): () => void {
    this.opened++;
    if (this.answer === 'throw') throw new Error('refused');
    this.current = handlers;
    if (this.answer) handlers.status(this.answer);
    let done = false;
    return () => {
      if (done) return;
      done = true;
      this.closed++;
      if (this.current === handlers) this.current = null;
    };
  }

  get open_(): number {
    return this.opened - this.closed;
  }

  send(payload: unknown): void {
    this.current?.signal(payload);
  }
}
