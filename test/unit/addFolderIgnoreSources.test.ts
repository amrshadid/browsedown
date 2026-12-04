/**
 * Adding a folder to a preview (ADR 0010) whatever git ignores it with: the
 * repository's `.gitignore`, its local `.git/info/exclude`, or a global excludes
 * file on the machine (`core.excludesFile`). Each added folder is listed as if
 * opened alone: the rule that hides it is overridden, the rules inside it still apply.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { discoverDocs, discoverSession } from '../../src/adapters/discovery';
import { addFolder } from '../../src/adapters/folders';
import type { Session } from '../../src/core';
import { git, isolatedGitEnv } from '../support/ignoreTableRepo';

const SOURCES = ['byGitignore', 'byExclude', 'byGlobal'] as const;

let base: string;
let root: string;
let globalConfig: string;
const saved = {
  global: process.env.GIT_CONFIG_GLOBAL,
  noSystem: process.env.GIT_CONFIG_NOSYSTEM,
};

function write(rel: string, content = `# ${rel}\n`): void {
  const target = join(root, ...rel.split('/'));
  mkdirSync(join(target, '..'), { recursive: true });
  writeFileSync(target, content);
}

function session(scopeRoot: string): Session {
  return {
    token: 't',
    mode: 'folder',
    scopeRoot,
    scopeName: 'x',
    entry: undefined,
    files: [],
    tree: [],
    treeHtml: undefined,
    discovery: undefined,
    truncated: false,
    fresh: false,
  };
}

const options = { trusted: true, includeIgnored: false };

beforeAll(() => {
  base = realpathSync.native(mkdtempSync(join(tmpdir(), 'browsedown-sources-')));
  root = join(base, 'repo');
  mkdirSync(root);
  // The machine's global excludes file, through a global config of our own.
  const globalExcludes = join(base, 'global-excludes');
  writeFileSync(globalExcludes, 'byGlobal/\n');
  globalConfig = join(base, 'gitconfig');
  writeFileSync(globalConfig, `[core]\n\texcludesFile = ${globalExcludes.replace(/\\/g, '/')}\n`);
  process.env.GIT_CONFIG_GLOBAL = globalConfig;
  process.env.GIT_CONFIG_NOSYSTEM = '1';

  write('docs/a.md');
  write('.gitignore', 'byGitignore/\n');
  for (const folder of SOURCES) {
    write(`${folder}/notes.md`);
    write(`${folder}/sub/deep.md`);
    // A rule inside the added folder still applies.
    write(`${folder}/.gitignore`, 'drafts/\n');
    write(`${folder}/drafts/wip.md`);
  }
  git(root, 'init', '-q');
  write('.git/info/exclude', 'byExclude/\n');
  // Commit with the global excludes file in effect, as on the developer's machine.
  const withGlobal = { ...isolatedGitEnv, GIT_CONFIG_GLOBAL: globalConfig };
  for (const args of [
    ['add', '.'],
    ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init'],
  ]) {
    execFileSync('git', args, { cwd: root, env: withGlobal, windowsHide: true });
  }
});

afterAll(() => {
  process.env.GIT_CONFIG_GLOBAL = saved.global;
  process.env.GIT_CONFIG_NOSYSTEM = saved.noSystem;
  rmSync(base, { recursive: true, force: true });
});

describe('adding an ignored folder, whatever ignores it', () => {
  it('git ignores all three folders: a preview of the repository lists none of them', async () => {
    const result = await discoverSession(session(root), options);
    expect(result.files).toEqual(['docs/a.md']);
    // Nothing in the three folders was committed: each is ignored by its own source.
    expect(git(root, 'ls-files').trim().split('\n').sort()).toEqual(['.gitignore', 'docs/a.md']);
  });

  it.each(SOURCES)(
    'adding %s/ to a repository preview lists it, with its own rules',
    async (folder) => {
      const s = session(root);
      expect(addFolder(s, join(root, folder))).toBe('added');
      const files = (await discoverSession(s, options)).files;
      expect(files).toEqual(
        expect.arrayContaining(['docs/a.md', `${folder}/notes.md`, `${folder}/sub/deep.md`]),
      );
      expect(files).not.toContain(`${folder}/drafts/wip.md`); // Its own .gitignore still applies.
      for (const other of SOURCES.filter((f) => f !== folder)) {
        expect(files.some((f) => f.startsWith(`${other}/`))).toBe(false); // Only what was added.
      }
    },
  );

  it.each(SOURCES)('adding %s/ to a docs/ preview puts both in one view', async (folder) => {
    const s = session(join(root, 'docs'));
    expect(addFolder(s, join(root, folder))).toBe('added');
    expect(s.scopeRoot).toBe(root);
    const files = (await discoverSession(s, options)).files;
    expect([...files].sort()).toEqual(
      [`${folder}/notes.md`, `${folder}/sub/deep.md`, 'docs/a.md'].sort(),
    );
  });

  it('a Browsedown view preview (whole workspace) keeps what it listed and adds the folder', async () => {
    const s = { ...session(root), includeIgnored: false };
    addFolder(s, join(root, 'byExclude'));
    const files = (await discoverSession(s, options)).files;
    expect([...files].sort()).toEqual(['byExclude/notes.md', 'byExclude/sub/deep.md', 'docs/a.md']);
  });

  it('Show Ignored Folders lists all three, each with its own rules', async () => {
    const files = (await discoverDocs(root, { trusted: true, includeIgnored: true })).files;
    for (const folder of SOURCES) {
      expect(files).toEqual(
        expect.arrayContaining([`${folder}/notes.md`, `${folder}/sub/deep.md`]),
      );
      expect(files).not.toContain(`${folder}/drafts/wip.md`);
    }
  });
});
