import React from 'react';
import {
  Activity,
  Atom,
  Binary,
  BookOpen,
  CircuitBoard,
  Code2,
  Compass,
  Cpu,
  Database,
  FileText,
  FlaskConical,
  FunctionSquare,
  GitBranch,
  Grid3X3,
  Layers,
  Network,
  Terminal,
} from 'lucide-react';

export interface EngineeringIconDef {
  id: string;
  label: string;
  keywords: string[];
  Component: React.FC<{ className?: string }>;
}

export const ENGINEERING_ICONS: EngineeringIconDef[] = [
  { id: 'eng:binary', label: 'Binary & Data Structures', keywords: ['binary', 'data', 'bits', 'c'], Component: Binary },
  { id: 'eng:matrix', label: 'Matrix & Numerical Grid', keywords: ['matrix', 'matlab', 'grid', 'linear'], Component: Grid3X3 },
  { id: 'eng:cpu', label: 'Microcontroller / SoC', keywords: ['cpu', 'esp32', 'iot', 'embedded', 'chip'], Component: Cpu },
  { id: 'eng:circuit', label: 'PCB & Circuit Board', keywords: ['circuit', 'pcb', 'hardware', 'ee'], Component: CircuitBoard },
  { id: 'eng:terminal', label: 'Systems Terminal', keywords: ['terminal', 'bash', 'shell', 'cli'], Component: Terminal },
  { id: 'eng:function', label: 'Calculus & Functions', keywords: ['math', 'function', 'calculus', 'fx'], Component: FunctionSquare },
  { id: 'eng:waveform', label: 'Signals & Oscilloscope', keywords: ['signal', 'dsp', 'wave', 'frequency'], Component: Activity },
  { id: 'eng:network', label: 'Network & Protocols', keywords: ['network', 'mqtt', 'tcp', 'wireless'], Component: Network },
  { id: 'eng:database', label: 'Database & Storage', keywords: ['sql', 'database', 'storage', 'disk'], Component: Database },
  { id: 'eng:git', label: 'Algorithms & Trees', keywords: ['tree', 'graph', 'git', 'branch'], Component: GitBranch },
  { id: 'eng:atom', label: 'Physics & Quantum', keywords: ['physics', 'atom', 'quantum', 'science'], Component: Atom },
  { id: 'eng:flask', label: 'Lab Experiment', keywords: ['lab', 'experiment', 'chemistry', 'test'], Component: FlaskConical },
  { id: 'eng:compass', label: 'Geometry & CAD', keywords: ['geometry', 'cad', 'draft', 'design'], Component: Compass },
  { id: 'eng:layers', label: 'Architecture Stack', keywords: ['stack', 'osi', 'layers', 'system'], Component: Layers },
  { id: 'eng:code', label: 'Source Code', keywords: ['code', 'programming', 'software'], Component: Code2 },
  { id: 'eng:book', label: 'Lecture Syllabus', keywords: ['lecture', 'book', 'course', 'reading'], Component: BookOpen },
];

export const CURATED_EMOJIS: Array<{ emoji: string; keywords: string }> = [
  { emoji: '📝', keywords: 'note lecture write' },
  { emoji: '📘', keywords: 'blue book course textbook' },
  { emoji: '📐', keywords: 'math geometry triangle engineering' },
  { emoji: '🧮', keywords: 'abacus matlab calculation matrix' },
  { emoji: '📡', keywords: 'antenna iot wireless rf' },
  { emoji: '⚡', keywords: 'voltage power electricity fast' },
  { emoji: '🧠', keywords: 'brain algorithms ai exam' },
  { emoji: '🔬', keywords: 'microscope lab research physics' },
  { emoji: '⚙️', keywords: 'gear mechanical systems config' },
  { emoji: '💻', keywords: 'laptop computer code cs' },
  { emoji: '🌲', keywords: 'tree binary search graph' },
  { emoji: '📊', keywords: 'chart plot statistics data' },
  { emoji: '📈', keywords: 'graph growth signal curve' },
  { emoji: '🔋', keywords: 'battery power embedded energy' },
  { emoji: '🔌', keywords: 'plug electronics hardware' },
  { emoji: '🛰️', keywords: 'satellite telemetry comms space' },
  { emoji: '🧪', keywords: 'test tube lab chemistry' },
  { emoji: '🧲', keywords: 'magnet electromagnetism field' },
  { emoji: '💡', keywords: 'idea tip insight light' },
  { emoji: '🎯', keywords: 'goal exam target milestone' },
  { emoji: '📌', keywords: 'pin important reminder' },
  { emoji: '🗂️', keywords: 'folder archive index' },
  { emoji: '📎', keywords: 'clip attachment reference' },
  { emoji: '🧾', keywords: 'cheatsheet formula summary' },
  { emoji: '🛠️', keywords: 'tools build workshop lab' },
  { emoji: '🔐', keywords: 'security crypto tls lock' },
  { emoji: '🌐', keywords: 'web http network internet' },
  { emoji: '🚀', keywords: 'project launch aerospace' },
  { emoji: '✅', keywords: 'done verified complete' },
  { emoji: '⚠️', keywords: 'warning caution pitfall' },
];

export const PageIconView: React.FC<{
  icon: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}> = ({ icon, size = 'md', className = '' }) => {
  const sizeClasses =
    size === 'sm'
      ? 'w-4 h-4'
      : size === 'md'
      ? 'w-[18px] h-[18px]'
      : size === 'lg'
      ? 'w-7 h-7'
      : 'w-9 h-9';

  if (!icon) {
    return <FileText className={`${sizeClasses} shrink-0 ${className}`} />;
  }

  if (icon.startsWith('eng:')) {
    const found = ENGINEERING_ICONS.find((item) => item.id === icon);
    const IconComp = found ? found.Component : FileText;
    return <IconComp className={`${sizeClasses} shrink-0 ${className}`} />;
  }

  const textClasses =
    size === 'sm'
      ? 'text-sm leading-none'
      : size === 'md'
      ? 'text-base leading-none'
      : size === 'lg'
      ? 'text-2xl leading-none'
      : 'text-4xl leading-none';

  return (
    <span className={`inline-flex items-center justify-center select-none shrink-0 ${textClasses} ${className}`}>
      {icon}
    </span>
  );
};
