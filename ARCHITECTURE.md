# NoteForge Local — System Architecture Blueprint

**NoteForge Local** is a 100% offline, local-first academic workspace and rich-text block editor built for university engineering lecture notes and one-click vector PDF / Markdown export for Google NotebookLM. It operates with zero cloud dependencies, zero external databases, zero telemetry, and zero `localStorage` reliance for user content.

---

## 1. Directory & Module Layout

```text
noteforge-local/
├── ARCHITECTURE.md                  # System design, schemas, and pipelines
├── package.json                     # Unified scripts (dev, build, start, typecheck)
├── tsconfig.json                    # Strict TypeScript config covering shared, client, server
├── tsconfig.server.json             # Server production compilation target -> dist-server/
├── vite.config.ts                   # Vite bundler + dev API/assets proxy
├── start.bat                        # 1-click Windows offline launcher
├── start.sh                         # 1-click macOS/Linux offline launcher
├── workspace_data/                  # Runtime local filesystem storage engine
│   ├── tree.json                    # Infinitely nested page hierarchy & trash state
│   ├── pages/                       # Per-page ProseMirror documents + search indices
│   │   └── <pageId>.json
│   └── assets/                      # Uploaded/pasted images, SVGs, covers, & PDFs
│       └── <timestamp>-<sanitized_name>.<ext>
├── shared/                          # Isomorphic TypeScript schemas & serializers
│   ├── types.ts                     # Tree, PageDocument, Asset, & Search types
│   ├── textExtractor.ts             # ProseMirror JSON -> structured plainTextIndex
│   └── markdownSerializer.ts        # ProseMirror JSON -> clean GFM + LaTeX Markdown
├── server/                          # Local Node.js + Express + TypeScript backend
│   ├── index.ts                     # HTTP server bootstrap, static/SPA serving, port binding
│   ├── atomicFs.ts                  # Per-path write queue + tmp -> fsync -> atomic rename
│   ├── storage.ts                   # CRUD operations over workspace_data/ + search engine
│   ├── pdfExporter.ts               # Playwright-core system Chrome/Edge vector PDF pipeline
│   ├── seedWorkspace.ts             # First-run engineering notebooks + SVG/PDF assets seeder
│   └── routes/
│       └── api.ts                   # REST endpoints (/api/tree, /pages, /assets, /export, /backup)
└── src/                             # React 18 + TypeScript + Tailwind CSS + TipTap v2 client
    ├── main.tsx                     # Router bootstrap (/ for workspace, /print/:pageId for PDF)
    ├── App.tsx                      # State orchestration, 350ms debounced autosave, shortcuts
    ├── index.css                    # OLED Dark / Academic Light tokens + @media print rules
    ├── api/
    │   └── client.ts                # Typed local REST API client
    ├── context/
    │   └── PrintModeContext.tsx     # Exposes isPrintMode & forceExpandAll to all NodeViews
    ├── components/
    │   ├── Sidebar/                 # Recursive nested tree, DnD reorder/reparent, Trash drawer
    │   ├── TopBar/                  # Breadcrumbs, save badge, Focus Mode, theme, Export menu
    │   ├── PageHeader/              # Cover presets/upload/focalY slider, Icon picker, live H1
    │   ├── Modals/                  # Ctrl+K full-text search & command palette, Image lightbox
    │   ├── Print/                   # Dedicated /print/:pageId NotebookLM vector print renderer
    │   └── Editor/
    │       ├── NoteEditor.tsx       # TipTap v2 editor host, paste/drop asset handlers
    │       ├── BlockHandle.tsx      # Left-gutter '+' & '⋮⋮' drag-and-drop block controller
    │       ├── FloatingToolbar.tsx  # Selection BubbleMenu (marks, color, highlight, link, $x$)
    │       ├── SlashMenu.tsx        # Fuzzy '/' command palette with keyboard navigation
    │       ├── PageLinkMenu.tsx     # '[[' internal page link suggestion popover
    │       ├── TableControls.tsx    # Contextual row/col/header/alignment toolbar
    │       └── extensions/          # TipTap v2 custom nodes & ReactNodeViewRenderers
    │           ├── ToggleBlock.tsx  # Collapsible toggle list & toggle headings (H1-H3)
    │           ├── CodeBlock.tsx    # Lowlight syntax highlighting (C/C++/MATLAB/Python/...)
    │           ├── InlineMath.tsx   # '$...$' live KaTeX inline node + click popover editor
    │           ├── MathBlock.tsx    # '$$' centered display KaTeX node + click-to-edit drawer
    │           ├── ImageBlock.tsx   # Resizable (25%-100%) image/SVG + caption + lightbox
    │           ├── FileChip.tsx     # Notion-style local PDF/reference attachment card
    │           ├── CalloutBlock.tsx # Styled callout box with editable icon & color variant
    │           ├── PageLinkNode.tsx # Inline '[[' internal page mention chip
    │           └── ArrowRules.ts    # Typography input rules ('->' -> '→', etc.)
```

---

## 2. Filesystem JSON Schemas (`./workspace_data/`)

### 2.1 Hierarchy Tree (`./workspace_data/tree.json`)
```json
{
  "version": 1,
  "updatedAt": "2026-12-10T10:30:00.000Z",
  "nodes": [
    {
      "id": "page_ds_c_01",
      "parentId": null,
      "title": "Data Structures in C",
      "icon": "eng:binary",
      "cover": {
        "type": "gradient",
        "value": "cyber-blueprint",
        "focalY": 50
      },
      "order": 0,
      "createdAt": "2026-12-10T10:00:00.000Z",
      "updatedAt": "2026-12-10T10:30:00.000Z",
      "isTrashed": false,
      "trashedAt": null
    }
  ]
}
```

### 2.2 Page Document & Search Index (`./workspace_data/pages/<pageId>.json`)
```json
{
  "id": "page_ds_c_01",
  "title": "Data Structures in C",
  "icon": "eng:binary",
  "cover": {
    "type": "gradient",
    "value": "cyber-blueprint",
    "focalY": 50
  },
  "content": {
    "type": "doc",
    "content": []
  },
  "plainTextIndex": {
    "title": "Data Structures in C",
    "headings": ["Arrays & Memory Layout", "Linked Lists"],
    "codeBlocks": ["struct Node { int data; struct Node* next; };"],
    "mathFormulas": ["loc(a[k]) = Base(a) + w(k - lower)", "O(n^2)"],
    "bodyText": "Contiguous memory allocation enables O(1) random access...",
    "fullText": "Data Structures in C Arrays & Memory Layout..."
  },
  "createdAt": "2026-12-10T10:00:00.000Z",
  "updatedAt": "2026-12-10T10:30:00.000Z"
}
```

### 2.3 Binary Assets (`./workspace_data/assets/`)
- Naming convention: `<unix_ms_timestamp>-<sanitized_basename>.<ext>`
- Served directly via `GET /assets/<filename>` with immutable cache headers.
- Uploaded via `POST /api/assets` (`multipart/form-data`), returning:
  ```json
  {
    "filename": "1765363200000-circuit-diagram.png",
    "url": "/assets/1765363200000-circuit-diagram.png",
    "originalName": "circuit-diagram.png",
    "mimeType": "image/png",
    "size": 148290
  }
  ```

---

## 3. Atomic Disk-Write Strategy

Because the editor triggers debounced auto-saves every **350ms** on typing, structural mutations, and metadata changes, naive `fs.writeFile` calls risk truncated or corrupted JSON files during overlapping writes or abrupt process termination.

`server/atomicFs.ts` enforces two invariants:
1. **Per-File Serialization Queue**: An in-memory `Map<string, Promise<unknown>>` chains writes targeting the same normalized path so concurrent HTTP requests execute strictly sequentially without lost updates or temp-file collisions.
2. **Write-Flush-Rename Transaction**:
   - Write full payload to `<targetPath>.<pid>.<nonce>.tmp` in the **same directory** (guaranteeing same filesystem mount/volume).
   - Flush file descriptor buffers to disk via `FileHandle.sync()` before closing.
   - Atomically swap into place via `fs.rename(tmpPath, targetPath)` (with bounded Windows NTFS EPERM/EBUSY retry backoff and guaranteed `.tmp` cleanup on error).

---

## 4. TipTap v2 Custom Node Extensions

| Node Name | Group / Content | Persistence Attributes | Custom `ReactNodeViewRenderer` Capabilities |
| :--- | :--- | :--- | :--- |
| `toggleBlock` + `toggleSummary` | `block` / `toggleSummary block+` | `open: boolean`, `level: 0\|1\|2\|3` | Rotating `▶`/`▼` chevron, editable header line, arbitrary nested blocks (code, math, tables, nested toggles), `forceExpandAll` override for PDF print. |
| `codeBlock` | `block` / `text*` | `language: string`, `showLineNumbers: boolean` | Lowlight syntax highlighting (C, C++, MATLAB, Python, JS, TS, Bash, SQL, JSON, Plain Text), searchable language picker, line numbers, 1-click Copy, `Tab`/`Shift+Tab` indentation. |
| `inlineMath` | `inline` (atom) | `latex: string` | `$formula$` input rule, live KaTeX inline rendering, click-to-edit floating popover with live preview. |
| `mathBlock` | `block` (atom) | `latex: string` | `/math` & `$$` trigger, centered KaTeX display equation, click-to-edit LaTeX drawer with symbol helpers & live preview. |
| `imageBlock` | `block` (atom) | `src`, `alt`, `caption`, `width` (25–100), `align` | `Ctrl+V` / drag-drop binary upload to `/api/assets`, interactive left/right drag handles, alignment pills, caption editor, click-to-zoom lightbox. |
| `fileAttachment` | `block` (atom) | `url`, `filename`, `size`, `mimeType` | `/file` & file-drop upload to `/api/assets`, Notion-style card with file badge, formatted size, and click-to-open in new tab. |
| `calloutBlock` | `block` / `block+` | `icon: string`, `variant: string` | `/callout` trigger, customizable icon badge & semantic color theme, supports rich nested paragraphs/lists/math. |
| `pageLink` | `inline` (atom) | `pageId: string`, `fallbackTitle: string` | `[[` trigger menu, live-synced target page icon + title chip, 1-click internal navigation. |
| `table` / `tableCell` / `tableHeader` | `block` / `tableRow+` | `textAlign: 'left'\|'center'\|'right'` | Header row toggle, add/remove rows & columns, column alignment, `Tab` cell navigation, inline formatting & inline KaTeX formulas. |

---

## 5. Headless Vector PDF & Clean Markdown Export Pipeline

### 5.1 Vector PDF Pipeline (`POST /api/export/pdf/:pageId`)
1. **Dedicated Print Route (`/print/:pageId`)**:
   - Forces Academic Light/Print palette (`#FFFFFF` paper, `#111827` prose, `#F6F8FA` code surface with `#D0D7DE` border) independent of user theme.
   - Injects `PrintModeContext` (`isPrintMode: true`, `forceExpandAll: true`), expanding 100% of collapsed `toggleBlock` sections.
   - Renders Cover Banner (at saved `focalY`), Page Icon, H1 Page Title, and read-only TipTap document.
   - Enforces CSS pagination rules (`break-inside: avoid` on code, tables, display math, callouts, images; `break-after: avoid` on headings).
   - Sets `document.body.dataset.printReady = "true"` once web fonts (`Inter`, `JetBrains Mono`, `KaTeX`) and all asset images finish loading.
2. **Server-Side Chromium Renderer (`server/pdfExporter.ts`)**:
   - Locates local system Chrome, Edge, or Chromium binary across Windows, macOS, and Linux (honoring `CHROME_PATH` override).
   - Launches headless Chromium via `playwright-core`, navigates to `/print/:pageId`, awaits `[data-print-ready="true"]`, and executes CDP `page.pdf()` with `printBackground: true`, vector text/math preservation, top-left running page title header, and bottom-right `Page X of Y` footer.
   - Streams `<Sanitized_Page_Title>.pdf` directly to the client. If no Chromium binary exists on host, returns HTTP `503` `{ fallback: "browser-print" }` so the client seamlessly opens `/print/:pageId?autoprint=1`.

### 5.2 Clean Markdown Serializer (`shared/markdownSerializer.ts`)
- Walks the ProseMirror JSON AST and emits NotebookLM-ready Markdown preserving `#`/`##`/`###` hierarchy, expanded toggle contents, language-tagged fenced code blocks, `$...$` and `$$...$$` LaTeX, aligned GFM pipe tables, task lists, callout blockquotes, and relative `./assets/<filename>` links.
