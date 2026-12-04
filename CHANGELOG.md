# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.1.1] - 2026-12-04

### Fixed

- **Add to Browsedown Preview works with every folder preview.** A preview opened from the
  Browsedown view or the editor's Open in Browser button can now take a folder too; before,
  the folder went to another preview or a new tab.
- **An ignored folder inside the preview is listed when you add it.** Adding an agent's
  notes folder to a preview of the whole repository now shows its Markdown instead of saying
  it is already there, whether git ignores it through `.gitignore`, the repository's
  `.git/info/exclude`, or your global excludes file. The `.gitignore` files inside it still
  apply.
- The Browsedown view keeps the folders you added when its list refreshes.

## [1.1.0] - 2026-12-04

### Added

- **Several folders in one view.** Select two or more folders in the Explorer and choose
  **Open in Browser**, or right-click a folder and choose **Add to Browsedown Preview** to add
  it to the preview you're reading, then reload. Read `docs/` next to an agent's ignored
  notes folder in one tree, with links between them working. Each folder is listed as if you
  opened it on its own, so an ignored folder shows its Markdown, and only the folders you
  picked are served, not the rest of the repository. Pages you had open keep working after a
  folder is added.
- A short demo at the top of the README.

### Changed

- A link that points outside a folder preview now says how to add its folder.

## [1.0.0] - 2026-11-18

First stable release, on the Visual Studio Marketplace and Open VSX. It has everything from
the pilot pre-releases: Markdown and YAML in the browser with a scoped tree, Mermaid
diagrams, the Browsedown sidebar, dependency folders skipped in every stack, and Hide in
Browsedown.

### Changed

- **Install from the Marketplace or Open VSX.** Search for Browsedown in the Extensions view.
  The `.vsix` file is still attached to each GitHub release.
- No longer marked as a preview.

## [0.4.0] - 2026-11-17

Fourth pilot pre-release.

### Added

- **Hide in Browsedown.** Right-click a folder or file in the Explorer or the Browsedown view
  to hide it: it leaves every tree and list and is never served, judged on its real path, so
  a symlink into it is refused too. It works for tracked files, and Show Ignored Folders
  doesn't bring it back. Saved per workspace in VS Code; nothing is written to the
  repository. Unhide from the Hidden section of the Browsedown view or the Command Palette.

## [0.3.0] - 2026-11-17

Third pilot pre-release.

### Added

- **The Browsedown sidebar.** A view in the Activity Bar lists every Markdown file in the
  workspace, the way git sees them. **Open All in Browser** opens the whole list with its
  tree; clicking a doc opens it in that same view. **Show Ignored Folders** adds the docs in
  folders `.gitignore` hides, each read as if you had opened it. The list is gathered only
  while the view is open, and updates when files change in VS Code.
- **Packages, environments and build output are skipped in every stack**: `node_modules`,
  Python virtual environments whatever they're called, Rust and Maven `target/`, Go, PHP and
  Ruby `vendor/`, .NET `bin/` and `obj/`, CocoaPods, Gradle, Dart, Haskell, Elixir,
  Terraform and more, even when a repository commits them. Opening one yourself shows it.
- **Open in Browser from the editor.** A button in the title bar of an open Markdown file
  opens it in the same view, with the tree.

## [0.2.0] - 2026-11-16

Second pilot pre-release.

### Added

- **Mermaid diagrams.** A ` ```mermaid ` block is drawn as a diagram, in the page's light or
  dark theme. **Preview** and **Code** switch between the diagram and its source; the code
  shows while the diagram is drawn, and with a short reason if it can't be. Alt text comes
  from the diagram's `accTitle` and `accDescr`.

### Security

- Diagrams are drawn in a sandboxed frame with its own Content Security Policy: no network,
  no access to the page or the session token. The page shows its output only as images, and
  only pages with a diagram may frame it. Every other page keeps the same policy as before.

## [0.1.0] - 2026-11-15

First pilot pre-release.

### Added

- **Open in Browser** on a folder, Markdown or YAML file in the Explorer: a private local
  page in your default browser. **Stop All Previews** closes the server.
- GitHub Flavored Markdown with GitHub's styles, alerts, footnotes, task lists, syntax
  highlighting and GitHub-style heading ids.
- A file tree scoped to the folder you opened, with folders that open and close; an outline
  of the page's headings that follows the section you're reading; both panels close and
  remember their state.
- Light and dark themes (GitHub's own), following the system or chosen with a button.
- Discovery that follows git (tracked plus untracked files that aren't ignored). An ignored
  folder you open explicitly is listed with only its own `.gitignore` rules, and
  force-added files stay visible.
- Relative links, anchors and images that resolve like on GitHub, with ordinary browser
  history. A dead link leads to a page that says whether the file is missing or outside
  the folder.
- YAML files shown as highlighted source.

### Security

- The server listens on 127.0.0.1 only, behind a random 256-bit session token, with a Host
  allowlist (against DNS rebinding), GET/HEAD only, an Origin check and no CORS.
- Two-part path guard: the spelling (encoded traversal, Windows path quirks) and the disk
  (symlinks out of the folder), on every request and every link.
- Sanitized documents, a strict Content Security Policy with a per-response nonce, and
  sandboxed raw images. The page script can't be broken by a document (DOM clobbering).
  No remote images, no network calls, no telemetry. Read-only.
- Logs hold lifecycle events and error codes only: no paths, tokens or file contents.

[Unreleased]: https://github.com/amrshadid/browsedown/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/amrshadid/browsedown/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/amrshadid/browsedown/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/amrshadid/browsedown/compare/v0.4.0...v1.0.0
[0.4.0]: https://github.com/amrshadid/browsedown/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/amrshadid/browsedown/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/amrshadid/browsedown/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/amrshadid/browsedown/releases/tag/v0.1.0
