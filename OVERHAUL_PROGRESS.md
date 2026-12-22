# NoteForge Overhaul — Part 1 Progress

## Architectural Decisions (Part 1)
- **Zero Demo Content:** Runtime `./workspace_data/` is untracked in `.gitignore`; first-run initialization (both Local Disk and Browser IndexedDB) creates a single clean `Untitled` page (`icon: ""`, `cover: none`).
- **Restrained Notion Token System:** Three themes (`dark` [#191919], `light` [#FFFFFF], `oled` [#000000]) applied via `data-theme` on `<html>` (keeping `.dark` synced for dark/oled utility compatibility) alongside pre-defined CSS variables for Notion's 10-color text/highlight/block palette.
- **Dual-Mode `StorageAdapter`:** Auto-probes local Express `/api/health` with a short timeout on localhost; uses `LocalDiskAdapter` when reachable and seamlessly falls back to `IndexedDbAdapter` (via `idb` object stores for `meta`, `tree`, `pages`, and binary `Blob` `assets`) on static hosts like GitHub Pages.
- **Real Tab & History Architecture:** Each open tab maintains its own navigation stack (`history`, `historyIndex`) and scroll offset (`scrollTop`), persisted in workspace metadata across reloads.
- **Strict Scope Boundary:** Existing TipTap v2 block extensions remain intact inside the new Notion shell; only visual cleanup (seamless MathBlock surface, Notion 16px checkboxes, dynamic `Lock page` `setEditable` sync, and `StorageAdapter` asset wiring) is touched in the editor layer.

## Milestones
- [x] **Milestone 1 — Purge Hardcoded Demo Notes & AI-Slop Visuals** — Removed `seedWorkspace.ts` & tracked `workspace_data/`, initialized blank `Untitled` workspace, replaced checkboxes & MathBlock borders, purged SaaS/neon UI badges across `Sidebar.tsx`, `TopBar.tsx`, `CommandSearchModal.tsx`, `App.tsx`.
- [x] **Milestone 2 — Notion Design System & Theme Engine** — Added 3-theme CSS variables (`dark` `#191919`, `light` `#FFFFFF`, `oled` `#000000`), Notion 10-color text/highlight/block palette tokens, `720px`/full-width/small-text typography helpers, and matte cover presets in `src/index.css`, `tailwind.config.js`, `shared/types.ts`, and `src/theme/themeEngine.ts`.
- [x] **Milestone 3 — Dual-Mode `StorageAdapter` (Local Disk + IndexedDB)** — Built `src/storage/` (`types.ts`, `localDiskAdapter.ts`, `indexedDbAdapter.ts`, `index.ts`) with automatic localhost health probe + IndexedDB `idb` Blob fallback, workspace JSON export/import/reset, upgraded `server/storage.ts` & `server/routes/api.ts`, and removed legacy `src/api/`.
- [x] **Milestone 4 — Real Window-Style Tab Bar & History Navigation** — Built `TabBar.tsx` and `NewTabPicker.tsx`, added drag-to-reorder tabs, middle-click & `Ctrl/Cmd+Click` open-in-new-tab, `Ctrl+T`/`Ctrl+Shift+T`/`Ctrl+W`/`Ctrl+1..9` shortcuts, per-tab Back/Forward history (`Alt+Left/Right`, `Ctrl+[/]`), scroll position restoration, and tab session persistence.
- [x] **Milestone 5 — Collapsible Sidebar, Quick Find (`Ctrl+P`/`Ctrl+K`), Settings & Trash** — Built Notion-style `Sidebar.tsx` (editable workspace header, Search, Home, Favorites, Private `+`, `•••` menu, drag-and-drop), `HomeView.tsx`, `QuickFindModal.tsx`, 2-column `SettingsModal.tsx` (Appearance, Storage, Shortcuts), `MoveToModal.tsx`, and `TrashModal.tsx`.
- [x] **Milestone 6 — Slim Page Top Bar & Clean Page Header** — Built single-row `TopBar.tsx` (`←`/`→` history, breadcrumbs, transient `Saving...`, quiet `Export`, `★` Favorite, `•••` `PageSettingsMenu.tsx` with Sans/Serif/Mono, Small text, Full width, Lock page, Mark as verified, Duplicate, Move to, Delete) and hover-ghost `PageHeader.tsx` + `IconPickerPopover.tsx` (`Remove` icon).
- [x] **Milestone 7 — Build, Verify & GitHub Pages Check** — Zero banned strings; tsc + npm run build clean; Playwright E2E verified Local Disk mode (tabs, favorites, page settings/lock/verified, 3 themes, storage status) and `/NoteForge/` static subpath with IndexedDB fallback (persists across reload, 0 asset 404s, no localStorage). Fixes: serialized IDB writes, atomic server read-modify-write in updatePage, BubbleMenu always mounted (fixes crash on Lock page), preloaded new page to avoid refetch race.

---

# NoteForge Overhaul — Part 2 Progress (TipTap v2 Block Editor Parity)

## Milestones (Part 2)
- [x] **Milestone 1 — Fix Part 1 Editor Quirks & Theme Alignment** — Anchored InlineMath portal popover & FloatingToolbar BubbleMenu to editor container, replaced hard-coded text/highlight/callout colors with Notion 10-color CSS variable tokens (`InlineMath.tsx`, `FloatingToolbar.tsx`, `CalloutBlock.tsx`, `NoteEditor.tsx`), and updated `ARCHITECTURE.md`.
- [x] **Milestone 2 — Block Controls, Drag Handles & Selection Toolbar** — Added `BlockColor.ts` global Notion 10-color block attributes, `blockTransforms.ts` shared Turn-into engine, portal-rendered `⋮⋮` menu in `BlockHandle.tsx` (Delete, Duplicate, Turn into, Text/Background Color), and Turn-into dropdown in `FloatingToolbar.tsx`.
- [x] **Milestone 3 — Complete Slash (`/`) Menu & Core Notion Blocks** — Upgraded `SlashMenu.tsx` (portal, grouped sections, Toggle H1–H3, `/2col`–`/4col`, `/tabs`, `/toc`, `/sync`), added `ColumnsBlock.tsx` (resizable dividers + drag-to-column drop zone in `BlockHandle.tsx`), `TabsBlock.tsx` (add/rename/reorder/delete tabs), `TableOfContentsBlock.tsx`, `SyncedBlock.tsx` (live mirroring), and column/tab CSS in `src/index.css`.
- [x] **Milestone 4 — Code Blocks, KaTeX Math, Tables & Media** — Added HTML/CSS/YAML highlighting & wrap toggle in `CodeBlock.tsx`, borderless display math with anchored portal popover in `MathBlock.tsx`, resizable table columns & Header Col toggle in `TableAndRules.ts`/`TableControls.tsx`/`src/index.css`, right-alignment in `ImageBlock.tsx`, and `/embed` (YouTube + inline PDF preview) in `EmbedBlock.tsx`/`SlashMenu.tsx`.
- [x] **Verification — Typecheck, Production Build & Clean Commit** — `npx tsc --noEmit` and `npm run build` (`vite build` + `tsc -p tsconfig.server.json`) passed with zero errors; Part 1 Notion shell untouched (`StorageAdapter`, `TabBar`, `Sidebar`, `TopBar`, `PageHeader`, `SettingsModal`, `TrashModal`, `MoveToModal`).
- [x] **Part 2 UX Fixes** — Synced `+`/`⋮⋮` handle to keyboard cursor (left-gutter hover only) in `BlockHandle.tsx`; replaced top table toolbar with Notion-style inline `+` row/col bars, row/col hover handles + portal menus, and top-right `•••` menu in `TableControls.tsx`/`TableAndRules.ts`/`index.css`; disabled spellcheck, expanded `lowlight` to 28 languages, added VS Code Dark+ palette, auto-indent on `Enter`, auto-dedent on `}`, and smart scoped `Ctrl+A` in `CodeBlock.tsx`/`index.css`.

---

# NoteForge Overhaul — Part 3 Progress (Importer, Exporter & Automated Verify Suite)

## Milestones (Part 3)
- [x] **Milestone 1 — Native Notion `.zip`, `.md`, & `.csv` Importer (`src/importers/`)** — Installed `jszip`, built `markdownToProseMirror.ts` (YAML frontmatter, UUID stripping, `<details>` toggles, task/nested lists, tables, callouts, math, code blocks, CSV->table), `notionZipImporter.ts` (nested zip unwrap, asset upload via `StorageAdapter`, hierarchy tree, cross-link rewriting), `ImportModal.tsx`, and wired Import into `Sidebar.tsx`, `SettingsModal.tsx`, and `App.tsx`.
- [x] **Milestone 2 — NotebookLM-Optimized PDF & Markdown Exporter (`src/exporters/`)** — Upgraded `shared/markdownSerializer.ts` (YAML frontmatter, `<details>` toggles, Part 2 layout blocks), added `src/exporters/exportService.ts` (clean `.md` + recursive `.zip` bundle with assets from both Local Disk & IndexedDB), upgraded `TopBar.tsx` Export menu to portal dropdown, forced `data-theme="light"` in `PrintPageView.tsx`, and hardened `@media print` CSS in `src/index.css`.
- [x] **Milestone 3 — Automated Verification Suite (`npm run verify`)** — Created `scripts/verify.ts` and wired `"verify": "tsx scripts/verify.ts"` in `package.json`; fixed 2 real bugs caught by E2E (`ImportModal.tsx` effect resetting summary on `busy` toggle, `ImageBlock.tsx` emitting raw `idb://` before Blob resolution).
- [x] **Verification — Typecheck, Build, Verify Suite & Clean Commit** — `npx tsc --noEmit`, `npm run build`, and `npm run verify` (13/13 passed, 0 failed, 0 console/page errors) all clean.

---

# NoteForge Overhaul — Part 4 Progress (Templates, Backlinks, Comments & Version History)

## Milestones (Part 4)
- [x] **Milestone 1 — Page Templates Gallery (`src/components/Modals/TemplatesModal.tsx`)** — Added 4 built-in templates (`builtInTemplates.ts`: Lecture Notes, Bug/Project Log, Meeting Notes, Blank Study Guide), custom user templates persisted via `WorkspaceMeta.templates`, Sidebar `Templates` button, `NewTabPicker` shortcut, and `Save as template` in `PageSettingsMenu.tsx`.
- [x] **Milestone 2 — Backlinks Panel** — Built `src/components/Page/BacklinksPanel.tsx` computing live incoming `pageLink` references across non-trashed pages with collapsible list and 1-click navigation.
- [x] **Milestone 3 — Page Comments Drawer (`src/components/Drawers/CommentsDrawer.tsx`)** — Added TopBar `Comments` toggle with open-count badge and right-side drawer supporting add, reply, edit, resolve/reopen, delete, Open/Resolved filter, persisted per page via `PageDocument.comments`.
- [x] **Milestone 4 — Local Version History (`src/components/Drawers/HistoryDrawer.tsx`)** — Added throttled automatic snapshot capture (max 20 per page) in `App.tsx`, `Page history` item in `PageSettingsMenu.tsx`, right-side drawer with timestamps, word delta, preview, and reversible 1-click restore.
- [x] **Verification — Extend `scripts/verify.ts`, Typecheck, Build, Verify & Clean Commit** — Extended `scripts/verify.ts` with Part 4 E2E checks (templates, backlinks, comments, history); `npx tsc --noEmit`, `npm run build`, and `npm run verify` (20/20 passed, 0 failed, 0 console/page errors) all clean.

---

# NoteForge Overhaul — Part 5A Progress (Core Local Databases)

## Milestones (Part 5A)
- [x] **Milestone 1 — Database Schema & Dual-Mode Persistence** — Defined database property/row/view/filter/sort types in `shared/types.ts`, wired `pageType` & `database` persistence in `src/storage/types.ts`, `server/storage.ts`, `src/storage/indexedDbAdapter.ts`, added helpers in `src/database/databaseHelpers.ts`, and enabled creation from `Sidebar.tsx`, `/database` in `SlashMenu.tsx`/`NoteEditor.tsx`, and `App.tsx`.
- [x] **Milestone 2 — Core Views (`Table`, `Board`, `List`, `Gallery`)** — Built `DatabaseWorkspaceView.tsx` (view switcher with `+ Add view`/rename/delete, resizable Table columns & property management, Board Kanban with drag-and-drop between columns, List, Gallery) and `DatabaseCellEditor.tsx` for all 9 core property types.
- [x] **Milestone 3 — Filter, Sort, Group Toolbar & Side Peek Modal** — Built `DatabaseToolbar.tsx` (AND/OR Filter builder, multi-property Sort stack, Group by selector, Properties visibility toggle) and `RowSidePeekDrawer.tsx` (right-side drawer editing all row properties + full TipTap `<NoteEditor>` body + `Open as full page`).
- [x] **Milestone 4 — CSV-to-Database Import** — Added `src/importers/csvToDatabase.ts` (auto-infers `title`, `number`, `checkbox`, `select`, `date`, `url`, `text` columns) and wired CSV import mode selection (`Structured Database` vs `Static Table Page`) in `notionZipImporter.ts` and `ImportModal.tsx`.
- [x] **Verification — Extend `scripts/verify.ts`, Typecheck, Build, Verify & Clean Commit** — Added CSV-to-Database unit test and Part 5A E2E checks (filter, sort, Table/Board/List/Gallery views, Board move, Side Peek) to `scripts/verify.ts`; `npx tsc --noEmit`, `npm run build`, and `npm run verify` (23/23 passed, 0 failed, 0 console/page errors) all clean.

---

# NoteForge Overhaul — Part 5B Progress (Advanced Database Features)

## Milestones (Part 5B)
- [x] **Milestone 1 — Two-Way Relations & Rollups** — Added `relation` & `rollup` schema types in `shared/types.ts`, built reactive `databaseStore.ts` and `relationRollupEngine.ts` (two-way reciprocal column creation/sync + live `count`/`sum`/`avg`/`min`/`max`/`percent_checked`/`unique_values` rollups), and wired UI in `DatabaseCellEditor.tsx`, `DatabaseWorkspaceView.tsx`, `RowSidePeekDrawer.tsx`, `databaseHelpers.ts`, and `App.tsx`.
- [x] **Milestone 2 — Safe Formula Engine (No `eval()`)** — Built safe tokenizer, recursive-descent AST parser, and tree-walking evaluator in `src/database/formulaEngine.ts` (`prop()`, arithmetic, comparisons, logical ops, `if()`, `concat`, `len`, `round`, `floor`, `ceil`, `abs`, `min`, `max`, `now`, `dateBetween`, `empty`, cycle protection, unsafe identifier rejection) and wired inline error badges & expression editor in `shared/types.ts`, `databaseHelpers.ts`, `DatabaseCellEditor.tsx`, and `DatabaseWorkspaceView.tsx`.
- [x] **Milestone 3 — Extra Views (`Calendar`, `Timeline`, `Chart`)** — Extended `DatabaseViewType` & `DatabaseViewConfig` in `shared/types.ts` and built `CalendarView.tsx` (month grid, Side Peek click, `+` row on date), `TimelineView.tsx` (horizontal date-range bars, group lanes, Day/Week/Month zoom toggle), and `ChartView.tsx` (responsive SVG Bar/Line/Pie charts summarizing groupBy by count/sum/avg), wired into `DatabaseWorkspaceView.tsx`.
- [x] **Milestone 4 — Linked Database Views & Form View** — Built `FormView.tsx` (centered entry form with immediate row creation, two-way relation sync, and shareable link copy) and `LinkedDatabaseBlock.tsx` (`/linked-db` TipTap block embedding a live source database with independent local view types, filters, and sorts), wired into `shared/types.ts`, `DatabaseWorkspaceView.tsx`, `editorExtensions.ts`, `SlashMenu.tsx`, and `shared/markdownSerializer.ts`.
- [x] **Verification — Extend `scripts/verify.ts`, Typecheck, Build, Verify & Clean Commit** — Added Part 5B unit tests (safe AST formula engine + unsafe expression rejection, two-way relation sync + rollup + formula-over-rollup) and Playwright E2E checks (Calendar/Timeline/SVG Chart views, Form submission creating a row, `/linked-db` live embedding) in `scripts/verify.ts`; `npx tsc --noEmit`, `npm run build`, and `npm run verify` (28/28 passed, 0 failed, 0 console/page errors) all clean.

---

# NoteForge Overhaul — Part 6 Progress (Power Workflows, PWA & Final Polish)

## Milestones (Part 6)
- [x] **Milestone 1 — Global Full-Text Search & Filters (`QuickFindModal.tsx`)** — Added in-memory `src/search/searchIndex.ts` synced with `StorageAdapter` (titles, headings, body text, code, math, database rows), upgraded `QuickFindModal.tsx` with `Title only` & `In current page` filter chips, `Best`/`Edited`/`Created` sorting, match category badges, and highlighted `<mark>` snippets; wired `treeNodes`/`activePage` in `App.tsx`.
- [x] **Milestone 2 — Inline `@` Mentions (Dates & Pages)** — Added `DateMentionNode.tsx` (live relative chip with popover date picker & reminder highlight), `MentionMenu.tsx` (`@today`, `@tomorrow`, `@yesterday`, natural dates like `@dec 28` / `@in 3 days` / `@next mon`, and `@<page>` linking), and wired into `editorExtensions.ts`, `NoteEditor.tsx`, `shared/markdownSerializer.ts`, and `shared/textExtractor.ts`.
- [x] **Milestone 3 — Arbitrary File Attachments & Inline Previews** — Upgraded `FileChip.tsx` with file-type icons (`.pdf`, `.pptx`, `.zip`, `.mp3`, spreadsheets, code, video), inline `<audio controls>` playback, toggleable inline PDF preview drawer, and added drag-over drop banner in `NoteEditor.tsx`.
- [x] **Milestone 4 — Offline PWA Support** — Added `public/manifest.webmanifest`, `public/icons/icon.svg`, generated `icon-192.png` & `icon-512.png`, created dual-mode-safe `public/sw.js` (precaches shell, cache-first static, network-first navigation, bypasses `/api/` & `/assets/`), updated `index.html`, and registered SW in `src/main.tsx`.
- [x] **Milestone 5 — Power Shortcuts, Spellcheck Toggle, Page Stats & Icon Polish** — Added `PowerShortcuts.ts` (`Ctrl+Shift+0..9` block transforms, `Tab`/`Shift+Tab` toggle nesting, `Ctrl+Alt+T` expand/collapse all toggles), per-page `spellcheck` toggle in `shared/types.ts`/`server/storage.ts`/`indexedDbAdapter.ts`/`NoteEditor.tsx`, Word/Character/Reading-time readout in `PageSettingsMenu.tsx`/`TopBar.tsx`/`App.tsx`, and removed outer card border/ring/background around overlapping cover icon in `PageHeader.tsx`.
- [x] **Verification — Extend `scripts/verify.ts`, Typecheck, Build, Verify & Clean Commit** — Added Part 6 checks (PWA manifest/icons/SW, `@today` date mention chip, `Ctrl+Alt+T` toggle all, PDF file card upload/preview button, full-text body search `<mark>` snippet + `Title only` filter, page stats + spellcheck toggle) to `scripts/verify.ts`; fixed `Ctrl+Alt+T` New Tab conflict in `App.tsx` and global `Escape` handling in `QuickFindModal.tsx`; `npx tsc --noEmit`, `npm run build`, and `npm run verify` (34/34 passed, 0 failed, 0 console/page errors) all clean.

---

# NoteForge Overhaul — Part 7 Progress (Micro-Animations, Weekly Timetable & Power-Ups)

## Milestones (Part 7)
- [x] **Milestone 1 — Signature Micro-Animations (Tactile & OLED-Clean)** — Added GPU-accelerated motion tokens, popover/modal/drawer/island/toggle-unfold/checkbox-pop/strikethrough-sweep/gallery-lift/3D-flashcard styles + `prefers-reduced-motion` guard in `src/index.css`; sliding shared-element active pills in `TabBar.tsx` & `DatabaseWorkspaceView.tsx`; active left rail in `Sidebar.tsx`; Dynamic Island status morph & `1.5px` reading progress bar in `TopBar.tsx`/`App.tsx`; drawer/modal entrance transitions.
- [x] **Milestone 2 — Native Weekly Timetable (`TimetableView.tsx`)** — Added `TimetableDay`/`TimetableSlot`/`SubjectAttendance`/`TimetableData` on `WorkspaceMeta` in `shared/types.ts`, built `TimetableView.tsx` (Mon–Sat grid, add/edit/delete class modal, live current-time hairline, Up Next countdown chip, 1-click Lecture Note creation from template, per-subject attendance tracker `%` badges), added `Timetable` in `Sidebar.tsx`, compact `Today's Classes` widget in `HomeView.tsx`, and wired `'__TIMETABLE__'` tab target in `App.tsx`/`TabBar.tsx`.
- [x] **Milestone 3 — Student & Dev Power-Ups (Focus Timer, Palette Actions, Flashcards)** — Added `FocusTimerPill.tsx` (`25/5`, `50/10`, custom timer in `TopBar.tsx` with soft pause/done pulse), `>` command palette actions in `QuickFindModal.tsx`/`App.tsx` (theme switch, Timetable, focus timer, flashcards, full width, spellcheck, DB, templates), and `FlashcardsModal.tsx` (3D flip-card deck parsed from toggles, `H2` sections, and `Q:`/`A:` pairs, wired into `PageSettingsMenu.tsx` & `App.tsx`).
- [ ] **Verification — Extend `scripts/verify.ts`, Typecheck, Build, Verify & Clean Commit**
