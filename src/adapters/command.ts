/**
 * Turns a right-clicked folder or file into a preview session and returns its
 * URL. Opening the browser is the caller's job, so tests can create previews
 * without launching one.
 *
 * What a preview may serve:
 * - A folder: that folder.
 * - A Markdown or YAML file: its workspace folder, or its parent folder outside a
 *   workspace, so links to nearby files work. A symlinked file is scoped to the
 *   folder it really lives in.
 * - Several folders (ADR 0010): those folders only, under their common base.
 *   Folders can also be added to an open folder preview.
 */
import { realpath, stat } from 'node:fs/promises';
import * as path from 'node:path';

import * as vscode from 'vscode';

import {
  applyDiscovery,
  entryUrl,
  isSupportedEnvironment,
  UNSUPPORTED_ENVIRONMENT_MESSAGE,
  type Session,
  type SessionStore,
} from '../core';
import { discoverSession } from './discovery';
import { addFolder, layoutFolders, type AddResult } from './folders';
import { canonicalPath } from './gitIgnore';
import { isStrictlyInside } from './scopedFile';
import { newToken, type PreviewServer } from './server';

const PREVIEWABLE = /\.(md|markdown|ya?ml)$/i;

/** A message meant for the reader, shown as is. */
export class PreviewError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PreviewError';
  }
}

export interface PreviewDeps {
  readonly sessions: SessionStore;
  readonly server: PreviewServer;
  readonly log: (message: string) => void;
  /** Real paths the reader hid in Browsedown: left out of the tree. */
  readonly isHidden?: (real: string) => boolean;
}

/** Creates a preview session for `target` and returns its absolute URL. */
export async function createPreview(deps: PreviewDeps, target: vscode.Uri): Promise<string> {
  checkEnvironment();
  const info = await statTarget(target);
  const session = info.isDirectory()
    ? await folderSession(target.fsPath)
    : await fileSession(target);
  if (session.mode === 'folder') {
    await discover(deps, session);
    deps.log(
      `Opened a folder preview (${String(session.files?.length ?? 0)} Markdown files, ${session.discovery ?? 'walk'}).`,
    );
  } else {
    deps.log('Opened a file preview.');
  }
  return serve(deps, session);
}

/**
 * One preview of several folders (ADR 0010), from an Explorer multi-select.
 * Files in the selection are left out; one folder is a classic folder preview.
 */
export async function createFoldersPreview(
  deps: PreviewDeps,
  targets: readonly vscode.Uri[],
): Promise<string> {
  checkEnvironment();
  const reals = await Promise.all(targets.map((target) => realFolder(target)));
  const layout = layoutFolders(reals);
  if (layout === undefined) {
    throw new PreviewError(
      "These folders are on different drives, so they can't share one preview. Open them one at a time.",
    );
  }
  const session = await folderSession(layout.base);
  if (layout.folders !== undefined) {
    session.folders = layout.folders;
  }
  await discover(deps, session);
  deps.log(
    `Opened a preview of ${String(layout.folders?.length ?? 1)} folders (${String(session.files?.length ?? 0)} Markdown files).`,
  );
  return serve(deps, session);
}

/**
 * Adds `folder` to an open folder preview (ADR 0010) and rediscovers its files.
 * The browser tab shows it after a reload; old URLs keep working.
 */
export async function addToPreview(
  deps: PreviewDeps,
  session: Session,
  folder: vscode.Uri,
): Promise<AddResult> {
  checkEnvironment();
  const result = addFolder(session, await realFolder(folder));
  if (result === 'added') {
    await discover(deps, session);
    deps.log(
      `Added a folder to a preview (${String(session.folders?.length ?? 1)} folders, ${String(session.files?.length ?? 0)} Markdown files).`,
    );
  }
  return result;
}

function checkEnvironment(): void {
  const env = { remoteName: vscode.env.remoteName, isWeb: vscode.env.uiKind === vscode.UIKind.Web };
  if (!isSupportedEnvironment(env)) {
    throw new PreviewError(UNSUPPORTED_ENVIRONMENT_MESSAGE);
  }
}

async function statTarget(target: vscode.Uri): Promise<Awaited<ReturnType<typeof stat>>> {
  if (target.scheme !== 'file') {
    throw new PreviewError('Browsedown can only open files on this computer.');
  }
  const info = await stat(target.fsPath).catch(() => undefined);
  if (info === undefined) {
    throw new PreviewError('That folder or file no longer exists.');
  }
  return info;
}

/** The real path of a folder target; a file is refused with a message. */
async function realFolder(target: vscode.Uri): Promise<string> {
  if (!(await statTarget(target)).isDirectory()) {
    throw new PreviewError('Only folders can be added to a preview.');
  }
  return realpath(target.fsPath);
}

async function discover(deps: PreviewDeps, session: Session): Promise<void> {
  applyDiscovery(
    session,
    await discoverSession(session, {
      trusted: vscode.workspace.isTrusted,
      includeIgnored: session.includeIgnored === true,
      ...(deps.isHidden === undefined ? {} : { isHidden: deps.isHidden }),
    }),
  );
}

async function serve(deps: PreviewDeps, session: Session): Promise<string> {
  deps.sessions.add(session);
  await deps.server.start();
  return deps.server.url(entryUrl(session.token));
}

/** A new folder session for `folder` (resolved to its real path), before discovery. */
export async function folderSession(folder: string): Promise<Session> {
  const root = await realpath(folder);
  return {
    token: newToken(),
    mode: 'folder',
    scopeRoot: root,
    scopeName: path.basename(root),
    entry: undefined,
    files: [],
    tree: [],
    treeHtml: undefined,
    discovery: undefined,
    truncated: false,
    fresh: false,
  };
}

async function fileSession(target: vscode.Uri): Promise<Session> {
  if (!PREVIEWABLE.test(target.fsPath)) {
    throw new PreviewError('Browsedown opens folders, Markdown files and YAML files.');
  }
  const file = await realpath(target.fsPath);
  const workspace = vscode.workspace.getWorkspaceFolder(target);
  let root = await realpath(workspace?.uri.fsPath ?? path.dirname(target.fsPath));
  if (!isStrictlyInside(root, file, process.platform)) {
    root = path.dirname(file); // A symlink out of the workspace: scope to the real file's folder.
  }
  const entry = canonicalPath(path.relative(root, file).split(path.sep).join('/'));
  return {
    token: newToken(),
    mode: 'file',
    scopeRoot: root,
    scopeName: path.basename(root),
    entry,
    files: undefined,
    tree: undefined,
    treeHtml: undefined,
    discovery: undefined,
    truncated: false,
    fresh: false,
  };
}
