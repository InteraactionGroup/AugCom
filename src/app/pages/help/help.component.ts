import {afterNextRender, ChangeDetectionStrategy, Component, effect, ElementRef, inject, Injector} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {ActivatedRoute, RouterLink} from '@angular/router';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {GLOSSARY, HELP_SECTIONS} from './help-content';

/**
 * Aide (`#/aide`) : guide de l'utilisateur et lexique. Le sommaire mène aux sections par
 * l'ancre de l'adresse (`#/aide#clavier`), le routeur fait défiler jusqu'à elle ; le focus passe au titre de la section, pour que
 * la lecture au clavier ou au lecteur d'écran reprenne là.
 */
@Component({
  selector: 'app-help',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './help.component.html',
  styleUrl: './help.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelpComponent {
  protected readonly sections = HELP_SECTIONS;
  protected readonly glossary = GLOSSARY;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly fragment = toSignal(inject(ActivatedRoute).fragment);

  constructor() {
    effect(() => {
      const id = this.fragment();
      if (!id) return;
      afterNextRender(() => {
        // Le défilement vers la section est fait par le routeur (`anchorScrolling`).
        this.host.nativeElement.querySelector<HTMLElement>(`[id="${CSS.escape(id)}"] h2`)?.focus({preventScroll: true});
      }, {injector: this.injector});
    });
  }
}
