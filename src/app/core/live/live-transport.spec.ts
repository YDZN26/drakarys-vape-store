import { TestBed } from '@angular/core/testing';
import { SupabaseService } from '../supabase/supabase.service';
import { LIVE_CHANNEL, LIVE_EVENT, LIVE_TRANSPORT, LiveStatus } from './live-transport';

/** The Supabase client as the transport uses it, without a network. */
function fakeClient() {
  const channels: FakeChannel[] = [];
  class FakeChannel {
    handlers: ((message: unknown) => void)[] = [];
    filter: unknown;
    statusCallback: ((status: string) => void) | null = null;
    tornDown = false;
    constructor(readonly topic: string, readonly params: unknown) {}
    on(type: string, filter: unknown, handler: (message: unknown) => void) {
      expect(type).toBe('broadcast');
      this.filter = filter;
      this.handlers.push(handler);
      return this;
    }
    subscribe(callback: (status: string) => void) {
      this.statusCallback = callback;
      return this;
    }
    teardown() {
      this.tornDown = true;
    }
  }
  const realtime = {
    disconnected: 0,
    getChannels: () => channels,
    _remove: (c: FakeChannel) => channels.splice(channels.indexOf(c), 1),
    disconnect: () => {
      realtime.disconnected++;
      return Promise.resolve('ok');
    },
  };
  const client = {
    realtime,
    channel: (topic: string, params: unknown) => {
      const c = new FakeChannel(topic, params);
      channels.push(c);
      return c;
    },
    removeChannel: jasmine.createSpy('removeChannel').and.callFake((c: FakeChannel) => {
      c.teardown();
      channels.splice(channels.indexOf(c), 1);
      return Promise.resolve('ok');
    }),
  };
  return { client, channels, realtime };
}

describe('LIVE_TRANSPORT (spec 09, 9.85)', () => {
  const setUp = () => {
    const fake = fakeClient();
    TestBed.configureTestingModule({ providers: [{ provide: SupabaseService, useValue: { client: fake.client } }] });
    return { ...fake, transport: TestBed.inject(LIVE_TRANSPORT) };
  };

  it('the public channel "catalogo-publico", event "cambio", never the private one of the app', () => {
    const { transport, channels } = setUp();
    transport.open({ signal: () => undefined, status: () => undefined });
    expect(channels.length).toBe(1);
    expect(LIVE_CHANNEL).toBe('catalogo-publico');
    expect(channels[0].topic).toBe('catalogo-publico');
    expect(channels[0].topic).not.toContain('drakarys-cambios');
    expect(channels[0].params).toEqual({ config: { broadcast: { self: false, ack: false }, private: false } });
    expect(channels[0].filter).toEqual({ event: LIVE_EVENT });
  });

  it('passes only the content of the signal, and every state other than subscribed is a failure', () => {
    const { transport, channels } = setUp();
    const signals: unknown[] = [];
    const states: LiveStatus[] = [];
    transport.open({ signal: p => signals.push(p), status: s => states.push(s) });
    channels[0].handlers[0]({ type: 'broadcast', event: 'cambio', payload: { tabla: 'producto' } });
    channels[0].handlers[0](null);
    for (const status of ['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED']) channels[0].statusCallback!(status);
    expect(signals).toEqual([{ tabla: 'producto' }, undefined]);
    expect(states).toEqual(['subscribed', 'failed', 'failed', 'failed']);
  });

  it('closing removes the channel and the connection; nothing arrives afterwards', async () => {
    const { transport, channels, realtime, client } = setUp();
    const signals: unknown[] = [];
    const close = transport.open({ signal: p => signals.push(p), status: () => undefined });
    const channel = channels[0];
    close();
    close();
    channel.handlers[0]({ payload: { tabla: 'producto' } });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(client.removeChannel).toHaveBeenCalledTimes(1);
    expect(channels.length).toBe(0);
    expect(realtime.disconnected).toBe(1);
    expect(signals).toEqual([]);
  });

  it('a channel that could not leave (no connection) is torn down, so it never rejoins by itself', async () => {
    const { transport, channels, client } = setUp();
    client.removeChannel.and.returnValue(Promise.resolve('timed out'));
    const close = transport.open({ signal: () => undefined, status: () => undefined });
    const channel = channels[0];
    close();
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(channel.tornDown).toBeTrue();
    expect(channels.length).toBe(0);
  });
});
