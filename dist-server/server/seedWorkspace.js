import path from 'node:path';
import { extractPlainTextIndex } from '../shared/textExtractor.js';
import { atomicWriteFile, atomicWriteJson } from './atomicFs.js';
function buildMinimalReferencePdf() {
    const lines = [
        'BT',
        '/F1 18 Tf',
        '50 770 Td',
        '(MATLAB Engineering Quick Reference Sheet) Tj',
        '/F1 10 Tf',
        '0 -22 Td',
        '(NoteForge Local - Offline University Study Attachment) Tj',
        '/F1 12 Tf',
        '0 -32 Td',
        '(1. Matrix Construction & Indexing) Tj',
        '/F1 10 Tf',
        '0 -18 Td',
        '(   A = [1 2 3; 4 5 6; 7 8 9]     Row/column matrix literal) Tj',
        '0 -15 Td',
        '(   x = linspace(0, 2*pi, 500)    500 linearly spaced points) Tj',
        '0 -15 Td',
        '(   Z = zeros(N, M), eye(N)       Preallocation & identity matrix) Tj',
        '0 -15 Td',
        '(   sub = A(1:2, 2:end)           Submatrix slicing via colon operator) Tj',
        '/F1 12 Tf',
        '0 -28 Td',
        '(2. Array vs. Matrix Operators) Tj',
        '/F1 10 Tf',
        '0 -18 Td',
        '(   A * B    Matrix multiplication (inner dimensions must match)) Tj',
        '0 -15 Td',
        '(   A .* B   Element-wise Hadamard multiplication) Tj',
        '0 -15 Td',
        '(   A \\ b    Left matrix division: solves linear system A*x = b) Tj',
        '0 -15 Td',
        '(   A.\x27      Non-conjugate transpose   |   A\x27  Hermitian transpose) Tj',
        '/F1 12 Tf',
        '0 -28 Td',
        '(3. Plotting & Differential Equations) Tj',
        '/F1 10 Tf',
        '0 -18 Td',
        '(   plot(t, y, \x27LineWidth\x27, 1.8); grid on; xlabel(\x27Time (s)\x27);) Tj',
        '0 -15 Td',
        '(   [t, y] = ode45(@(t,y) -2*y + sin(t), [0 10], 1.0);) Tj',
        'ET',
    ].join('\n');
    const streamContent = Buffer.from(lines, 'ascii');
    const objects = [];
    objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    objects.push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
    objects.push('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n');
    objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
    objects.push(`5 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${lines}\nendstream\nendobj\n`);
    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    for (const obj of objects) {
        offsets.push(Buffer.byteLength(pdf, 'ascii'));
        pdf += obj;
    }
    const xrefOffset = Buffer.byteLength(pdf, 'ascii');
    pdf += `xref\n0 ${objects.length + 1}\n`;
    pdf += '0000000000 65535 f \n';
    for (let i = 1; i < offsets.length; i++) {
        pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    return Buffer.from(pdf, 'ascii');
}
const GRAPH_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 320" width="760" height="320" font-family="Inter, -apple-system, Segoe UI, sans-serif">
  <defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#3B82F6"/>
    </marker>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="100%" stop-color="#111827"/>
    </linearGradient>
  </defs>
  <rect width="760" height="320" rx="14" fill="url(#bgGrad)" stroke="#334155" stroke-width="1.5"/>
  <text x="26" y="34" fill="#94A3B8" font-size="12" font-weight="600" letter-spacing="0.06em">DIRECTED WEIGHTED GRAPH G = (V, E) — ADJACENCY &amp; SHORTEST-PATH TRACE</text>

  <!-- Directed Edges -->
  <line x1="145" y1="152" x2="276" y2="96" stroke="#3B82F6" stroke-width="2.2" marker-end="url(#arrow)"/>
  <rect x="192" y="106" width="34" height="20" rx="5" fill="#1E293B" stroke="#3B82F6" stroke-width="1"/>
  <text x="209" y="120" fill="#93C5FD" font-size="11" font-weight="600" text-anchor="middle">w=4</text>

  <line x1="145" y1="176" x2="276" y2="232" stroke="#3B82F6" stroke-width="2.2" marker-end="url(#arrow)"/>
  <rect x="192" y="196" width="34" height="20" rx="5" fill="#1E293B" stroke="#3B82F6" stroke-width="1"/>
  <text x="209" y="210" fill="#93C5FD" font-size="11" font-weight="600" text-anchor="middle">w=2</text>

  <line x1="312" y1="216" x2="312" y2="118" stroke="#38BDF8" stroke-width="2" stroke-dasharray="5,4" marker-end="url(#arrow)"/>
  <rect x="270" y="156" width="34" height="20" rx="5" fill="#1E293B" stroke="#38BDF8" stroke-width="1"/>
  <text x="287" y="170" fill="#7DD3FC" font-size="11" font-weight="600" text-anchor="middle">w=1</text>

  <line x1="344" y1="84" x2="482" y2="84" stroke="#3B82F6" stroke-width="2.2" marker-end="url(#arrow)"/>
  <rect x="396" y="62" width="34" height="20" rx="5" fill="#1E293B" stroke="#3B82F6" stroke-width="1"/>
  <text x="413" y="76" fill="#93C5FD" font-size="11" font-weight="600" text-anchor="middle">w=5</text>

  <line x1="340" y1="234" x2="486" y2="104" stroke="#10B981" stroke-width="2.4" marker-end="url(#arrow)"/>
  <rect x="404" y="156" width="34" height="20" rx="5" fill="#064E3B" stroke="#10B981" stroke-width="1"/>
  <text x="421" y="170" fill="#6EE7B7" font-size="11" font-weight="600" text-anchor="middle">w=8</text>

  <line x1="344" y1="246" x2="604" y2="180" stroke="#3B82F6" stroke-width="2.2" marker-end="url(#arrow)"/>
  <rect x="468" y="210" width="38" height="20" rx="5" fill="#1E293B" stroke="#3B82F6" stroke-width="1"/>
  <text x="487" y="224" fill="#93C5FD" font-size="11" font-weight="600" text-anchor="middle">w=10</text>

  <line x1="544" y1="100" x2="614" y2="148" stroke="#10B981" stroke-width="2.4" marker-end="url(#arrow)"/>
  <rect x="568" y="104" width="34" height="20" rx="5" fill="#064E3B" stroke="#10B981" stroke-width="1"/>
  <text x="585" y="118" fill="#6EE7B7" font-size="11" font-weight="600" text-anchor="middle">w=3</text>

  <!-- Vertices -->
  <g>
    <circle cx="116" cy="164" r="30" fill="#1E3A8A" stroke="#60A5FA" stroke-width="2.5"/>
    <text x="116" y="162" fill="#FFFFFF" font-size="15" font-weight="700" text-anchor="middle">V0</text>
    <text x="116" y="178" fill="#93C5FD" font-size="10" text-anchor="middle">src (d=0)</text>
  </g>
  <g>
    <circle cx="312" cy="84" r="30" fill="#1E293B" stroke="#64748B" stroke-width="2.2"/>
    <text x="312" y="82" fill="#F8FAFC" font-size="15" font-weight="700" text-anchor="middle">V1</text>
    <text x="312" y="98" fill="#94A3B8" font-size="10" text-anchor="middle">d=3</text>
  </g>
  <g>
    <circle cx="312" cy="246" r="30" fill="#1E293B" stroke="#38BDF8" stroke-width="2.2"/>
    <text x="312" y="244" fill="#F8FAFC" font-size="15" font-weight="700" text-anchor="middle">V2</text>
    <text x="312" y="260" fill="#7DD3FC" font-size="10" text-anchor="middle">d=2</text>
  </g>
  <g>
    <circle cx="516" cy="84" r="30" fill="#064E3B" stroke="#34D399" stroke-width="2.2"/>
    <text x="516" y="82" fill="#ECFDF5" font-size="15" font-weight="700" text-anchor="middle">V3</text>
    <text x="516" y="98" fill="#6EE7B7" font-size="10" text-anchor="middle">d=8</text>
  </g>
  <g>
    <circle cx="640" cy="168" r="30" fill="#065F46" stroke="#10B981" stroke-width="2.5"/>
    <text x="640" y="166" fill="#FFFFFF" font-size="15" font-weight="700" text-anchor="middle">V4</text>
    <text x="640" y="182" fill="#A7F3D0" font-size="10" text-anchor="middle">sink (d=11)</text>
  </g>
</svg>`;
const IOT_PROTOCOL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 340" width="760" height="340" font-family="Inter, -apple-system, Segoe UI, sans-serif">
  <rect width="760" height="340" rx="14" fill="#0F172A" stroke="#334155" stroke-width="1.5"/>
  <text x="28" y="34" fill="#94A3B8" font-size="12" font-weight="600" letter-spacing="0.06em">WIRELESS IoT RF SPECTRUM — EFFECTIVE RANGE vs. DATA THROUGHPUT</text>

  <!-- Axes -->
  <line x1="82" y1="282" x2="718" y2="282" stroke="#475569" stroke-width="1.6"/>
  <line x1="82" y1="282" x2="82" y2="58" stroke="#475569" stroke-width="1.6"/>

  <!-- Gridlines -->
  <line x1="82" y1="215" x2="718" y2="215" stroke="#1E293B" stroke-width="1" stroke-dasharray="4,4"/>
  <line x1="82" y1="148" x2="718" y2="148" stroke="#1E293B" stroke-width="1" stroke-dasharray="4,4"/>
  <line x1="82" y1="82" x2="718" y2="82" stroke="#1E293B" stroke-width="1" stroke-dasharray="4,4"/>

  <text x="72" y="285" fill="#94A3B8" font-size="10" text-anchor="end">1 kbps</text>
  <text x="72" y="218" fill="#94A3B8" font-size="10" text-anchor="end">250 kbps</text>
  <text x="72" y="151" fill="#94A3B8" font-size="10" text-anchor="end">10 Mbps</text>
  <text x="72" y="85" fill="#94A3B8" font-size="10" text-anchor="end">600 Mbps</text>

  <text x="145" y="304" fill="#94A3B8" font-size="11" text-anchor="middle">10 m (WPAN)</text>
  <text x="315" y="304" fill="#94A3B8" font-size="11" text-anchor="middle">100 m (WLAN)</text>
  <text x="495" y="304" fill="#94A3B8" font-size="11" text-anchor="middle">2 km (Cellular)</text>
  <text x="655" y="304" fill="#94A3B8" font-size="11" text-anchor="middle">15 km (LPWAN)</text>
  <text x="400" y="326" fill="#64748B" font-size="11" font-weight="600" text-anchor="middle">Transmission Range (Logarithmic Scale)</text>

  <!-- Protocol Bubbles -->
  <g>
    <ellipse cx="260" cy="96" rx="68" ry="28" fill="#2563EB" fill-opacity="0.24" stroke="#60A5FA" stroke-width="2"/>
    <text x="260" y="94" fill="#EFF6FF" font-size="13" font-weight="700" text-anchor="middle">Wi-Fi 6 (802.11ax)</text>
    <text x="260" y="110" fill="#93C5FD" font-size="10" text-anchor="middle">High Power • Camera/Gateway</text>
  </g>

  <g>
    <ellipse cx="165" cy="176" rx="58" ry="26" fill="#06B6D4" fill-opacity="0.22" stroke="#22D3EE" stroke-width="2"/>
    <text x="165" y="174" fill="#ECFEFF" font-size="13" font-weight="700" text-anchor="middle">BLE 5.3</text>
    <text x="165" y="189" fill="#67E8F9" font-size="10" text-anchor="middle">1-2 Mbps • Wearables</text>
  </g>

  <g>
    <ellipse cx="275" cy="215" rx="66" ry="25" fill="#10B981" fill-opacity="0.22" stroke="#34D399" stroke-width="2"/>
    <text x="275" y="213" fill="#ECFDF5" font-size="13" font-weight="700" text-anchor="middle">Zigbee / Thread</text>
    <text x="275" y="228" fill="#6EE7B7" font-size="10" text-anchor="middle">250 kbps • Mesh Sensors</text>
  </g>

  <g>
    <ellipse cx="485" cy="196" rx="68" ry="27" fill="#A855F7" fill-opacity="0.24" stroke="#C084FC" stroke-width="2"/>
    <text x="485" y="194" fill="#FAF5FF" font-size="13" font-weight="700" text-anchor="middle">NB-IoT / LTE-M</text>
    <text x="485" y="209" fill="#D8B4FE" font-size="10" text-anchor="middle">Licensed • Smart Metering</text>
  </g>

  <g>
    <ellipse cx="635" cy="252" rx="66" ry="24" fill="#F59E0B" fill-opacity="0.22" stroke="#FBBF24" stroke-width="2"/>
    <text x="635" y="250" fill="#FFFBEB" font-size="13" font-weight="700" text-anchor="middle">LoRaWAN</text>
    <text x="635" y="264" fill="#FDE68A" font-size="10" text-anchor="middle">0.3-50 kbps • 10yr Battery</text>
  </g>
</svg>`;
// Helper builders for clean ProseMirror JSON construction
const txt = (text, marks) => marks && marks.length > 0 ? { type: 'text', text, marks } : { type: 'text', text };
const bold = (text) => txt(text, [{ type: 'bold' }]);
const italic = (text) => txt(text, [{ type: 'italic' }]);
const code = (text) => txt(text, [{ type: 'code' }]);
const imath = (latex) => ({ type: 'inlineMath', attrs: { latex } });
const plink = (pageId, fallbackTitle) => ({
    type: 'pageLink',
    attrs: { pageId, fallbackTitle },
});
const p = (...content) => content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' };
const h = (level, ...content) => ({
    type: 'heading',
    attrs: { level },
    content,
});
const thCell = (align, ...inline) => ({
    type: 'tableHeader',
    attrs: { colspan: 1, rowspan: 1, colwidth: null, textAlign: align },
    content: [p(...inline)],
});
const tdCell = (align, ...inline) => ({
    type: 'tableCell',
    attrs: { colspan: 1, rowspan: 1, colwidth: null, textAlign: align },
    content: [p(...inline)],
});
export async function seedInitialWorkspace(paths) {
    const now = new Date().toISOString();
    // 1. Write binary/vector assets to ./workspace_data/assets/
    const graphSvgFilename = '1765360001000-weighted-directed-graph.svg';
    const matlabPdfFilename = '1765360002000-MATLAB_Engineering_Quick_Reference.pdf';
    const iotSvgFilename = '1765360003000-iot-protocol-range-bandwidth.svg';
    const matlabPdfBuffer = buildMinimalReferencePdf();
    await atomicWriteFile(path.join(paths.assetsDir, graphSvgFilename), GRAPH_SVG);
    await atomicWriteFile(path.join(paths.assetsDir, matlabPdfFilename), matlabPdfBuffer);
    await atomicWriteFile(path.join(paths.assetsDir, iotSvgFilename), IOT_PROTOCOL_SVG);
    // 2. Define tree nodes
    const ID_DS = 'page_ds_c';
    const ID_DS_SORT = 'page_ds_sorting';
    const ID_MATLAB = 'page_matlab';
    const ID_IOT = 'page_iot';
    const treeNodes = [
        {
            id: ID_DS,
            parentId: null,
            title: 'Data Structures in C',
            icon: 'eng:binary',
            cover: { type: 'gradient', value: 'cyber-blueprint', focalY: 50 },
            order: 0,
            createdAt: now,
            updatedAt: now,
            isTrashed: false,
            trashedAt: null,
        },
        {
            id: ID_DS_SORT,
            parentId: ID_DS,
            title: 'Sorting & Asymptotic Complexity Cheat Sheet',
            icon: '⚡',
            cover: { type: 'gradient', value: 'radar-indigo', focalY: 50 },
            order: 0,
            createdAt: now,
            updatedAt: now,
            isTrashed: false,
            trashedAt: null,
        },
        {
            id: ID_MATLAB,
            parentId: null,
            title: 'MATLAB Programming',
            icon: 'eng:matrix',
            cover: { type: 'gradient', value: 'deep-matrix', focalY: 50 },
            order: 1,
            createdAt: now,
            updatedAt: now,
            isTrashed: false,
            trashedAt: null,
        },
        {
            id: ID_IOT,
            parentId: null,
            title: 'Introduction to Internet of Things',
            icon: 'eng:cpu',
            cover: { type: 'gradient', value: 'quantum-violet', focalY: 50 },
            order: 2,
            createdAt: now,
            updatedAt: now,
            isTrashed: false,
            trashedAt: null,
        },
    ];
    // 3. Notebook 1: Data Structures in C
    const dsContent = {
        type: 'doc',
        content: [
            {
                type: 'calloutBlock',
                attrs: { icon: '📘', variant: 'info' },
                content: [
                    p(bold('CS-201 Lecture Summary: '), txt('Low-level memory layout, pointer-linked dynamic structures, LIFO stack frames, and graph adjacency matrices in ISO C99. Companion sorting notes: '), plink(ID_DS_SORT, 'Sorting & Asymptotic Complexity Cheat Sheet'), txt('.')),
                ],
            },
            h(2, txt('1. Linear Memory Models & Pointer Structures')),
            {
                type: 'toggleBlock',
                attrs: { open: true, level: 0 },
                content: [
                    {
                        type: 'toggleSummary',
                        content: [
                            bold('Arrays & Contiguous Row-Major Memory Addressing'),
                            txt(' — '),
                            imath('O(1)'),
                            txt(' Random Access'),
                        ],
                    },
                    p(txt('For a 1D array with element width '), imath('w = \\text{sizeof}(T)'), txt(' bytes and lower bound index '), imath('lower'), txt(', the physical virtual address of element '), code('a[k]'), txt(' is computed directly in '), imath('O(1)'), txt(' arithmetic: '), imath('loc(a[k]) = Base(a) + w(k - lower)'), txt('.')),
                    {
                        type: 'mathBlock',
                        attrs: {
                            latex: '\\text{Row-Major } loc(A[i][j]) = Base(A) + w \\cdot \\big((i - r_0) \\cdot N_{\\text{cols}} + (j - c_0)\\big)',
                        },
                    },
                    {
                        type: 'bulletList',
                        content: [
                            {
                                type: 'listItem',
                                content: [
                                    p(bold('Spatial Cache Locality: '), txt('Sequential traversal streams cache lines efficiently, yielding amortized '), imath('\\Theta(n)'), txt(' scan throughput.')),
                                ],
                            },
                            {
                                type: 'listItem',
                                content: [
                                    p(bold('Insertion / Deletion Penalty: '), txt('Shifting '), imath('n - k'), txt(' trailing elements requires '), imath('O(n)'), txt(' worst-case memory moves, motivating dynamic linked lists.')),
                                ],
                            },
                        ],
                    },
                ],
            },
            {
                type: 'toggleBlock',
                attrs: { open: false, level: 0 },
                content: [
                    {
                        type: 'toggleSummary',
                        content: [
                            bold('Singly Linked List — Heap Allocation & Pointer Invariants'),
                            txt(' (Click ▶ to expand or export PDF to auto-expand)'),
                        ],
                    },
                    p(txt('Unlike contiguous arrays, each heap-allocated '), code('struct Node'), txt(' stores an explicit pointer to its successor. Head insertion executes in '), imath('O(1)'), txt(' time without reallocation, while value lookup requires '), imath('O(n)'), txt(' pointer chasing.')),
                    {
                        type: 'codeBlock',
                        attrs: { language: 'c', showLineNumbers: true },
                        content: [
                            txt(`#include <stdio.h>
#include <stdlib.h>

typedef struct Node {
    int data;
    struct Node *next;
} Node;

Node* pushFront(Node *head, int value) {
    Node *fresh = (Node *)malloc(sizeof(Node));
    if (!fresh) return head;
    fresh->data = value;
    fresh->next = head;
    return fresh;
}

void freeList(Node *head) {
    while (head != NULL) {
        Node *tmp = head;
        head = head->next;
        free(tmp);
    }
}`),
                        ],
                    },
                ],
            },
            h(2, txt('2. Stack ADT & LIFO Traversal in C')),
            p(txt('A bounded or linked '), bold('Stack'), txt(' enforces Last-In, First-Out (LIFO) discipline where '), code('push()'), txt(', '), code('pop()'), txt(', and '), code('peek()'), txt(' all execute in strict '), imath('O(1)'), txt(' time:')),
            {
                type: 'codeBlock',
                attrs: { language: 'c', showLineNumbers: true },
                content: [
                    txt(`#include <stdio.h>
#include <stdbool.h>

#define MAX_CAPACITY 64

typedef struct {
    int items[MAX_CAPACITY];
    int top;
} Stack;

void initStack(Stack *s) { s->top = -1; }
bool isEmpty(const Stack *s) { return s->top == -1; }
bool isFull(const Stack *s)  { return s->top == MAX_CAPACITY - 1; }

bool push(Stack *s, int val) {
    if (isFull(s)) return false;
    s->items[++(s->top)] = val;
    return true;
}

int pop(Stack *s, int *err) {
    if (isEmpty(s)) { *err = 1; return -1; }
    *err = 0;
    return s->items[(s->top)--];
}

void traverseStack(const Stack *s) {
    printf("TOP -> ");
    for (int i = s->top; i >= 0; --i) {
        printf("[%d] ", s->items[i]);
    }
    printf("-> BOTTOM\\n");
}`),
                ],
            },
            h(2, txt('3. Weighted Directed Graphs & Adjacency Matrix')),
            p(txt('For a dense graph '), imath('G = (V, E)'), txt(' where '), imath('|E| \\approx |V|^2'), txt(', an '), bold('Adjacency Matrix'), txt(' '), imath('A \\in (\\mathbb{R} \\cup \\{\\infty\\})^{|V| \\times |V|}'), txt(' tests edge existence in '), imath('O(1)'), txt(' time at '), imath('\\Theta(|V|^2)'), txt(' space cost, whereas full matrix BFS/DFS traversal takes '), imath('O(|V|^2)'), txt(' (or '), imath('O(n^2)'), txt(' for '), imath('n = |V|'), txt(' vertices):')),
            {
                type: 'imageBlock',
                attrs: {
                    src: `/assets/${graphSvgFilename}`,
                    alt: 'Weighted Directed Graph V0 to V4',
                    caption: 'Figure 1.1: 5-Vertex weighted directed graph G=(V,E) showing shortest-path relaxation distances from source V0 to sink V4.',
                    width: 88,
                    align: 'center',
                },
            },
            {
                type: 'table',
                content: [
                    {
                        type: 'tableRow',
                        content: [
                            thCell('center', bold('From \\ To')),
                            thCell('center', imath('V_0')),
                            thCell('center', imath('V_1')),
                            thCell('center', imath('V_2')),
                            thCell('center', imath('V_3')),
                            thCell('center', imath('V_4')),
                        ],
                    },
                    {
                        type: 'tableRow',
                        content: [
                            tdCell('center', bold('V0')),
                            tdCell('center', txt('0')),
                            tdCell('center', bold('4')),
                            tdCell('center', bold('2')),
                            tdCell('center', imath('\\infty')),
                            tdCell('center', imath('\\infty')),
                        ],
                    },
                    {
                        type: 'tableRow',
                        content: [
                            tdCell('center', bold('V1')),
                            tdCell('center', imath('\\infty')),
                            tdCell('center', txt('0')),
                            tdCell('center', imath('\\infty')),
                            tdCell('center', bold('5')),
                            tdCell('center', imath('\\infty')),
                        ],
                    },
                    {
                        type: 'tableRow',
                        content: [
                            tdCell('center', bold('V2')),
                            tdCell('center', imath('\\infty')),
                            tdCell('center', bold('1')),
                            tdCell('center', txt('0')),
                            tdCell('center', bold('8')),
                            tdCell('center', bold('10')),
                        ],
                    },
                    {
                        type: 'tableRow',
                        content: [
                            tdCell('center', bold('V3')),
                            tdCell('center', imath('\\infty')),
                            tdCell('center', imath('\\infty')),
                            tdCell('center', imath('\\infty')),
                            tdCell('center', txt('0')),
                            tdCell('center', bold('3')),
                        ],
                    },
                    {
                        type: 'tableRow',
                        content: [
                            tdCell('center', bold('V4')),
                            tdCell('center', imath('\\infty')),
                            tdCell('center', imath('\\infty')),
                            tdCell('center', imath('\\infty')),
                            tdCell('center', imath('\\infty')),
                            tdCell('center', txt('0')),
                        ],
                    },
                ],
            },
        ],
    };
    // Sub-page under Data Structures in C
    const dsSortContent = {
        type: 'doc',
        content: [
            p(txt('Parent notebook: '), plink(ID_DS, 'Data Structures in C'), txt(' → Midterm review of comparison sorting lower bounds and divide-and-conquer recurrences.')),
            {
                type: 'mathBlock',
                attrs: {
                    latex: 'T(n) = a\\,T\\!\\left(\\frac{n}{b}\\right) + f(n), \\qquad \\log_2(n!) = \\Theta(n \\log n) \\implies \\Omega(n \\log n) \\text{ lower bound}',
                },
            },
            {
                type: 'table',
                content: [
                    {
                        type: 'tableRow',
                        content: [
                            thCell('left', bold('Algorithm')),
                            thCell('center', bold('Best Case')),
                            thCell('center', bold('Average Case')),
                            thCell('center', bold('Worst Case')),
                            thCell('center', bold('Aux Space')),
                        ],
                    },
                    {
                        type: 'tableRow',
                        content: [
                            tdCell('left', txt('Insertion Sort')),
                            tdCell('center', imath('\\Omega(n)')),
                            tdCell('center', imath('\\Theta(n^2)')),
                            tdCell('center', imath('O(n^2)')),
                            tdCell('center', imath('O(1)')),
                        ],
                    },
                    {
                        type: 'tableRow',
                        content: [
                            tdCell('left', txt('Merge Sort')),
                            tdCell('center', imath('\\Omega(n \\log n)')),
                            tdCell('center', imath('\\Theta(n \\log n)')),
                            tdCell('center', imath('O(n \\log n)')),
                            tdCell('center', imath('O(n)')),
                        ],
                    },
                    {
                        type: 'tableRow',
                        content: [
                            tdCell('left', txt('QuickSort (Lomuto/Hoare)')),
                            tdCell('center', imath('\\Omega(n \\log n)')),
                            tdCell('center', imath('\\Theta(n \\log n)')),
                            tdCell('center', imath('O(n^2)')),
                            tdCell('center', imath('O(\\log n)')),
                        ],
                    },
                ],
            },
            h(3, txt('Exam Preparation Checklist')),
            {
                type: 'taskList',
                content: [
                    {
                        type: 'taskItem',
                        attrs: { checked: true },
                        content: [p(txt('Derive decision-tree height bound '), imath('2^h \\ge n!'))],
                    },
                    {
                        type: 'taskItem',
                        attrs: { checked: true },
                        content: [p(txt('Trace Dijkstra relaxation on weighted adjacency matrix'))],
                    },
                    {
                        type: 'taskItem',
                        attrs: { checked: false },
                        content: [p(txt('Export clean vector PDF and upload to Google NotebookLM for quiz generation'))],
                    },
                ],
            },
        ],
    };
    // 4. Notebook 2: MATLAB Programming
    const matlabContent = {
        type: 'doc',
        content: [
            {
                type: 'calloutBlock',
                attrs: { icon: '🧮', variant: 'success' },
                content: [
                    p(bold('ENGR-105 Numerical Computing: '), txt('MATLAB treats every numeric entity as a column-major double-precision matrix by default. Vectorizing loops yields 10x–50x speedups in signal processing and control simulations.')),
                ],
            },
            h(2, txt('1. M-File Scripts vs. MATLAB Functions')),
            {
                type: 'table',
                content: [
                    {
                        type: 'tableRow',
                        content: [
                            thCell('left', bold('Dimension')),
                            thCell('left', bold('M-File Script (.m)')),
                            thCell('left', bold('M-File Function (.m)')),
                        ],
                    },
                    {
                        type: 'tableRow',
                        content: [
                            tdCell('left', bold('Declaration Header')),
                            tdCell('left', txt('No header keyword; executes top-to-bottom commands')),
                            tdCell('left', code('function [y1, y2] = fnName(x1, x2)')),
                        ],
                    },
                    {
                        type: 'tableRow',
                        content: [
                            tdCell('left', bold('Workspace Scope')),
                            tdCell('left', txt('Operates directly on Base Workspace variables')),
                            tdCell('left', txt('Isolated local stack workspace (prevents variable collisions)')),
                        ],
                    },
                    {
                        type: 'tableRow',
                        content: [
                            tdCell('left', bold('Arguments & Return')),
                            tdCell('left', txt('None — reads pre-existing variables in session')),
                            tdCell('left', txt('Explicit positional/named inputs and multiple return vectors')),
                        ],
                    },
                    {
                        type: 'tableRow',
                        content: [
                            tdCell('left', bold('Best Engineering Use')),
                            tdCell('left', txt('Driver workflows, plotting figures, lab report batch runs')),
                            tdCell('left', txt('Reusable numerical solvers, ODE right-hand sides, DSP filters')),
                        ],
                    },
                ],
            },
            h(2, txt('2. Matrix Subscripting & Loop Control')),
            {
                type: 'toggleBlock',
                attrs: { open: true, level: 0 },
                content: [
                    {
                        type: 'toggleSummary',
                        content: [
                            bold('Matrix Subscripting, Colon Slicing & Linear Indexing'),
                        ],
                    },
                    p(txt('MATLAB uses '), bold('1-based column-major'), txt(' indexing. For '), imath('A \\in \\mathbb{R}^{M \\times N}'), txt(', entry '), code('A(i, j)'), txt(' maps to single linear subscript '), imath('k = (j - 1)M + i'), txt('. Continuous state-space dynamics are expressed cleanly as:')),
                    {
                        type: 'mathBlock',
                        attrs: {
                            latex: '\\dot{\\mathbf{x}}(t) = \\mathbf{A}\\mathbf{x}(t) + \\mathbf{B}\\mathbf{u}(t), \\qquad \\mathbf{y}(t) = \\mathbf{C}\\mathbf{x}(t) + \\mathbf{D}\\mathbf{u}(t)',
                        },
                    },
                    {
                        type: 'codeBlock',
                        attrs: { language: 'matlab', showLineNumbers: true },
                        content: [
                            txt(`A = [12  4  9  15;
      3 18  7   2;
     21  6 14  11];

subBlock  = A(1:2, 2:4);       % Top-right 2x3 submatrix
colSums   = sum(A, 1);         % Row vector of column sums
highMask  = A(A >= 12);        % Logical indexing filter (>11)
x_sol     = A(:, 1:3) \\ [1; 0; 2]; % Solve 3x3 linear system Ax = b`),
                        ],
                    },
                ],
            },
            {
                type: 'toggleBlock',
                attrs: { open: true, level: 0 },
                content: [
                    {
                        type: 'toggleSummary',
                        content: [
                            bold('Loop Control & Centered Pyramid Star-Pattern Generator'),
                        ],
                    },
                    p(txt('Always preallocate output matrices with '), code('zeros(rows, cols)'), txt(' prior to '), code('for'), txt(' or '), code('while'), txt(' loops to prevent '), imath('O(n^2)'), txt(' dynamic array copying. Below is a classic nested-loop pyramid pattern routine:')),
                    {
                        type: 'codeBlock',
                        attrs: { language: 'matlab', showLineNumbers: true },
                        content: [
                            txt(`function printStarPyramid(rows)
    % Prints a symmetric centered pyramid of height 'rows'
    for r = 1:rows
        for s = 1:(rows - r)
            fprintf(' ');
        end
        for k = 1:(2*r - 1)
            fprintf('*');
        end
        fprintf('\\n');
    end
end`),
                        ],
                    },
                ],
            },
            h(2, txt('3. Underdamped Second-Order Step & Envelope Plot')),
            {
                type: 'codeBlock',
                attrs: { language: 'matlab', showLineNumbers: true },
                content: [
                    txt(`% Damped harmonic oscillator response: y(t) = exp(-zeta*wn*t) * cos(wd*t)
wn   = 10;                       % Natural frequency (rad/s)
zeta = 0.18;                     % Damping ratio (0 < zeta < 1)
wd   = wn * sqrt(1 - zeta^2);    % Damped natural frequency
t    = linspace(0, 2.5, 800);    % Time vector (s)

env  = exp(-zeta * wn * t);
y    = env .* cos(wd * t);

figure('Color', 'w');
plot(t, y, 'b-', 'LineWidth', 1.8); hold on;
plot(t, env, 'r--', t, -env, 'r--', 'LineWidth', 1.2);
grid on;
xlabel('Time t (seconds)');
ylabel('Displacement y(t)');
title('Underdamped 2nd-Order Transient Response & Exponential Envelope');
legend('y(t)', '+/- Envelope', 'Location', 'northeast');`),
                ],
            },
            h(2, txt('4. Attached Lab Reference Sheet')),
            p(txt('Click the local PDF attachment card below to open the offline '), bold('MATLAB Engineering Quick Reference'), txt(' in a new browser tab:')),
            {
                type: 'fileAttachment',
                attrs: {
                    url: `/assets/${matlabPdfFilename}`,
                    filename: 'MATLAB_Engineering_Quick_Reference.pdf',
                    size: matlabPdfBuffer.length,
                    mimeType: 'application/pdf',
                },
            },
        ],
    };
    // 5. Notebook 3: Introduction to Internet of Things
    const iotContent = {
        type: 'doc',
        content: [
            {
                type: 'calloutBlock',
                attrs: { icon: '📡', variant: 'purple' },
                content: [
                    p(bold('5-Layer IoT Reference Architecture (Exam Core):')),
                    {
                        type: 'orderedList',
                        attrs: { start: 1 },
                        content: [
                            {
                                type: 'listItem',
                                content: [
                                    p(bold('Perception / Sensing Layer: '), txt('Physical transducers (DHT22, IMU, Hall-effect, LiDAR), ADCs, and RFID/NFC tags acquiring raw environmental signals.')),
                                ],
                            },
                            {
                                type: 'listItem',
                                content: [
                                    p(bold('Network & Transport Layer: '), txt('RF access & routing across Wi-Fi, BLE, Zigbee (802.15.4), LoRaWAN, and 6LoWPAN/IPv6 gateways.')),
                                ],
                            },
                            {
                                type: 'listItem',
                                content: [
                                    p(bold('Edge / Fog Middleware Layer: '), txt('MQTT brokers, time-series ingestion (InfluxDB), anomaly filtering, and deterministic local actuation.')),
                                ],
                            },
                            {
                                type: 'listItem',
                                content: [
                                    p(bold('Application Layer: '), txt('Domain vertical dashboards — smart grid SCADA, precision agriculture, cold-chain telemetry, and predictive maintenance.')),
                                ],
                            },
                            {
                                type: 'listItem',
                                content: [
                                    p(bold('Business & Governance Layer: '), txt('Fleet lifecycle management, OTA firmware orchestration, SLA analytics, and device identity policies.')),
                                ],
                            },
                        ],
                    },
                ],
            },
            h(2, txt('1. Application Layer Protocols: REST vs. WebSocket vs. MQTT')),
            {
                type: 'table',
                content: [
                    {
                        type: 'tableRow',
                        content: [
                            thCell('left', bold('Feature')),
                            thCell('left', bold('REST (HTTP/1.1 + TLS)')),
                            thCell('left', bold('WebSocket (RFC 6455)')),
                            thCell('left', bold('MQTT v3.1.1 / v5.0')),
                        ],
                    },
                    {
                        type: 'tableRow',
                        content: [
                            tdCell('left', bold('Messaging Paradigm')),
                            tdCell('left', txt('Stateless Request / Response')),
                            tdCell('left', txt('Full-Duplex Point-to-Point Pipe')),
                            tdCell('left', txt('Topic-Based Publish / Subscribe')),
                        ],
                    },
                    {
                        type: 'tableRow',
                        content: [
                            tdCell('left', bold('Min Frame Overhead')),
                            tdCell('left', txt('~200–800 bytes ASCII headers')),
                            tdCell('left', txt('2–14 bytes binary framing')),
                            tdCell('left', bold('2 bytes fixed binary header')),
                        ],
                    },
                    {
                        type: 'tableRow',
                        content: [
                            tdCell('left', bold('Delivery Guarantees')),
                            tdCell('left', txt('TCP ACK per HTTP transaction')),
                            tdCell('left', txt('TCP ordered stream (no native QoS)')),
                            tdCell('left', txt('QoS 0 (At most once), QoS 1, QoS 2')),
                        ],
                    },
                    {
                        type: 'tableRow',
                        content: [
                            tdCell('left', bold('Battery & Sleep Fit')),
                            tdCell('left', txt('High handshake energy cost')),
                            tdCell('left', txt('Continuous keep-alive drain')),
                            tdCell('left', txt('Ultra-low duty cycle + Last Will (LWT)')),
                        ],
                    },
                ],
            },
            h(2, txt('2. RF Protocol Range vs. Throughput Trade-Off')),
            {
                type: 'imageBlock',
                attrs: {
                    src: `/assets/${iotSvgFilename}`,
                    alt: 'IoT Wireless Protocol Range vs Throughput Diagram',
                    caption: 'Figure 3.1: Wireless IoT link trade-off across WPAN (BLE/Zigbee), WLAN (Wi-Fi 6), Cellular (NB-IoT/LTE-M), and LPWAN (LoRaWAN).',
                    width: 90,
                    align: 'center',
                },
            },
            h(2, txt('3. ESP32 Wi-Fi + MQTT Telemetry Publisher (C++)')),
            p(txt('Non-blocking firmware pattern for an '), bold('ESP32'), txt(' edge sensor node publishing JSON telemetry every 5 seconds to an local Mosquitto MQTT broker:')),
            {
                type: 'codeBlock',
                attrs: { language: 'cpp', showLineNumbers: true },
                content: [
                    txt(`#include <WiFi.h>
#include <PubSubClient.h>

const char* WIFI_SSID   = "Campus_IoT_Lab";
const char* WIFI_PASS   = "embedded-systems-2026";
const char* MQTT_BROKER = "192.168.10.50";
const uint16_t MQTT_PORT = 1883;

WiFiClient espClient;
PubSubClient mqtt(espClient);
unsigned long lastPublishMs = 0;

void ensureMqttConnected() {
    while (!mqtt.connected()) {
        if (mqtt.connect("esp32-node-07", "lab_user", "lab_token")) {
            mqtt.subscribe("campus/lab3/esp32/cmd");
        } else {
            delay(1500);
        }
    }
}

void setup() {
    Serial.begin(115200);
    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASS);
    while (WiFi.status() != WL_CONNECTED) { delay(250); }
    mqtt.setServer(MQTT_BROKER, MQTT_PORT);
}

void loop() {
    if (!mqtt.connected()) ensureMqttConnected();
    mqtt.loop();

    if (millis() - lastPublishMs >= 5000) {
        lastPublishMs = millis();
        float tempC = 24.6f;
        int rssi    = WiFi.RSSI();

        char payload[128];
        snprintf(payload, sizeof(payload),
                 "{\\"node\\":\\"esp32-07\\",\\"tempC\\":%.2f,\\"rssi\\":%d}",
                 tempC, rssi);
        mqtt.publish("campus/lab3/esp32/telemetry", payload, true);
    }
}`),
                ],
            },
            {
                type: 'toggleBlock',
                attrs: { open: true, level: 0 },
                content: [
                    {
                        type: 'toggleSummary',
                        content: [bold('RF Link Budget & Free-Space Path Loss (FSPL)')],
                    },
                    p(txt('For carrier frequency '), imath('f'), txt(' (Hz), line-of-sight distance '), imath('d'), txt(' (m), and antenna gains '), imath('G_t, G_r'), txt(' (dBi), the attenuation in decibels obeys:')),
                    {
                        type: 'mathBlock',
                        attrs: {
                            latex: '\\text{FSPL (dB)} = 20\\log_{10}(d) + 20\\log_{10}(f) + 20\\log_{10}\\!\\left(\\frac{4\\pi}{c}\\right) - G_t - G_r',
                        },
                    },
                ],
            },
        ],
    };
    const pagesToWrite = [
        { meta: treeNodes[0], content: dsContent },
        { meta: treeNodes[1], content: dsSortContent },
        { meta: treeNodes[2], content: matlabContent },
        { meta: treeNodes[3], content: iotContent },
    ];
    for (const entry of pagesToWrite) {
        const doc = {
            id: entry.meta.id,
            title: entry.meta.title,
            icon: entry.meta.icon,
            cover: entry.meta.cover,
            content: entry.content,
            plainTextIndex: extractPlainTextIndex(entry.meta.title, entry.content, treeNodes),
            createdAt: entry.meta.createdAt,
            updatedAt: entry.meta.updatedAt,
        };
        await atomicWriteJson(path.join(paths.pagesDir, `${doc.id}.json`), doc);
    }
    const tree = {
        version: 1,
        updatedAt: now,
        nodes: treeNodes,
    };
    await atomicWriteJson(paths.treeFile, tree);
}
