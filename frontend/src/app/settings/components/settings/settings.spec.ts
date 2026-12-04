import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  provideHttpClientTesting,
  HttpTestingController,
} from '@angular/common/http/testing';
import { By } from '@angular/platform-browser';
import { Settings } from '../../models/settings.model';
import { SettingsService } from '../../services/settings.service';
import { Settings as SettingsComponent } from './settings';
import { environment } from '../../../../environments/environment';

describe('SettingsComponent', () => {
  let component: SettingsComponent;
  let fixture: ComponentFixture<SettingsComponent>;
  let service: SettingsService;
  let httpMock: HttpTestingController;
  const apiUrl = environment.settingsApiUrl;
  const telegramApiUrl = environment.telegramApiUrl;

  const mockSettings: Settings = {
    electricityPricePerKwH: 140,
    consumptionWatts: 120,
    machineWearPerHour: 4320,
    partsPrice: 150000,
    errorMarginPercentage: 5,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SettingsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), SettingsService],
    }).compileComponents();

    service = TestBed.inject(SettingsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  // ngOnInit fires two requests: the settings GET and the Telegram status GET.
  function initComponent(telegramLinked = false) {
    fixture = TestBed.createComponent(SettingsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    httpMock.expectOne(apiUrl).flush(mockSettings);
    httpMock.expectOne(`${telegramApiUrl}/status`).flush({ linked: telegramLinked });

    fixture.detectChanges();
  }

  it('should render the title "Ajustes / Costos Fijos"', () => {
    initComponent();
    const titleEl = fixture.debugElement.query(By.css('h1'));
    expect(titleEl).not.toBeNull();
    expect(titleEl.nativeElement.textContent).toContain('Ajustes / Costos Fijos');
  });

  it('should render the 5 CustomInput fields with correct labels', () => {
    initComponent();
    const labels = fixture.debugElement.queryAll(By.css('label'));
    const labelTexts = labels.map((l) => l.nativeElement.textContent.trim());

    expect(labelTexts.length).toBe(5);
    expect(labelTexts).toContain('Precio electricidad');
    expect(labelTexts).toContain('Consumo impresora');
    expect(labelTexts).toContain('Desgaste máquina');
    expect(labelTexts).toContain('Precio repuestos');
    expect(labelTexts).toContain('Margen de error');
  });

  it('should pre-populate form fields from service data on init', fakeAsync(() => {
    initComponent();
    tick();

    const formValue = component.calculatorForm.getRawValue();
    expect(formValue.electricityPricePerKwH).toBe(140);
    expect(formValue.consumptionWatts).toBe(120);
    expect(formValue.machineWearPerHour).toBe(4320);
    expect(formValue.partsPrice).toBe(150000);
    expect(formValue.errorMarginPercentage).toBe(5);
  }));

  it('should disable submit button while loading', fakeAsync(() => {
    initComponent();
    tick();

    component.loading.set(true);
    fixture.detectChanges();

    const submitBtn = fixture.debugElement.query(By.css('button[type="submit"]'));
    expect(submitBtn).not.toBeNull();
    expect(submitBtn.nativeElement.disabled).toBeTrue();
  }));

  it('should enable submit button when not loading', fakeAsync(() => {
    initComponent();
    tick();

    component.loading.set(false);
    fixture.detectChanges();

    const submitBtn = fixture.debugElement.query(By.css('button[type="submit"]'));
    expect(submitBtn.nativeElement.disabled).toBeFalse();
  }));

  it('should display error message when error signal is set', fakeAsync(() => {
    initComponent();
    tick();

    component.error.set('Failed to save settings');
    fixture.detectChanges();

    const errorEl = fixture.debugElement.query(By.css('[role="alert"]'));
    expect(errorEl).not.toBeNull();
    expect(errorEl.nativeElement.textContent).toContain('Failed to save settings');
  }));

  it('should display success message when successMessage signal is set', fakeAsync(() => {
    initComponent();
    tick();

    component.successMessage.set('Configuración guardada');
    fixture.detectChanges();

    const successEl = fixture.debugElement.query(By.css('.text-green-400'));
    expect(successEl).not.toBeNull();
    expect(successEl.nativeElement.textContent).toContain('Configuración guardada');
  }));

  it('should call updateSettings on form submit with full form data', fakeAsync(() => {
    initComponent();
    tick();

    spyOn(service, 'updateSettings').and.callThrough();

    component.calculatorForm.controls.electricityPricePerKwH.setValue(200);
    fixture.detectChanges();

    component.onSubmit();

    const patchReq = httpMock.expectOne(apiUrl);
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body.electricityPricePerKwH).toBe(200);
    expect(patchReq.request.body.consumptionWatts).toBe(120);
    patchReq.flush({ ...mockSettings, electricityPricePerKwH: 200 });
    tick();

    expect(service.updateSettings).toHaveBeenCalled();
  }));

  it('should set loading=true during submit and loading=false after completion', fakeAsync(() => {
    initComponent();
    tick();

    component.onSubmit();

    expect(component.loading()).toBeTrue();

    httpMock.expectOne(apiUrl).flush(mockSettings);
    tick();

    expect(component.loading()).toBeFalse();
  }));

  it('should set successMessage and clear it after 3 seconds', fakeAsync(() => {
    initComponent();
    tick();

    component.onSubmit();

    httpMock.expectOne(apiUrl).flush(mockSettings);
    tick();

    expect(component.successMessage()).toBe('Configuración guardada');

    tick(3000);
    expect(component.successMessage()).toBeNull();
  }));

  it('should show the linked state when the account is linked', () => {
    initComponent(true);

    const statusEl = fixture.debugElement.query(By.css('[role="status"]'));
    expect(statusEl).not.toBeNull();
    expect(statusEl.nativeElement.textContent).toContain('vinculada');
  });

  it('should show the link button when the account is not linked', () => {
    initComponent(false);

    const buttonTexts = fixture.debugElement
      .queryAll(By.css('button[type="button"]'))
      .map((b) => b.nativeElement.textContent.trim());

    expect(buttonTexts).toContain('Vincular Telegram');
  });

  it('should request a link code when the link button is clicked', () => {
    initComponent(false);

    const linkButton = fixture.debugElement
      .queryAll(By.css('button[type="button"]'))
      .find((b) => b.nativeElement.textContent.includes('Vincular Telegram'));

    linkButton!.nativeElement.click();

    const req = httpMock.expectOne(`${telegramApiUrl}/link-code`);
    expect(req.request.method).toBe('POST');
    req.flush({ code: 'abc12345' });

    fixture.detectChanges();

    expect(component.telegramCode()).toBe('abc12345');
  });
});
