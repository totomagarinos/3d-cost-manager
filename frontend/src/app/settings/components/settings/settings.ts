import { Component, computed, DestroyRef, effect, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CustomInput } from '../../../shared/components';
import { SettingsService } from '../../services/settings.service';
import { environment } from '../../../../environments/environment';
import { TelegramService } from '../../services/telegram.service';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-settings',
  imports: [ReactiveFormsModule, CustomInput],
  templateUrl: './settings.html',
  styleUrl: './settings.css',
})
export class Settings implements OnInit {
  private settingsService = inject(SettingsService);
  private telegramService = inject(TelegramService);
  private destroyRef = inject(DestroyRef);

  readonly botUsername = environment.telegramBotUsername;

  loading = signal(false);
  error = signal<string | null>(null);
  successMessage = signal<string | null>(null);

  telegramLinked = signal<boolean>(false);
  telegramCode = signal<string | null>(null);
  telegramLoading = signal<boolean>(false);
  telegramError = signal<string | null>(null);
  telegramChecking = signal<boolean>(false);
  telegramUnlinking = signal<boolean>(false);

  botLink = computed(() => {
    const code = this.telegramCode();
    return code ? `https://t.me/${this.botUsername}?start=${code}` : null;
  });

  calculatorForm = new FormGroup({
    electricityPricePerKwH: new FormControl(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0)],
    }),
    consumptionWatts: new FormControl(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0)],
    }),
    machineWearPerHour: new FormControl(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0)],
    }),
    partsPrice: new FormControl(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0)],
    }),
    errorMarginPercentage: new FormControl(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0)],
    }),
  });

  constructor() {
    effect(() => {
      const data = this.settingsService.settingsData();
      if (data) {
        this.calculatorForm.patchValue(data, { emitEvent: false });
      }
    });
  }

  ngOnInit(): void {
    if (!this.settingsService.settingsData()) {
      this.settingsService
        .loadSettings()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          error: () => this.error.set('Error al cargar configuraciones.'),
        });
    }
    this.loadTelegramStatus();
  }

  loadTelegramStatus(): void {
    this.telegramChecking.set(true);

    this.telegramService
      .getStatus()
      .pipe(
        finalize(() => this.telegramChecking.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ linked }) => {
          this.telegramLinked.set(linked);
        },
        error: () => {
          this.telegramError.set('Error al cargar el estado de Telegram.');
        },
      });
  }

  generateTelegramCode(): void {
    this.telegramLoading.set(true);
    this.telegramError.set(null);

    this.telegramService
      .createLinkCode()
      .pipe(
        finalize(() => this.telegramLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ code }) => {
          this.telegramCode.set(code);
        },
        error: () => {
          this.telegramError.set('No se pudo generar el código.');
        },
      });
  }

  unlinkTelegram(): void {
    this.telegramUnlinking.set(true);
    this.telegramError.set(null);

    this.telegramService
      .unlink()
      .pipe(
        finalize(() => this.telegramUnlinking.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.telegramLinked.set(false);
          this.telegramCode.set(null);
        },
        error: () => {
          this.telegramError.set('No se pudo desvincular la cuenta.');
        },
      });
  }

  onSubmit(): void {
    if (this.calculatorForm.invalid) {
      this.calculatorForm.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    this.successMessage.set(null);

    const rawForm = this.calculatorForm.getRawValue();

    const formData = {
      electricityPricePerKwH: Number(rawForm.electricityPricePerKwH),
      consumptionWatts: Number(rawForm.consumptionWatts),
      machineWearPerHour: Number(rawForm.machineWearPerHour),
      partsPrice: Number(rawForm.partsPrice),
      errorMarginPercentage: Number(rawForm.errorMarginPercentage),
    };

    this.settingsService
      .updateSettings(formData)
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.successMessage.set('Configuración guardada');
          setTimeout(() => {
            this.successMessage.set(null);
          }, 3000);
        },
        error: () => {
          this.error.set('Error al guardar la configuración');
        },
      });
  }
}
