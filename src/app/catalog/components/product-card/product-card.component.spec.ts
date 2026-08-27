import { ComponentFixture, TestBed } from '@angular/core/testing';
import { IonicModule, ToastController } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';
import { ProductCardComponent } from './product-card.component';
import { Product } from '../../../core/models/product.model';
import { StockStatus } from '../../../core/models/stock-status.model';
import { CartService } from '../../../core/cart/cart.service';

const MOCK_PRODUCT: Product = {
  id: 1,
  categoryId: 1,
  name: 'Test Vape',
  description: 'A test vape',
  price: 25,
  stock: 10,
  isActive: true,
  imageUrl: 'https://example.com/img.jpg',
  images: [],
  flavor: 'Mint',
  nicotineMg: 20,
  productType: 'disposable',
  featured: false,
};

describe('ProductCardComponent', () => {
  let component: ProductCardComponent;
  let fixture: ComponentFixture<ProductCardComponent>;
  let cartServiceSpy: jasmine.SpyObj<CartService>;
  let toastCtrlSpy: jasmine.SpyObj<ToastController>;

  beforeEach(async () => {
    cartServiceSpy = jasmine.createSpyObj('CartService', ['addItem']);
    toastCtrlSpy = jasmine.createSpyObj('ToastController', ['create']);
    toastCtrlSpy.create.and.resolveTo(jasmine.createSpyObj('HTMLIonToastElement', ['present']));

    await TestBed.configureTestingModule({
      declarations: [ProductCardComponent],
      imports: [IonicModule.forRoot(), TranslateModule.forRoot()],
      providers: [
        { provide: CartService, useValue: cartServiceSpy },
        { provide: ToastController, useValue: toastCtrlSpy },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProductCardComponent);
    component = fixture.componentInstance;
    component.product = MOCK_PRODUCT;
    fixture.detectChanges();
  });

  it('creates the component', () => {
    expect(component).toBeTruthy();
  });

  it('shows Available status when stock is high', () => {
    component.product = { ...MOCK_PRODUCT, stock: 10 };
    expect(component.stockStatus).toBe(StockStatus.Available);
    expect(component.stockBadgeColor).toBe('success');
  });

  it('shows LowStock with the same badge color as Available', () => {
    component.product = { ...MOCK_PRODUCT, stock: 4 };
    expect(component.stockStatus).toBe(StockStatus.LowStock);
    expect(component.stockBadgeColor).toBe('success');
  });

  it('shows OutOfStock when stock is 0', () => {
    component.product = { ...MOCK_PRODUCT, stock: 0 };
    expect(component.stockStatus).toBe(StockStatus.OutOfStock);
    expect(component.stockBadgeColor).toBe('danger');
  });

  it('emits productTap with product id on tap()', () => {
    spyOn(component.productTap, 'emit');
    component.tap();
    expect(component.productTap.emit).toHaveBeenCalledWith(1);
  });

  it('falls back to default image when imageUrl is null', () => {
    component.product = { ...MOCK_PRODUCT, imageUrl: null };
    expect(component.mainImage).toBe('assets/icon/logo-head-master.png');
  });

  it('navigates to detail when clicking anywhere on the card (e.g. the image/name area)', () => {
    spyOn(component.productTap, 'emit');
    const card = fixture.nativeElement.querySelector('.product-card');
    card.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(component.productTap.emit).toHaveBeenCalledWith(1);
  });

  it('navigates to detail when clicking "Ver Detalles" (bubbles up to the card)', () => {
    spyOn(component.productTap, 'emit');
    const viewDetailsBtn = fixture.nativeElement.querySelector('.view-details-btn');
    viewDetailsBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(component.productTap.emit).toHaveBeenCalledWith(1);
  });

  it('adds to cart without navigating when clicking "Agregar al carrito" (stopPropagation blocks the card click)', () => {
    spyOn(component.productTap, 'emit');
    const addToCartBtn = fixture.nativeElement.querySelector('.add-to-cart-btn');
    addToCartBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(cartServiceSpy.addItem).toHaveBeenCalledWith(MOCK_PRODUCT, 1);
    expect(component.productTap.emit).not.toHaveBeenCalled();
  });
});
