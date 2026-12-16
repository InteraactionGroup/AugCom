import {signal} from '@angular/core';

/**
 * État de la sauvegarde automatique :
 * `idle` (rien à faire depuis le début), `pending` (modification en attente),
 * `saving`, `saved`, `error` (dernier essai en échec ; la valeur sera réessayée).
 */
export type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

/**
 * Sauvegarde automatique d'une valeur : regroupe les modifications rapprochées (délai),
 * n'écrit que la dernière valeur, ne lance jamais deux écritures en même temps.
 *
 * En cas d'échec, la valeur est gardée : la prochaine modification ou le prochain
 * {@link flush} la réécrit. Rien n'est perdu en silence : `status` passe à `error`.
 */
export class AutoSaver<T> {
  readonly status = signal<SaveStatus>('idle');
  readonly lastError = signal<unknown>(null);

  private pending: {value: T} | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<void> | null = null;

  constructor(private readonly save: (value: T) => Promise<void>, private readonly delayMs = 500) {
  }

  /** Programme l'enregistrement de `value` (remplace une valeur encore en attente). */
  schedule(value: T): void {
    this.pending = {value};
    this.status.set('pending');
    this.clearTimer();
    this.timer = setTimeout(() => void this.flush(), this.delayMs);
  }

  /** Une valeur attend d'être enregistrée (ou a échoué). */
  hasUnsavedChanges(): boolean {
    return this.pending !== null || this.running !== null;
  }

  /**
   * Enregistre tout de suite la valeur en attente et attend la fin des écritures.
   * Renvoie `false` si l'enregistrement a échoué.
   */
  async flush(): Promise<boolean> {
    this.clearTimer();
    while (this.running) {
      await this.running;
    }
    if (!this.pending) {
      return this.status() !== 'error';
    }
    const {value} = this.pending;
    this.pending = null;
    this.status.set('saving');
    let ok = true;
    this.running = (async () => {
      try {
        await this.save(value);
        this.lastError.set(null);
        this.status.set(this.pending ? 'pending' : 'saved');
      } catch (error) {
        ok = false;
        // Une valeur plus récente, s'il y en a une, remplace celle qui a échoué.
        this.pending ??= {value};
        this.lastError.set(error);
        this.status.set('error');
      } finally {
        this.running = null;
      }
    })();
    await this.running;
    return ok;
  }

  /** Abandonne la valeur en attente (changement de profil après échec, tests). */
  discard(): void {
    this.clearTimer();
    this.pending = null;
    if (this.status() !== 'saving') {
      this.status.set('idle');
    }
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
