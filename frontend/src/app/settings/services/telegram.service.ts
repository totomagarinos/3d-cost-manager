import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class TelegramService {
  baseUrl = environment.telegramApiUrl;
  private http: HttpClient = inject(HttpClient);

  getStatus(): Observable<{ linked: boolean }> {
    return this.http.get<{ linked: boolean }>(`${this.baseUrl}/status`);
  }

  createLinkCode(): Observable<{ code: string }> {
    return this.http.post<{ code: string }>(`${this.baseUrl}/link-code`, {});
  }

  unlink(): Observable<{ linked: boolean }> {
    return this.http.delete<{ linked: boolean }>(`${this.baseUrl}/link`);
  }
}
