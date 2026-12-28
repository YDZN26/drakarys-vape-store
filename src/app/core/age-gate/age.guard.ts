import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateChildFn, CanActivateFn } from '@angular/router';
import { AgeGateService } from './age-gate.service';

/** Route data flag: the page is created behind an opaque, inert age check (home only). */
export const AGE_GATE_OVERLAY = 'overlay';

/**
 * Pages wait for the age check before they are created, so the requested URL
 * (with its params) stays as is and opens after confirming. Routes marked with
 * `data: { ageGate: 'overlay' }` are created right away, hidden behind the check.
 */
export const ageGuard: CanActivateFn & CanActivateChildFn = (route: ActivatedRouteSnapshot) => {
  const gate = inject(AgeGateService);

  if (gate.isVerified()) {
    return true;
  }

  if (route.data?.['ageGate'] === AGE_GATE_OVERLAY) {
    void gate.ensureVerified();
    return true;
  }

  return gate.ensureVerified();
};
