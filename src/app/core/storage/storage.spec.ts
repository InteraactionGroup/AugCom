import {TestBed} from '@angular/core/testing';
import {Board} from '../model/board.model';
import {createId, nowIso} from '../model/ids';
import {MediaRecord, Profile} from '../model/profile.model';
import {defaultSettings} from '../model/settings.model';
import {createStarterBoard} from '../model/starter-board';
import {APP_DB_NAME, APP_DB_VERSION, AppDatabase, BY_PROFILE, requestResult, STORES, upgradeAppDatabase} from './app-database';
import {AugcomRepository} from './augcom-repository';
import {AutoSaver} from './auto-saver';
import {
  AUGCOM_FILE_VERSION,
  AugcomFile,
  AugcomFileError,
  BackupFile,
  base64ToBytes,
  bytesToBase64,
  parseAugcomFile,
  serializeAugcomFile,
} from './augcom-file';
import {BackupService} from './backup.service';
import {WorkspaceService} from './workspace.service';

/** Configure TestBed sur une base temporaire au nom unique (jamais `AugComDB`). */
function useTemporaryDatabase(): void {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{provide: APP_DB_NAME, useValue: `AugComDB-test-${createId()}`}],
    });
  });
  afterEach(async () => {
    await TestBed.inject(AppDatabase).deleteForTests();
  });
}

function newProfile(name = 'Léa'): Profile {
  const now = nowIso();
  return {id: createId(), name, avatarMediaId: null, createdAt: now, updatedAt: now};
}

function newMedia(profileId: string, content = 'image-png'): MediaRecord {
  return {id: createId(), profileId, name: 'photo.png', type: 'image/png', blob: new Blob([content], {type: 'image/png'}), createdAt: nowIso()};
}

/** Grille de départ dont la première case utilise une image personnelle. */
function boardWithMedia(profileId: string, mediaId: string): Board {
  const board = createStarterBoard(profileId, 'fr');
  board.pages[0].tiles[0].forms[0].image = {kind: 'media', mediaId};
  return board;
}

describe('Base IndexedDB', () => {
  useTemporaryDatabase();

  it('création depuis zéro : stores et index par profil', async () => {
    const db = await TestBed.inject(AppDatabase).open();
    expect(db.version).toBe(APP_DB_VERSION);
    expect(Array.from(db.objectStoreNames).sort()).toStrictEqual(['boards', 'media', 'meta', 'profiles', 'settings']);
    const tx = db.transaction([STORES.boards, STORES.media], 'readonly');
    expect(tx.objectStore(STORES.boards).indexNames.contains(BY_PROFILE)).toBe(true);
    expect(tx.objectStore(STORES.media).indexNames.contains(BY_PROFILE)).toBe(true);
  });

  it('la migration relancée sur une base à jour ne recrée rien et ne lève pas d\'erreur', async () => {
    const db = await TestBed.inject(AppDatabase).open();
    expect(() => upgradeAppDatabase(db, APP_DB_VERSION)).not.toThrow();
  });

  it('une transaction en échec n\'écrit rien (tout ou rien)', async () => {
    const database = TestBed.inject(AppDatabase);
    const profile = newProfile();
    await expect(database.transaction(STORES.profiles, 'readwrite', async tx => {
      await requestResult(tx.objectStore(STORES.profiles).put(profile));
      throw new Error('échec simulé');
    })).rejects.toThrow('échec simulé');
    expect(await TestBed.inject(AugcomRepository).getProfile(profile.id)).toBeUndefined();
  });
});

describe('AugcomRepository', () => {
  useTemporaryDatabase();

  it('crée un profil avec réglages, grilles et médias, et les relit', async () => {
    const repository = TestBed.inject(AugcomRepository);
    const profile = newProfile();
    const media = newMedia(profile.id);
    const board = boardWithMedia(profile.id, media.id);
    await repository.createProfile(profile, defaultSettings('en'), [board], [media]);

    expect(await repository.listProfiles()).toStrictEqual([profile]);
    expect(await repository.listBoards(profile.id)).toStrictEqual([board]);
    expect((await repository.getSettings(profile.id)).language).toBe('en');
    const stored = await repository.getMedia(media.id);
    expect(await stored!.blob.text()).toBe('image-png');
  });

  it('refuse d\'enregistrer une grille incohérente et ne l\'écrit pas', async () => {
    const repository = TestBed.inject(AugcomRepository);
    const profile = newProfile();
    const board = createStarterBoard(profile.id, 'fr');
    await repository.createProfile(profile, defaultSettings(), [board]);

    const broken = structuredClone(board);
    broken.pages[0].tiles[1].x = 0;
    await expect(repository.saveBoard(broken)).rejects.toThrow('chevauche');
    expect(await repository.getBoard(board.id)).toStrictEqual(board);
  });

  it('refuse une grille dont le profil n\'existe pas', async () => {
    const repository = TestBed.inject(AugcomRepository);
    await expect(repository.saveBoard(createStarterBoard('inconnu', 'fr'))).rejects.toThrow('Profil inconnu');
  });

  it('supprime un profil avec ses grilles, médias et réglages, sans toucher aux autres', async () => {
    const repository = TestBed.inject(AugcomRepository);
    const a = newProfile('A');
    const b = newProfile('B');
    const mediaA = newMedia(a.id);
    await repository.createProfile(a, defaultSettings(), [boardWithMedia(a.id, mediaA.id)], [mediaA]);
    await repository.createProfile(b, defaultSettings(), [createStarterBoard(b.id, 'fr')]);
    await repository.setActiveProfileId(a.id);

    await repository.deleteProfile(a.id);

    expect((await repository.listProfiles()).map(p => p.name)).toStrictEqual(['B']);
    expect(await repository.listBoards(a.id)).toStrictEqual([]);
    expect(await repository.listMedia(a.id)).toStrictEqual([]);
    expect(await repository.getActiveProfileId()).toBeNull();
    expect((await repository.listBoards(b.id)).length).toBe(1);
  });

  it('normalise des réglages abîmés et refuse de servir une grille abîmée', async () => {
    const repository = TestBed.inject(AugcomRepository);
    const database = TestBed.inject(AppDatabase);
    const profile = newProfile();
    const board = createStarterBoard(profile.id, 'fr');
    await repository.createProfile(profile, defaultSettings(), [board]);
    await database.transaction([STORES.settings, STORES.boards], 'readwrite', async tx => {
      tx.objectStore(STORES.settings).put({profileId: profile.id, settings: {speech: {volume: 12}}});
      tx.objectStore(STORES.boards).put({...board, pages: []});
    });

    expect((await repository.getSettings(profile.id)).speech.volume).toBe(1);
    await expect(repository.getBoard(board.id)).rejects.toThrow('au moins une page');
  });
});

describe('AutoSaver', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('regroupe les modifications rapprochées et n\'écrit que la dernière', async () => {
    const save = vi.fn<(value: number) => Promise<void>>().mockResolvedValue(undefined);
    const saver = new AutoSaver(save, 500);
    saver.schedule(1);
    saver.schedule(2);
    saver.schedule(3);
    expect(saver.status()).toBe('pending');
    await vi.advanceTimersByTimeAsync(500);
    expect(save.mock.calls).toStrictEqual([[3]]);
    expect(saver.status()).toBe('saved');
  });

  it('après un échec, garde la valeur et la réécrit au flush suivant', async () => {
    const save = vi.fn<(value: string) => Promise<void>>()
      .mockRejectedValueOnce(new Error('quota'))
      .mockResolvedValue(undefined);
    const saver = new AutoSaver(save, 500);
    saver.schedule('a');
    expect(await saver.flush()).toBe(false);
    expect(saver.status()).toBe('error');
    expect(saver.hasUnsavedChanges()).toBe(true);
    expect(await saver.flush()).toBe(true);
    expect(save.mock.calls).toStrictEqual([['a'], ['a']]);
    expect(saver.status()).toBe('saved');
  });

  it('ne lance jamais deux écritures en même temps et finit par la plus récente', async () => {
    let active = 0;
    let maxActive = 0;
    const written: number[] = [];
    const saver = new AutoSaver<number>(async value => {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise(resolve => setTimeout(resolve, 100));
      written.push(value);
      active--;
    }, 10);
    saver.schedule(1);
    await vi.advanceTimersByTimeAsync(20);
    saver.schedule(2);
    const flushed = saver.flush();
    await vi.advanceTimersByTimeAsync(300);
    expect(await flushed).toBe(true);
    expect(maxActive).toBe(1);
    expect(written).toStrictEqual([1, 2]);
  });
});

describe('WorkspaceService', () => {
  useTemporaryDatabase();

  it('premier lancement : crée un profil et la grille d\'exemple, enregistrés', async () => {
    const workspace = TestBed.inject(WorkspaceService);
    await workspace.start('en');
    expect(workspace.state()).toBe('ready');
    expect(workspace.profile()?.name).toBe('My profile');
    expect(workspace.board()?.name).toBe('Sample board');
    expect(workspace.settings().activeBoardId).toBe(workspace.board()?.id);

    const repository = TestBed.inject(AugcomRepository);
    expect(await repository.getActiveProfileId()).toBe(workspace.profile()?.id);
    expect(await repository.listBoards(workspace.profile()!.id)).toStrictEqual([workspace.board()]);
  });

  it('les modifications sont appliquées tout de suite et enregistrées automatiquement', async () => {
    const workspace = TestBed.inject(WorkspaceService);
    await workspace.start();
    workspace.updateBoard(board => {
      board.pages[0].tiles[0].forms[0].text = 'je';
    });
    workspace.updateSettings(settings => {
      settings.selection.dwellEnabled = true;
    });
    expect(workspace.board()?.pages[0].tiles[0].forms[0].text).toBe('je');
    expect(workspace.saveStatus()).toBe('pending');

    expect(await workspace.flush()).toBe(true);
    expect(workspace.saveStatus()).toBe('saved');
    const repository = TestBed.inject(AugcomRepository);
    expect((await repository.getBoard(workspace.board()!.id))?.pages[0].tiles[0].forms[0].text).toBe('je');
    expect((await repository.getSettings(workspace.profile()!.id)).selection.dwellEnabled).toBe(true);
  });

  it('une modification qui rendrait la grille incohérente est refusée et n\'est pas appliquée', async () => {
    const workspace = TestBed.inject(WorkspaceService);
    await workspace.start();
    const before = workspace.board();
    expect(() => workspace.updateBoard(board => {
      board.homePageId = 'absente';
    })).toThrow('page inconnue');
    expect(workspace.board()).toBe(before);
    expect(workspace.hasUnsavedChanges()).toBe(false);
  });

  it('au relancement, retrouve le même profil et ses modifications', async () => {
    const workspace = TestBed.inject(WorkspaceService);
    await workspace.start();
    workspace.updateBoard(board => {
      board.name = 'Ma grille';
    });
    await workspace.flush();
    const profileId = workspace.profile()!.id;

    await workspace.reload();
    expect(workspace.profile()?.id).toBe(profileId);
    expect(workspace.board()?.name).toBe('Ma grille');
    expect((await TestBed.inject(AugcomRepository).listProfiles()).length).toBe(1);
  });

  it('passe en erreur, sans rejeter, si la base contient une grille abîmée', async () => {
    const workspace = TestBed.inject(WorkspaceService);
    await workspace.start();
    const board = workspace.board()!;
    await TestBed.inject(AppDatabase).transaction(STORES.boards, 'readwrite', async tx => {
      tx.objectStore(STORES.boards).put({...board, homePageId: 'absente'});
    });
    await workspace.reload();
    expect(workspace.state()).toBe('error');
    expect(String(workspace.error())).toContain('page inconnue');
  });
});

describe('Fichiers .augcom', () => {
  useTemporaryDatabase();

  it('base64 : aller-retour exact, y compris sur un contenu binaire volumineux', () => {
    const bytes = new Uint8Array(100_000).map((_, i) => (i * 7) % 256);
    expect(base64ToBytes(bytesToBase64(bytes))).toStrictEqual(bytes);
  });

  it('sauvegarde complète puis restauration : profils ajoutés avec des identifiants neufs, images intactes', async () => {
    const repository = TestBed.inject(AugcomRepository);
    const profile = newProfile('Léa');
    const media = newMedia(profile.id, 'contenu de la photo');
    const board = boardWithMedia(profile.id, media.id);
    await repository.createProfile(profile, {...defaultSettings(), activeBoardId: board.id}, [board], [media]);
    await repository.setActiveProfileId(profile.id);
    await TestBed.inject(WorkspaceService).start();

    const backup = TestBed.inject(BackupService);
    const text = serializeAugcomFile(await backup.createBackup());
    const parsed = parseAugcomFile(text);
    expect(parsed.kind).toBe('backup');
    expect(await backup.restore(parsed)).toStrictEqual({profiles: 1, boards: 1});

    const profiles = await repository.listProfiles();
    expect(profiles.map(p => p.name)).toStrictEqual(['Léa', 'Léa']);
    const restored = profiles.find(p => p.id !== profile.id)!;
    const [restoredBoard] = await repository.listBoards(restored.id);
    expect(restoredBoard.id).not.toBe(board.id);
    expect((await repository.getSettings(restored.id)).activeBoardId).toBe(restoredBoard.id);
    const image = restoredBoard.pages[0].tiles[0].forms[0].image;
    expect(image?.kind).toBe('media');
    const restoredMedia = await repository.getMedia((image as {mediaId: string}).mediaId);
    expect(restoredMedia?.profileId).toBe(restored.id);
    expect(await restoredMedia!.blob.text()).toBe('contenu de la photo');
    // L'original est intact.
    expect(await repository.listBoards(profile.id)).toStrictEqual([board]);
  });

  it('export d\'une grille puis import dans le profil ouvert', async () => {
    const workspace = TestBed.inject(WorkspaceService);
    await workspace.start();
    const backup = TestBed.inject(BackupService);
    const file = parseAugcomFile(serializeAugcomFile(await backup.createBoardExport(workspace.board()!.id)));
    expect(file.kind).toBe('board');
    expect(await backup.restore(file)).toStrictEqual({profiles: 0, boards: 1});
    expect(workspace.boards().length).toBe(2);
    expect(new Set(workspace.boards().map(b => b.id)).size).toBe(2);
  });

  function reason(text: string): string {
    try {
      parseAugcomFile(text);
      return 'accepté';
    } catch (error) {
      expect(error).toBeInstanceOf(AugcomFileError);
      return (error as AugcomFileError).reason;
    }
  }

  function backupText(change: (file: BackupFile) => void): string {
    const profile = newProfile();
    const file: BackupFile = {
      format: 'augcom', version: AUGCOM_FILE_VERSION, appVersion: '2.0.0', exportedAt: nowIso(), kind: 'backup',
      profiles: [{profile, settings: defaultSettings(), boards: [createStarterBoard(profile.id, 'fr')], media: []}],
    };
    change(file);
    return JSON.stringify(file);
  }

  it('reconnaît et refuse les fichiers invalides avec un motif précis', () => {
    expect(reason(backupText(() => undefined))).toBe('accepté');
    expect(reason('pas du json')).toBe('file.error.notJson');
    expect(reason('{"ID":"#HOME","ElementList":[],"PageList":[]}')).toBe('file.error.legacy');
    expect(reason('{"nom":"autre chose"}')).toBe('file.error.notAugcom');
    expect(reason('[1,2]')).toBe('file.error.notAugcom');
    expect(reason(backupText(file => {
      file.version = AUGCOM_FILE_VERSION + 1;
    }))).toBe('file.error.tooRecent');
    expect(reason(backupText(file => {
      file.profiles[0].boards[0].pages = [];
    }))).toBe('file.error.invalid');
    expect(reason(backupText(file => {
      file.profiles[0].boards[0].pages[0].tiles[0].forms[0].image = {kind: 'media', mediaId: 'absente'};
    }))).toBe('file.error.invalid');
    expect(reason(backupText(file => {
      file.profiles[0].media = [{id: 'm', name: 'x.svg', type: 'text/html', data: ''}];
    }))).toBe('file.error.invalid');
    expect(reason(backupText(file => {
      file.profiles[0].boards[0].profileId = 'autre';
    }))).toBe('file.error.invalid');
  });

  it('un fichier refusé n\'écrit rien dans la base', async () => {
    const workspace = TestBed.inject(WorkspaceService);
    await workspace.start();
    let file: AugcomFile | null = null;
    try {
      file = parseAugcomFile('{"format":"augcom","version":1,"kind":"backup","profiles":[{"profile":{}}]}');
    } catch {
      // attendu
    }
    expect(file).toBeNull();
    expect((await TestBed.inject(AugcomRepository).listProfiles()).length).toBe(1);
  });
});
