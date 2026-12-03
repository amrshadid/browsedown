/**
 * Several folders in one preview (ADR 0010): the lexical checks. Paths here are
 * `/`-separated and relative to the session's base folder. The disk checks (real
 * paths inside the chosen folders) live in `adapters/folders.ts`.
 */

/** A folder a preview serves: its path relative to the base, and its real path. */
export interface SessionFolder {
  /** `/`-separated, relative to the base, never empty (`docs`, `.notes`). */
  readonly rel: string;
  readonly real: string;
}

/**
 * Whether `relPath` is one of `folders` or below one. Without folders the whole
 * base is in scope. `caseInsensitive` on Windows, where `Docs/a.md` is `docs/a.md`.
 */
export function isInFolders(
  folders: readonly SessionFolder[] | undefined,
  relPath: string,
  caseInsensitive: boolean,
): boolean {
  if (folders === undefined) {
    return true;
  }
  const fold = (value: string): string => (caseInsensitive ? value.toLowerCase() : value);
  const target = fold(relPath);
  return folders.some(({ rel }) => {
    const folder = fold(rel);
    return target === folder || target.startsWith(`${folder}/`);
  });
}

/**
 * Where an old URL may point after the base moved up (ADR 0010 §6): `relPath`
 * under each earlier base, newest first. The caller keeps the first that is in
 * the folders and exists.
 */
export function movedCandidates(
  movedFrom: readonly string[] | undefined,
  relPath: string,
): string[] {
  return (movedFrom ?? []).map((prefix) => `${prefix}/${relPath}`);
}
