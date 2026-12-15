import { describe, expect, it } from 'vitest';
import { assetUrl, rewriteImages } from '../../src/app/data';
import { exportUrl, openPackageUrl } from '../../src/app/packages-api';

describe('subpath-relative client URLs', () => {
  it('builds relative asset and image URLs so the app works under / and /api/study-buddy/', () => {
    expect(assetUrl('srn2ps', 'img/fig1.png')).toBe('./data/srn2ps/img/fig1.png');
    expect(rewriteImages('srn2ps', '<p><img src="img/a.png"></p>')).toBe(
      '<p><img src="./data/srn2ps/img/a.png" loading="lazy"></p>',
    );
  });

  it('builds relative package export and package switch URLs', () => {
    expect(exportUrl('srn2ps')).toBe('./api/packages/srn2ps/export');
    expect(openPackageUrl('srn2ps')).toBe('?paket=srn2ps#/');
  });
});
