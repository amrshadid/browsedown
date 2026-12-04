import { describe, expect, it } from 'vitest';

import { addFolder, commonBase, isInFolderReals, layoutFolders } from '../../src/adapters/folders';
import { isInFolders, movedCandidates, renderMissingBody, type Session } from '../../src/core';

const folders = [
  { rel: 'docs', real: '/repo/docs' },
  { rel: '.notes', real: '/repo/.notes' },
];

function session(root: string): Session {
  return {
    token: 't',
    mode: 'folder',
    scopeRoot: root,
    scopeName: root.split('/').pop() ?? '',
    entry: undefined,
    files: [],
    tree: [],
    treeHtml: undefined,
    discovery: undefined,
    truncated: false,
    fresh: false,
  };
}

describe('isInFolders', () => {
  it.each([
    ['docs/a.md', true],
    ['docs', true],
    ['.notes/plans/x.md', true],
    ['src/a.md', false],
    ['docs2/a.md', false], // A sibling with a shared prefix is not inside.
    ['README.md', false],
  ])('%s → %s', (path, expected) => {
    expect(isInFolders(folders, path, false)).toBe(expected);
  });

  it('serves the whole base without folders', () => {
    expect(isInFolders(undefined, 'anything/at/all.md', false)).toBe(true);
  });

  it('compares case-insensitively only when asked (Windows)', () => {
    expect(isInFolders(folders, 'Docs/a.md', false)).toBe(false);
    expect(isInFolders(folders, 'Docs/a.md', true)).toBe(true);
  });
});

describe('movedCandidates', () => {
  it('puts the old path under each earlier base, newest first', () => {
    expect(movedCandidates(['docs', 'repo/docs'], 'a.md')).toEqual(['docs/a.md', 'repo/docs/a.md']);
    expect(movedCandidates(undefined, 'a.md')).toEqual([]);
  });
});

describe('layoutFolders', () => {
  it('puts several folders under their deepest common base', () => {
    expect(layoutFolders(['/repo/docs', '/repo/.notes'], 'linux')).toEqual({
      base: '/repo',
      folders: folders,
    });
    expect(layoutFolders(['/repo/a/x', '/repo/a/y'], 'linux')?.base).toBe('/repo/a');
  });

  it('keeps the outermost folder: repeats and folders inside others are dropped', () => {
    expect(layoutFolders(['/repo/docs', '/repo/docs/sub', '/repo/docs'], 'linux')).toEqual({
      base: '/repo/docs',
      folders: undefined,
    });
    expect(layoutFolders(['/repo/docs/sub', '/repo/docs'], 'linux')?.folders).toBeUndefined();
  });

  it('refuses folders on different Windows drives', () => {
    expect(layoutFolders(['C:\\repo\\docs', 'D:\\notes'], 'win32')).toBeUndefined();
    expect(commonBase(['C:\\repo\\docs', 'c:\\Repo\\notes'], 'win32')).toBe('C:\\repo');
  });

  it('works up to the file-system root', () => {
    expect(commonBase(['/a/x', '/b/y'], 'linux')).toBe('/');
    expect(layoutFolders(['/a/x', '/b/y'], 'linux')?.folders?.map((f) => f.rel)).toEqual([
      'a/x',
      'b/y',
    ]);
  });
});

describe('addFolder', () => {
  it('moves the base up and remembers the old one for old URLs', () => {
    const s = session('/repo/docs');
    expect(addFolder(s, '/repo/.notes', 'linux')).toBe('added');
    expect(s.scopeRoot).toBe('/repo');
    expect(s.scopeName).toBe('repo');
    expect(s.folders).toEqual(folders);
    expect(s.movedFrom).toEqual(['docs']);
  });

  it('chains earlier bases when the base moves again', () => {
    const s = session('/w/repo/docs');
    addFolder(s, '/w/repo/.notes', 'linux');
    addFolder(s, '/w/other', 'linux');
    expect(s.scopeRoot).toBe('/w');
    expect(s.movedFrom).toEqual(['repo', 'repo/docs']);
    expect(s.folders?.map((f) => f.rel)).toEqual(['repo/docs', 'repo/.notes', 'other']);
  });

  it('does nothing for a folder already chosen', () => {
    const s = session('/repo/docs');
    expect(addFolder(s, '/repo/docs', 'linux')).toBe('already');
    expect(s.folders).toBeUndefined();
    expect(s.extra).toBeUndefined();
  });

  it('lists a folder inside what is served (an ignored one), keeping the base', () => {
    const s = session('/repo'); // A whole-workspace preview, like the Browsedown view's.
    expect(addFolder(s, '/repo/.notes', 'linux')).toBe('added');
    expect(s.scopeRoot).toBe('/repo');
    expect(s.folders).toBeUndefined();
    expect(s.extra).toEqual(['/repo/.notes']);
    expect(addFolder(s, '/repo/.notes', 'linux')).toBe('already');
    expect(addFolder(s, '/repo/.notes/plans', 'linux')).toBe('already');
  });

  it('replaces a folder with its parent', () => {
    const s = session('/repo/docs');
    expect(addFolder(s, '/repo', 'linux')).toBe('added');
    expect(s.scopeRoot).toBe('/repo');
    expect(s.folders).toBeUndefined();
    expect(s.movedFrom).toEqual(['docs']);
  });

  it('refuses a folder on another Windows drive and leaves the session alone', () => {
    const s = session('C:\\repo\\docs');
    expect(addFolder(s, 'D:\\notes', 'win32')).toBe('no-base');
    expect(s.scopeRoot).toBe('C:\\repo\\docs');
  });
});

describe('isInFolderReals', () => {
  it('judges real paths: a symlink target outside every folder is refused', () => {
    expect(isInFolderReals(folders, '/repo/docs/a.md', 'linux')).toBe(true);
    expect(isInFolderReals(folders, '/repo/src/secret.md', 'linux')).toBe(false);
    expect(isInFolderReals(folders, '/repo/docs2/a.md', 'linux')).toBe(false);
    expect(isInFolderReals(undefined, '/anywhere.md', 'linux')).toBe(true);
  });
});

describe('renderMissingBody for several folders', () => {
  it('names the folders and how to add one', () => {
    const body = renderMissingBody('../src/<x>.md', 'outside', 'repo', ['docs', '<b>']);
    expect(body).toContain('outside the folders you opened');
    expect(body).toContain('<strong>docs</strong>');
    expect(body).toContain('&lt;b&gt;');
    expect(body).not.toContain('<b>');
    expect(body).toContain('Add to Browsedown Preview');
  });

  it('suggests adding the folder only where a folder can be added', () => {
    expect(renderMissingBody('../x.md', 'outside', 'docs', undefined, true)).toContain(
      'Add to Browsedown Preview',
    );
    const plain = renderMissingBody('../x.md', 'outside', 'docs');
    expect(plain).not.toContain('Add to Browsedown Preview');
    expect(plain).toContain('Open a folder that contains both files');
  });
});
