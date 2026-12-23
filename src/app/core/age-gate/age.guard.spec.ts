import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { ageGuard } from './age.guard';
import { AgeVerificationService } from './age-verification.service';

describe('ageGuard', () => {
  let ageService: jasmine.SpyObj<AgeVerificationService>;
  let router: Router;

  const runGuard = (url: string) =>
    TestBed.runInInjectionContext(() =>
      ageGuard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot)
    );

  beforeEach(() => {
    ageService = jasmine.createSpyObj('AgeVerificationService', ['isVerified']);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AgeVerificationService, useValue: ageService }],
    });
    router = TestBed.inject(Router);
  });

  it('lets a visitor who already confirmed their age through', () => {
    ageService.isVerified.and.returnValue(true);
    expect(runGuard('/product/617')).toBeTrue();
  });

  it('sends an unverified visitor to home and keeps the requested link with its params', () => {
    ageService.isVerified.and.returnValue(false);
    const result = runGuard('/catalog?categoryId=2&search=uva');

    expect(result instanceof UrlTree).toBeTrue();
    const tree = result as UrlTree;
    expect(router.serializeUrl(tree).startsWith('/home?')).toBeTrue();
    expect(tree.queryParams['returnUrl']).toBe('/catalog?categoryId=2&search=uva');
  });
});
