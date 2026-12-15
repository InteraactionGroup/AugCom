import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {createId} from '../../core/model/ids';
import {APP_DB_NAME, AppDatabase, STORES} from '../../core/storage/app-database';
import {AugcomRepository} from '../../core/storage/augcom-repository';
import {BackupService} from '../../core/storage/backup.service';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {ProfilesComponent} from './profiles.component';

describe('Profils', () => {
  let fixture: ComponentFixture<ProfilesComponent>;
  let workspace: WorkspaceService;
  let repository: AugcomRepository;
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), {provide: APP_DB_NAME, useValue: `AugComDB-test-${createId()}`}],
    });
    workspace = TestBed.inject(WorkspaceService);
    repository = TestBed.inject(AugcomRepository);
    await workspace.start();
    fixture = TestBed.createComponent(ProfilesComponent);
    el = fixture.nativeElement;
    document.body.appendChild(el);
    await fixture.whenStable();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await workspace.flush();
    fixture.destroy();
    el.remove();
    await TestBed.inject(AppDatabase).deleteForTests();
  });

  const cards = () => [...el.querySelectorAll<HTMLElement>('[data-testid=profile-card]')];
  const names = () => cards().map(card => card.querySelector('h2')!.textContent);
  const opened = () => cards().findIndex(card => card.querySelector('[data-testid=profile-open-mark]'));
  const message = () => el.querySelector('[data-testid=profiles-message]')!.textContent;
  async function click(testId: string, card?: number) {
    (card === undefined ? el : cards()[card]).querySelector<HTMLElement>(`[data-testid=${testId}]`)!.click();
    await fixture.whenStable();
  }
  async function type(selector: string, value: string) {
    const input = el.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }
  async function create(name: string) {
    await type('#new-profile', name);
    await click('profile-create');
    await vi.waitFor(() => expect(message()).toContain('créé'));
    await fixture.whenStable();
  }

  it('crée un profil et l\'ouvre ; chacun garde ses grilles et ses réglages', async () => {
    expect(el.querySelector('[data-testid=profile-delete]')).toBeNull();
    const first = workspace.profile()!.id;
    workspace.updateSettings(settings => {
      settings.display.fontSizePx = 30;
    });
    await click('profile-create');
    expect(workspace.profiles()).toHaveLength(1);
    await create(' Léa ');
    expect(names()).toStrictEqual(['Mon profil', 'Léa']);
    expect(opened()).toBe(1);
    expect(workspace.settings().display.fontSizePx).toBe(16);
    expect(workspace.boards().every(board => board.profileId === workspace.profile()!.id)).toBe(true);

    await click('profile-open', 0);
    await vi.waitFor(() => expect(opened()).toBe(0));
    expect(workspace.profile()!.id).toBe(first);
    expect(workspace.settings().display.fontSizePx).toBe(30);
    expect(await repository.getActiveProfileId()).toBe(first);
  });

  it('modifie le nom et la photo d\'un profil fermé ; la photo appartient à ce profil', async () => {
    await create('Léa');
    await click('profile-edit', 0);
    expect(document.activeElement?.id).toBe('profile-name');
    await type('#profile-name', 'Tom');
    const canvas = Object.assign(document.createElement('canvas'), {width: 20, height: 10});
    canvas.getContext('2d')!.fillRect(0, 0, 20, 10);
    const blob = await new Promise<Blob>(resolve => canvas.toBlob(result => resolve(result!)));
    const files = new DataTransfer();
    files.items.add(new File([blob], 'photo.png', {type: 'image/png'}));
    const input = el.querySelector<HTMLInputElement>('#profile-photo')!;
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(el.querySelector('[data-testid=photo-remove]')).not.toBeNull());
    const tom = workspace.profiles()[0].id;
    expect(await repository.listMedia(tom)).toHaveLength(0);
    await vi.waitFor(() => expect(el.querySelector('[data-testid=profile-save]')!.getAttribute('aria-disabled')).toBe('false'));
    await click('profile-save');
    await vi.waitFor(() => expect(names()).toStrictEqual(['Tom', 'Léa']));
    const [photo] = await repository.listMedia(tom);
    expect(photo).toMatchObject({profileId: tom, name: 'Tom'});
    expect(await repository.getProfile(tom)).toMatchObject({name: 'Tom', avatarMediaId: photo.id});
    expect(cards()[0].querySelector('img.avatar')).not.toBeNull();
    expect(workspace.profile()!.name).toBe('Léa');
  });

  it('supprime après confirmation le profil ouvert, avec ses données, et en ouvre un autre', async () => {
    await create('Léa');
    const lea = workspace.profile()!.id;
    // Modification en attente : elle ne doit rien recréer.
    workspace.updateBoard(board => {
      board.name = 'Autre';
    });
    await click('profile-delete', 1);
    expect(workspace.profiles()).toHaveLength(2);
    await click('profile-delete-confirm');
    await vi.waitFor(() => expect(names()).toStrictEqual(['Mon profil']));
    expect(opened()).toBe(0);
    await new Promise(resolve => setTimeout(resolve, 700));
    expect(await repository.listBoards(lea)).toHaveLength(0);
    await expect(workspace.deleteProfile(workspace.profile()!.id)).rejects.toMatchObject({key: 'error.lastProfile'});
  });

  it('exporte un seul profil', async () => {
    await create('Léa');
    const file = await TestBed.inject(BackupService).createBackup(workspace.profile()!.id);
    expect(file.kind === 'backup' && file.profiles.map(item => item.profile.name)).toStrictEqual(['Léa']);
  });

  it('changer de profil est refusé si les dernières modifications ne s\'enregistrent pas', async () => {
    await create('Léa');
    const save = vi.spyOn(repository, 'saveBoard').mockRejectedValue(new Error('plein'));
    workspace.updateBoard(board => {
      board.name = 'À garder';
    });
    await click('profile-open', 0);
    await vi.waitFor(() => expect(message()).toContain('n\'ont pas pu être enregistrées'));
    expect(opened()).toBe(1);
    expect(workspace.board()!.name).toBe('À garder');
    save.mockRestore();
    expect(await workspace.flush()).toBe(true);
  });

  it('un profil illisible n\'empêche pas d\'en ouvrir un autre, ni de le supprimer', async () => {
    await create('Léa');
    const broken = workspace.profiles()[0].id;
    await TestBed.inject(AppDatabase).transaction(STORES.boards, 'readwrite', async tx => {
      tx.objectStore(STORES.boards).put({id: 'abimee', profileId: broken});
    });
    await click('profile-open', 0);
    await vi.waitFor(() => expect(el.querySelector('[data-testid=profiles-load-error]')).not.toBeNull());
    expect(names()).toStrictEqual(['Mon profil', 'Léa']);
    expect(opened()).toBe(-1);
    await vi.waitFor(() => expect(cards()[0].querySelector('[data-testid=profile-delete]')).not.toBeNull());
    await click('profile-delete', 0);
    await click('profile-delete-confirm');
    await vi.waitFor(() => expect(names()).toStrictEqual(['Léa']));
    await vi.waitFor(() => expect(opened()).toBe(0));
  });
});
