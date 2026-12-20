# NoteForge — System Architecture Blueprint

**NoteForge** is a 100% offline, local-first Notion-style workspace and rich-text block editor built for structured notes, STEM/engineering docs, and one-click vector PDF / Markdown export. It operates with zero cloud dependencies, zero external databases, zero telemetry, and zero `localStorage` reliance for user content.

---

## 1. Directory & Module Layout

```text
NoteForge/
├── ARCHITECTURE.md                  # System design, schemas, and pipelines
├── OVERHAUL_PROGRESS.md             # Incremental overhaul milestone tracker
├── package.json                     # Unified scripts (dev, build, start, typecheck)
├── tsconfig.json                    # Strict TypeScript config covering shared, client, server
├── tsconfig.server.json             # Server production compilation target -> dist-server/
├── vite.config.ts                   # Vite bundler + dev API/assets proxy + VITE_BASE support
├── start.bat                        # 1-click Windows offline launcher
├── start.sh                         # 1-click macOS/Linux offline launcher
├── workspace_data/                  # Untracked runtime local filesystem storage (gitignored)
│   ├── meta.json                    # Workspace name, theme, sidebar state, persisted open tabs
│   ├── tree.json                    # Infinitely nested page hierarchy, favorites, & trash state
│   ├── pages/                       # Per-page ProseMirror documents + search indices
│   │   └── <pageId>.json
│   └── assets/                      # Uploaded/pasted images, SVGs, covers, & PDFs
│       └── <timestamp>-<sanitized_name>.<ext>
├── shared/                          # Isomorphic TypeScript schemas & serializers
│   ├── types.ts                     # WorkspaceMeta, OpenTabState, PagePreferences, Tree, PageDocument
│   ├── textExtractor.ts             # ProseMirror JSON -> structured plainTextIndex
│   └── markdownSerializer.ts        # ProseMirror JSON -> clean GFM + LaTeX Markdown
├── server/                          # Local Node.js + Express + TypeScript backend
│   ├── index.ts                     # HTTP server bootstrap, static/SPA serving, port binding
│   ├── atomicFs.ts                  # Per-path write queue + tmp -> fsync -> atomic rename
│   ├── storage.ts                   # Clean zero-demo workspace init & CRUD over workspace_data/
│   ├── pdfExporter.ts               # Playwright-core system Chrome/Edge vector PDF pipeline
│   └── routes/
│       └── api.ts                   # REST endpoints (/api/health, /meta, /tree, /pages, /assets, /export, /backup)
└── src/                             # React 18 + TypeScript + Tailwind CSS + TipTap v2 client
    ├── main.tsx                     # Router bootstrap (/ for workspace, /print/:pageId for PDF)
    ├── App.tsx                      # Tab/history orchestration, 350ms debounced autosave, shortcuts
    ├── index.css                    # 3 Themes (Dark/Light/OLED) + Notion 10-color tokens + print CSS
    ├── theme/
    │   └── themeEngine.ts           # Theme switcher, page font helpers, NOTION_COLOR_TOKENS
    ├── storage/                     # Dual-mode StorageAdapter layer
    │   ├── types.ts                 # StorageAdapter interface & WorkspaceBackupPayload
    │   ├── localDiskAdapter.ts      # Express REST client for ./workspace_data/
    │   ├── indexedDbAdapter.ts      # Browser IndexedDB (idb) fallback with Blob asset store
    │   └── index.ts                 # Auto-probe /api/health -> LocalDiskAdapter or IndexedDbAdapter
    ├── context/
    │   └── WorkspaceContext.tsx     # Exposes treeNodes, activePageId, isPrintMode, lightbox, navigation
    └── components/
        ├── TabBar/                  # Window-style browser tab bar (drag reorder, middle-click, Ctrl+T/W/1-9)
        ├── Sidebar/                 # Collapsible Notion sidebar (Workspace, Search, Home, Favorites, Private tree)
        ├── TopBar/                  # Single-row bar (←/→ history, breadcrumbs, Export, Favorite, PageSettingsMenu)
        ├── PageHeader/              # Hover-ghost Add icon/cover, cover focalY, IconPickerPopover, H1 title
        ├── Views/                   # HomeView (recent/favorites) & NewTabPicker
        ├── Common/                  # PageIconView & IconPickerPopover
        ├── Modals/                  # QuickFindModal (Ctrl+K/P), SettingsModal, TrashModal, MoveToModal, Lightbox
        ├── Print/                   # Dedicated /print/:pageId vector print renderer
        └── Editor/
            ├── NoteEditor.tsx       # TipTap v2 editor host, paste/drop asset handlers, slash & [[ triggers
            ├── BlockHandle.tsx      # Left-gutter '+' & '⋮⋮' drag-and-drop block controller & portal menu
            ├── FloatingToolbar.tsx  # Anchored selection BubbleMenu (Turn into, marks, Notion colors, link, $x$)
            ├── SlashMenu.tsx        # Fuzzy '/' command palette with grouped sections & keyboard nav
            ├── PageLinkMenu.tsx     # '[[' internal page link suggestion popover
            ├── TableControls.tsx    # Contextual table row/col/header/alignment toolbar
            └── extensions/          # TipTap v2 custom nodes & ReactNodeViewRenderers
                ├── ToggleBlock.tsx  # Collapsible toggle list & toggle headings (H1-H3)
                ├── CodeBlock.tsx    # Lowlight syntax highlighting, line numbers, wrap, copy, Tab indent
                ├── InlineMath.tsx   # '$...$' live KaTeX inline node + anchored portal popover editor
                ├── MathBlock.tsx    # '$$' borderless display KaTeX node + anchored editor popover
                ├── ImageBlock.tsx   # Resizable (25%-100%) image/SVG + alignment + caption + lightbox
                ├── FileChip.tsx     # Notion-style local PDF/reference attachment card
                ├── CalloutBlock.tsx # Callout box with hideable icon & Notion 10-color token tints
                ├── PageLinkNode.tsx # Inline '[[' internal page mention chip
                └── TableAndRules.ts # Resizable table cells + typography input rules ('->' -> '→', etc.)
```

---

## 2. Clean Zero-Demo Workspace & Dual-Mode `StorageAdapter`

### 2.1 Zero-Demo Initialization
- Runtime `./workspace_data/` is gitignored and never ships with hardcoded demo notes.
- First-run initialization (in both `LocalDiskAdapter` and `IndexedDbAdapter`) creates a single blank `Untitled` page (`icon: ""`, `cover: { type: "none", value: "", focalY: 50 }`).

### 2.2 Dual-Mode `StorageAdapter` (`src/storage/`)
- On startup, `src/storage/index.ts` probes `GET /api/health` with a short timeout when running on `localhost` / `127.0.0.1`.
- **Local Disk Mode (`LocalDiskAdapter`)**: Used whenever the local Express server is reachable. Persists `meta.json`, `tree.json`, `pages/<id>.json`, and binary `assets/` atomically on disk via `server/atomicFs.ts`.
- **Browser IndexedDB Mode (`IndexedDbAdapter`)**: Automatically activated on static hosts (e.g. GitHub Pages) or when the local server is offline. Stores `meta`, `tree`, `pages`, and binary `Blob` `assets` in IndexedDB via `idb` with serialized write queues and `URL.createObjectURL()` resolution.

---

## 3. Notion Shell & Theme Token System

### 3.1 Three Themes & 10-Color Palette (`src/index.css`, `src/theme/themeEngine.ts`)
- Themes: **Notion Dark** (`#191919`, default), **Notion Light** (`#FFFFFF`), and **OLED Black** (`#000000`) controlled via `data-theme` on `<html>` (with `.dark` kept in sync for dark/oled utility styles).
- Notion 10-color palette (`Default, Gray, Brown, Orange, Yellow, Green, Blue, Purple, Pink, Red`) exposed via CSS custom properties (`--notion-text-*`, `--notion-highlight-*`, `--notion-block-bg-*`) and shared across the selection toolbar, block color menu, and callout blocks.

### 3.2 Real Tabs, History & Notion Chrome
- **Tab Bar (`TabBar.tsx`)**: Multi-tab sessions with drag-to-reorder, middle-click / `Ctrl+Click` open-in-new-tab, `Ctrl+T` / `Ctrl+Shift+T` / `Ctrl+W` / `Ctrl+1..9`, per-tab Back/Forward history (`Alt+Left/Right`, `Ctrl+[/]`), and per-tab scroll restoration persisted in `meta.json`.
- **Collapsible Sidebar (`Sidebar.tsx`)**: Editable workspace title, Search (`Ctrl+K`), Home, Favorites, Private tree with `+`, `•••` portal context menu, and drag-and-drop nesting/reordering.
- **Slim Top Bar (`TopBar.tsx`) & Page Settings (`PageSettingsMenu.tsx`)**: Single-row bar with Back/Forward, breadcrumbs, transient save status, Export, Favorite toggle, and `•••` menu (Sans/Serif/Mono font, Small text, Full width, Lock page, Mark as verified, Duplicate, Move to, Delete).

---

## 4. Atomic Disk-Write Strategy (`server/atomicFs.ts`)

Because the editor triggers debounced auto-saves every **350ms** on typing, structural mutations, and metadata changes:
1. **Per-File Serialization Queue**: An in-memory `Map<string, Promise<unknown>>` chains writes targeting the same normalized path so concurrent HTTP requests execute strictly sequentially without lost updates or temp-file collisions.
2. **Write-Flush-Rename Transaction**:
   - Write full payload to `<targetPath>.<pid>.<nonce>.tmp` in the same directory.
   - Flush buffers to disk via `FileHandle.sync()` before closing.
   - Atomically swap into place via `fs.rename(tmpPath, targetPath)` with bounded Windows NTFS EPERM/EBUSY retry backoff and guaranteed `.tmp` cleanup on error.

---

## 5. Headless Vector PDF & Clean Markdown Export Pipeline

- **Vector PDF (`POST /api/export/pdf/:pageId`)**: Renders `/print/:pageId` in headless Chromium (`playwright-core`) with forced Light/Print CSS tokens and `forceExpandAll: true` for toggles; falls back gracefully to browser print when Chromium is unavailable.
- **Markdown Serializer (`shared/markdownSerializer.ts`)**: Walks the ProseMirror JSON AST and emits clean GFM + LaTeX Markdown (`$...$`, `$$...$$`, fenced code blocks, task lists, tables, callouts, and relative `./assets/` links).
