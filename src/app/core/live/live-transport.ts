import { InjectionToken, inject } from '@angular/core';
import { SupabaseService } from '../supabase/supabase.service';

/** Public channel of the app (spec 09, 9.85). Never "drakarys-cambios": that one is the app's own, private. */
export const LIVE_CHANNEL = 'catalogo-publico';
export const LIVE_EVENT = 'cambio';

export type LiveStatus = 'subscribed' | 'failed';

export interface LiveHandlers {
  /** A signal arrived; its content is only a hint, never data. */
  signal(payload: unknown): void;
  status(status: LiveStatus): void;
}

/** Opens the channel and returns how to close it. */
export interface LiveTransport {
  open(handlers: LiveHandlers): () => void;
}

/** Timers, clock and chance, replaceable in tests. */
export interface LiveClock {
  set(run: () => void, ms: number): number;
  clear(id: number): void;
  now(): number;
  random(): number;
}

export const LIVE_CLOCK = new InjectionToken<LiveClock>('LIVE_CLOCK', {
  providedIn: 'root',
  factory: () => ({
    set: (run, ms) => setTimeout(run, ms) as unknown as number,
    clear: id => clearTimeout(id),
    now: () => Date.now(),
    random: () => Math.random(),
  }),
});

export const LIVE_TRANSPORT = new InjectionToken<LiveTransport>('LIVE_TRANSPORT', {
  providedIn: 'root',
  factory: () => supabaseTransport(inject(SupabaseService)),
});

/**
 * Supabase Realtime Broadcast, public (private = false), only the event "cambio".
 * Any problem joining (connection limit, no internet, timeout) is reported as "failed";
 * the caller decides whether to try again, so the library never retries on its own.
 */
function supabaseTransport(supabase: SupabaseService): LiveTransport {
  return {
    open(handlers) {
      const client = supabase.client;
      let closed = false;
      const channel = client.channel(LIVE_CHANNEL, { config: { broadcast: { self: false, ack: false }, private: false } });
      channel.on('broadcast', { event: LIVE_EVENT }, message => {
        if (!closed) handlers.signal((message as { payload?: unknown } | null)?.payload);
      });
      channel.subscribe(status => {
        if (closed) return;
        handlers.status(status === 'SUBSCRIBED' ? 'subscribed' : 'failed');
      });
      return () => {
        if (closed) return;
        closed = true;
        void client
          .removeChannel(channel)
          .catch(() => 'error')
          .then(() => {
            const realtime = client.realtime as unknown as { getChannels(): unknown[]; _remove?(c: unknown): void; disconnect(): Promise<unknown> };
            // A channel that could not leave cleanly (no connection) is torn down here, so it
            // never rejoins by itself and the next open() gets a new one.
            if (realtime.getChannels().includes(channel)) {
              channel.teardown();
              realtime._remove?.(channel);
            }
            if (!realtime.getChannels().length) void realtime.disconnect();
          });
      };
    },
  };
}
