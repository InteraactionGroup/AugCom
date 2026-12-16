import {TestBed} from '@angular/core/testing';
import {createTile} from '../model/board-editing';
import {createId} from '../model/ids';
import {APP_DB_NAME, AppDatabase} from '../storage/app-database';
import {AugcomRepository} from '../storage/augcom-repository';
import {WorkspaceService} from '../storage/workspace.service';
import {PersonalImageService, reduceImage} from './personal-image.service';

/** Image de synthèse ; `alpha` laisse la moitié droite transparente. */
async function picture(width: number, height: number, type = 'image/png', alpha = false): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#c00000';
  context.fillRect(0, 0, alpha ? width / 2 : width, height);
  return new Promise(resolve => canvas.toBlob(blob => resolve(blob!), type));
}

async function size(blob: Blob): Promise<number[]> {
  const bitmap = await createImageBitmap(blob);
  return [bitmap.width, bitmap.height];
}

describe('Images personnelles', () => {
  it('réduit une grande photo en JPEG, sans agrandir une petite image', async () => {
    const photo = await reduceImage(await picture(2000, 1000, 'image/jpeg'));
    expect(photo.type).toBe('image/jpeg');
    expect(await size(photo)).toStrictEqual([800, 400]);
    expect(await size(await reduceImage(await picture(120, 300)))).toStrictEqual([120, 300]);
  });

  it('garde la transparence (PNG) et dessine une image vectorielle en grand', async () => {
    expect((await reduceImage(await picture(100, 100, 'image/png', true))).type).toBe('image/png');
    const svg = new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10"/></svg>'],
      {type: 'image/svg+xml'});
    expect(await size(await reduceImage(svg))).toStrictEqual([800, 400]);
  });

  it('refuse un fichier qui n\'est pas une image lisible', async () => {
    await expect(reduceImage(new Blob(['bonjour'], {type: 'image/png'}))).rejects.toMatchObject({key: 'error.imageUnreadable'});
  });

  it('ne supprime que les images absentes de toutes les grilles du profil', async () => {
    TestBed.configureTestingModule({providers: [{provide: APP_DB_NAME, useValue: `AugComDB-test-${createId()}`}]});
    try {
      const workspace = TestBed.inject(WorkspaceService);
      const service = TestBed.inject(PersonalImageService);
      await workspace.start();
      const used = await service.prepare(await picture(10, 10), 'utilisée');
      const unused = await service.prepare(await picture(10, 10), 'inutilisée');
      await service.save(used);
      await service.save(unused);
      workspace.updateBoard(board => {
        const tile = createTile(3, 0);
        tile.forms[0] = {text: 'papa', spokenText: null, image: {kind: 'media', mediaId: used.id}, grammar: {}};
        board.pages[0].tiles.push(tile);
      });
      // La modification n'est pas encore écrite dans la base : elle doit quand même compter.
      expect((await service.listUnused()).map(record => record.id)).toStrictEqual([unused.id]);
      expect(await service.deleteUnused()).toBe(1);
      expect((await service.list()).map(record => record.id)).toStrictEqual([used.id]);
      expect(await TestBed.inject(AugcomRepository).getMedia(unused.id)).toBeUndefined();
    } finally {
      await TestBed.inject(AppDatabase).deleteForTests();
    }
  });
});
