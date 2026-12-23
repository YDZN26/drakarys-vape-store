import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AgeVerificationService } from './age-verification.service';
import { RETURN_URL_PARAM } from './return-url';

export const ageGuard: CanActivateFn = (_route, state) => {
  const ageService = inject(AgeVerificationService);
  const router = inject(Router);

  if (ageService.isVerified()) {
    return true;
  }

  // Keep the requested page (path + query params) so the visitor lands there after confirming.
  return router.createUrlTree(['/home'], { queryParams: { [RETURN_URL_PARAM]: state.url } });
};
