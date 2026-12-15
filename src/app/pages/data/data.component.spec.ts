import {TestBed} from '@angular/core/testing';
import {createId} from '../../core/model/ids';
import {PersonalImageService} from '../../core/media/personal-image.service';
import {APP_DB_NAME, AppDatabase} from '../../core/storage/app-database';
import {BackupService} from '../../core/storage/backup.service';
import {serializeAugcomFile} from '../../core/storage/augcom-file';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {safeFileName} from '../../shared/download';
import {DataComponent} from './data.component';

describe('DataComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DataComponent],
      providers: [{provide: APP_DB_NAME, useValue: `AugComDB-test-${createId()}`}],
    });
  });

  afterEach(async () => {
    await TestBed.inject(AppDatabase).deleteForTests();
  });

  async function render() {
    const fixture = TestBed.createComponent(DataComponent);
    await TestBed.inject(WorkspaceService).start();
    await fixture.whenStable();
    return {fixture, el: fixture.nativeElement as HTMLElement};
  }

  /** Simule le choix d'un fichier dans le champ d'import. */
  async function chooseFile(fixture: {whenStable(): Promise<unknown>}, el: HTMLElement, content: string) {
    const input = el.querySelector<HTMLInputElement>('[data-testid=import-file]')!;
    const transfer = new DataTransfer();
    transfer.items.add(new File([content], 'fichier.augcom', {type: 'application/json'}));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
    await new Promise(resolve => setTimeout(resolve, 50));
    await fixture.whenStable();
  }

  it('affiche le profil ouvert, les compteurs et l\'état de l\'enregistrement', async () => {
    const {el} = await render();
    expect(el.querySelector('h1')?.textContent).toContain('Données et sauvegarde');
    expect(el.querySelector('[data-testid=profile]')?.textContent).toContain('Mon profil');
    expect(el.querySelector('[data-testid=counts]')?.textContent).toContain('Grilles de ce profil : 1');
    expect(el.querySelector('.save-status')?.textContent).toContain('Aucune modification en cours.');
  });

  it('refuse un fichier de la version 1 avec un message clair, sans rien proposer d\'ajouter', async () => {
    const {fixture, el} = await render();
    await chooseFile(fixture, el, '{"ID":"#HOME","ElementList":[],"PageList":[]}');
    expect(el.querySelector('[role=status]')?.textContent).toContain('première version d\'AugCom');
    expect(el.querySelector('[data-testid=import-summary]')).toBeNull();
  });

  it('import d\'une grille : résumé, confirmation, puis grille ajoutée au profil', async () => {
    const {fixture, el} = await render();
    const workspace = TestBed.inject(WorkspaceService);
    const file = await TestBed.inject(BackupService).createBoardExport(workspace.board()!.id);
    await chooseFile(fixture, el, serializeAugcomFile(file));
    expect(el.querySelector('[data-testid=import-summary]')?.textContent).toContain('Grille « Grille d\'exemple » (6 pages)');

    el.querySelector<HTMLButtonElement>('[data-testid=import-confirm]')!.click();
    await new Promise(resolve => setTimeout(resolve, 200));
    await fixture.whenStable();
    expect(el.querySelector('[role=status]')?.textContent).toContain('Ajouté : profils : 0, grilles : 1.');
    expect(el.querySelector('[data-testid=counts]')?.textContent).toContain('Grilles de ce profil : 2');
  });

  it('images inutilisées : comptées, supprimées après confirmation seulement', async () => {
    const workspace = TestBed.inject(WorkspaceService);
    const images = TestBed.inject(PersonalImageService);
    await workspace.start();
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>';
    await images.save(await images.prepare(new Blob([svg], {type: 'image/svg+xml'}), 'essai'));
    const {fixture, el} = await render();
    const counts = () => el.querySelector('[data-testid=image-counts]')?.textContent;
    await vi.waitFor(() => expect(counts()).toContain('Images de ce profil : 1, dont inutilisées : 1.'));
    el.querySelector<HTMLButtonElement>('[data-testid=images-delete]')!.click();
    await fixture.whenStable();
    expect(await images.list()).toHaveLength(1);
    el.querySelector<HTMLButtonElement>('[data-testid=images-confirm]')!.click();
    await vi.waitFor(() => expect(counts()).toContain('Images de ce profil : 0'));
    expect(el.querySelector('[role=status]')?.textContent).toContain('Images supprimées : 1.');
  });

  it('safeFileName retire les caractères interdits', () => {
    expect(safeFileName('Ma grille : école/maison?')).toBe('Ma grille - école-maison-');
    expect(safeFileName('  ..  ')).toBe('augcom');
  });
});
