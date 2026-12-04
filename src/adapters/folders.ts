/**
 * Several folders in one preview (ADR 0010): choosing the base, and adding a
 * folder to an open session. Callers pass real paths. The lexical checks are in
 * `core/folders.ts`.
 */
import * as path from 'node:path';

import type { Session, SessionFolder } from '../core';
import { isStrictlyInside } from './scopedFile';

/** Where a session's folders live: one folder alone, or several under a base. */
export interface FolderLayout {
  readonly base: string;
  /** Absent for a single folder: the session is then exactly a classic one. */
  readonly folders: readonly SessionFolder[] | undefined;
}

export type AddResult = 'added' | 'already' | 'no-base';

/**
 * The folders to serve, outermost kept: a folder inside another chosen one is
 * dropped, and so are repeats. Order is kept. `undefined` when they share no
 * folder (different Windows drives).
 */
export function layoutFolders(
  reals: readonly string[],
  platform: NodeJS.Platform = process.platform,
): FolderLayout | undefined {
  const kept: string[] = [];
  for (const real of reals) {
    if (kept.some((other) => covers(other, real, platform))) {
      continue;
    }
    for (let i = kept.length - 1; i >= 0; i -= 1) {
      if (covers(real, kept[i] ?? '', platform)) {
        kept.splice(i, 1);
      }
    }
    kept.push(real);
  }
  const first = kept[0];
  if (first === undefined) {
    return undefined;
  }
  if (kept.length === 1) {
    return { base: first, folders: undefined };
  }
  const base = commonBase(kept, platform);
  if (base === undefined) {
    return undefined;
  }
  return { base, folders: kept.map((real) => ({ rel: relative(base, real, platform), real })) };
}

/**
 * Adds `real` (a folder's real path) to a folder session, in place: its base,
 * name, folders and earlier bases change; its token doesn't. The caller then
 * rediscovers. `already` when the folder is served already.
 */
export function addFolder(
  session: Session,
  real: string,
  platform: NodeJS.Platform = process.platform,
): AddResult {
  const current = session.folders?.map((folder) => folder.real) ?? [session.scopeRoot];
  if (current.some((folder) => covers(folder, real, platform))) {
    // Already served, but maybe not listed (an ignored folder): list it as if opened alone.
    const extra = session.extra ?? [];
    const listed =
      current.some((folder) => same(folder, real, platform)) ||
      extra.some((folder) => covers(folder, real, platform));
    if (listed) {
      return 'already';
    }
    session.extra = [...(session.extra ?? []), real];
    return 'added';
  }
  const layout = layoutFolders([...current, real], platform);
  if (layout === undefined) {
    return 'no-base';
  }
  const oldBase = session.scopeRoot;
  if (!same(layout.base, oldBase, platform) && isStrictlyInside(layout.base, oldBase, platform)) {
    // Old URLs are relative to the old base: remember where it sits now (ADR 0010 §6).
    const prefix = relative(layout.base, oldBase, platform);
    session.movedFrom = [prefix, ...(session.movedFrom ?? []).map((p) => `${prefix}/${p}`)];
  }
  session.scopeRoot = layout.base;
  session.scopeName = path.basename(layout.base) || layout.base;
  if (layout.folders === undefined) {
    delete session.folders;
  } else {
    session.folders = layout.folders;
  }
  return 'added';
}

/** Whether `real` is inside one of the session's folders (always, without folders). */
export function isInFolderReals(
  folders: readonly SessionFolder[] | undefined,
  real: string,
  platform: NodeJS.Platform = process.platform,
): boolean {
  return folders === undefined || folders.some((folder) => covers(folder.real, real, platform));
}

/** The deepest folder that contains every path, or `undefined` (different drives). */
export function commonBase(
  reals: readonly string[],
  platform: NodeJS.Platform = process.platform,
): string | undefined {
  const api = apiFor(platform);
  let base = reals[0];
  if (base === undefined) {
    return undefined;
  }
  for (const real of reals.slice(1)) {
    while (!covers(base, real, platform)) {
      const up = api.dirname(base);
      if (up === base) {
        return undefined;
      }
      base = up;
    }
  }
  return base;
}

function covers(folder: string, real: string, platform: NodeJS.Platform): boolean {
  return same(folder, real, platform) || isStrictlyInside(folder, real, platform);
}

function same(a: string, b: string, platform: NodeJS.Platform): boolean {
  return apiFor(platform).relative(a, b) === '';
}

function relative(base: string, real: string, platform: NodeJS.Platform): string {
  const api = apiFor(platform);
  return api.relative(base, real).split(api.sep).join('/');
}

function apiFor(platform: NodeJS.Platform): typeof path.posix {
  return platform === 'win32' ? path.win32 : path.posix;
}
