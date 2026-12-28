import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { SearchPanelService } from './search-panel.service';

describe('SearchPanelService', () => {
  let service: SearchPanelService;
  let pushState: jasmine.Spy;
  let back: jasmine.Spy;
  let navigateByUrl: jasmine.Spy;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    pushState = spyOn(window.history, 'pushState').and.stub();
    back = spyOn(window.history, 'back').and.stub();
    navigateByUrl = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    service = TestBed.inject(SearchPanelService);
  });

  it('opens without changing the address (adds a history entry with the same URL)', () => {
    service.open();
    expect(service.isOpen()).toBeTrue();
    expect(pushState).toHaveBeenCalledTimes(1);
    expect(pushState.calls.mostRecent().args[2]).toBe(document.location.href);
  });

  it('opening twice adds only one history entry', () => {
    service.open();
    service.open();
    expect(pushState).toHaveBeenCalledTimes(1);
  });

  it('closing with X / Escape / outside removes that history entry', () => {
    service.open();
    service.close();
    expect(service.isOpen()).toBeFalse();
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('the back button closes the panel and does not go back a second time', () => {
    service.open();
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(service.isOpen()).toBeFalse();
    expect(back).not.toHaveBeenCalled();
  });

  it('a back navigation while closed is ignored', () => {
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(service.isOpen()).toBeFalse();
  });

  it('going to a result replaces the history entry instead of keeping it', async () => {
    service.open();
    await service.navigateTo('/product/617');
    expect(service.isOpen()).toBeFalse();
    expect(back).not.toHaveBeenCalled();
    expect(navigateByUrl).toHaveBeenCalledWith('/product/617', { replaceUrl: true });
  });

  it('returns the focus to the button that opened it', fakeAsync(() => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    service.open(trigger);
    service.close();
    tick();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  }));
});
