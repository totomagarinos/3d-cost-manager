import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  provideHttpClientTesting,
  HttpTestingController,
} from '@angular/common/http/testing';
import { TelegramService } from './telegram.service';
import { environment } from '../../../environments/environment';

describe('TelegramService', () => {
  let service: TelegramService;
  let httpMock: HttpTestingController;
  const baseUrl = environment.telegramApiUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), TelegramService],
    });

    service = TestBed.inject(TelegramService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  describe('getStatus()', () => {
    it('should GET /status and emit the linked flag', fakeAsync(() => {
      let linked: boolean | undefined;

      service.getStatus().subscribe((status) => {
        linked = status.linked;
      });

      const req = httpMock.expectOne(`${baseUrl}/status`);
      expect(req.request.method).toBe('GET');
      req.flush({ linked: true });

      tick();

      expect(linked).toBeTrue();
    }));

    it('should propagate the error instead of hiding it behind a fallback', fakeAsync(() => {
      let errorCaught = false;

      service.getStatus().subscribe({
        error: () => {
          errorCaught = true;
        },
      });

      const req = httpMock.expectOne(`${baseUrl}/status`);
      req.error(new ProgressEvent('Network error'));

      tick();

      expect(errorCaught).toBeTrue();
    }));
  });

  describe('createLinkCode()', () => {
    it('should POST /link-code with an empty body and emit the code', fakeAsync(() => {
      let code: string | undefined;

      service.createLinkCode().subscribe((response) => {
        code = response.code;
      });

      const req = httpMock.expectOne(`${baseUrl}/link-code`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({});
      req.flush({ code: 'abc12345' });

      tick();

      expect(code).toBe('abc12345');
    }));
  });

  describe('unlink()', () => {
    it('should DELETE /link and emit the unlinked state', fakeAsync(() => {
      let linked: boolean | undefined;

      service.unlink().subscribe((response) => {
        linked = response.linked;
      });

      const req = httpMock.expectOne(`${baseUrl}/link`);
      expect(req.request.method).toBe('DELETE');
      req.flush({ linked: false });

      tick();

      expect(linked).toBeFalse();
    }));
  });
});
