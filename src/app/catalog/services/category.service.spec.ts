import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { CategoryService } from './category.service';
import { SupabaseService } from '../../core/supabase/supabase.service';
import { Category } from '../../core/models/category.model';

// Raw rows as Supabase actually returns them for .select('categoria_id, nombre, orden')
const MOCK_CATEGORY_ROWS = [
  { categoria_id: 1, nombre: 'Disposables', orden: 1 },
  { categoria_id: 2, nombre: 'Pods', orden: 2 },
];

// Expected output after CategoryService maps categoria_id/nombre -> id/name
const MOCK_CATEGORIES: Category[] = [
  { id: 1, name: 'Disposables' },
  { id: 2, name: 'Pods' },
];

type Result = { data: unknown; error: unknown };

describe('CategoryService', () => {
  let responses: Result[];
  let calls: number;

  const setUp = () => {
    calls = 0;
    const mockClient = {
      from: () => ({
        select: () => ({
          order: () => Promise.resolve(responses[Math.min(calls++, responses.length - 1)]),
        }),
      }),
    };
    TestBed.configureTestingModule({
      providers: [CategoryService, { provide: SupabaseService, useValue: { client: mockClient } }],
    });
    return TestBed.inject(CategoryService);
  };

  it('returns categories mapped from Supabase rows', async () => {
    responses = [{ data: MOCK_CATEGORY_ROWS, error: null }];
    const categories = await firstValueFrom(setUp().getCategories());
    expect(categories).toEqual(MOCK_CATEGORIES);
  });

  it('returns empty array when no categories exist', async () => {
    responses = [{ data: null, error: null }];
    expect(await firstValueFrom(setUp().getCategories())).toEqual([]);
  });

  it('asks the database once and shares the result', async () => {
    responses = [{ data: MOCK_CATEGORY_ROWS, error: null }];
    const service = setUp();
    await firstValueFrom(service.getCategories());
    await firstValueFrom(service.getCategories());
    expect(calls).toBe(1);
  });

  it('does not keep an error: the next call tries again', async () => {
    spyOn(console, 'error');
    responses = [
      { data: null, error: { message: 'network down' } },
      { data: MOCK_CATEGORY_ROWS, error: null },
    ];
    const service = setUp();
    expect(await firstValueFrom(service.getCategories())).toEqual([]);
    expect(await firstValueFrom(service.getCategories())).toEqual(MOCK_CATEGORIES);
    expect(calls).toBe(2);
  });

  describe('reading again when the app changes a category (spec 09, 9.85)', () => {
    it('whoever shows the list gets the new one', async () => {
      responses = [
        { data: MOCK_CATEGORY_ROWS, error: null },
        { data: [...MOCK_CATEGORY_ROWS, { categoria_id: 3, nombre: 'Nueva', orden: 3 }], error: null },
      ];
      const service = setUp();
      const seen: Category[][] = [];
      const subscription = service.getCategories().subscribe(list => seen.push(list));
      await firstValueFrom(service.getCategories());
      await service.refresh();
      subscription.unsubscribe();
      expect(seen.map(list => list.length)).toEqual([2, 3]);
    });

    it('a failed reading keeps the list shown; the same list is not sent again', async () => {
      spyOn(console, 'error');
      responses = [
        { data: MOCK_CATEGORY_ROWS, error: null },
        { data: null, error: { message: 'down' } },
        { data: MOCK_CATEGORY_ROWS, error: null },
      ];
      const service = setUp();
      const seen: Category[][] = [];
      const subscription = service.getCategories().subscribe(list => seen.push(list));
      await firstValueFrom(service.getCategories());
      await service.refresh();
      await service.refresh();
      subscription.unsubscribe();
      expect(seen).toEqual([MOCK_CATEGORIES]);
    });

    it('nothing is read before the list was read once', async () => {
      responses = [{ data: MOCK_CATEGORY_ROWS, error: null }];
      await setUp().refresh();
      expect(calls).toBe(0);
    });
  });
});

