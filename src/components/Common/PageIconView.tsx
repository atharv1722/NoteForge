import React from 'react';
import {
  Activity,
  AlertTriangle,
  Atom,
  Binary,
  Bookmark,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  Circle,
  CircuitBoard,
  Clock,
  Code2,
  Compass,
  Cpu,
  Database,
  FileText,
  Flag,
  FlaskConical,
  Folder,
  FunctionSquare,
  GitBranch,
  Globe,
  Grid3X3,
  Heart,
  Key,
  Layers,
  Lightbulb,
  Lock,
  Music,
  Network,
  Palette,
  Rocket,
  Shield,
  Square,
  Star,
  Target,
  Terminal,
  Wrench,
  Zap,
} from 'lucide-react';
import type { NotionColorId } from '../../../shared/types';
import { NOTION_COLOR_TOKENS } from '../../theme/themeEngine';

export interface EngineeringIconDef {
  id: string;
  label: string;
  keywords: string[];
  Component: React.FC<{ className?: string; style?: React.CSSProperties }>;
}

export const ENGINEERING_ICONS: EngineeringIconDef[] = [
  { id: 'eng:circle', label: 'Circle', keywords: ['circle', 'dot', 'round', 'status'], Component: Circle },
  { id: 'eng:square', label: 'Square', keywords: ['square', 'box', 'block'], Component: Square },
  { id: 'eng:star', label: 'Star', keywords: ['star', 'favorite', 'important'], Component: Star },
  { id: 'eng:heart', label: 'Heart', keywords: ['heart', 'love', 'health'], Component: Heart },
  { id: 'eng:bookmark', label: 'Bookmark', keywords: ['bookmark', 'save', 'tag'], Component: Bookmark },
  { id: 'eng:folder', label: 'Folder', keywords: ['folder', 'directory', 'group'], Component: Folder },
  { id: 'eng:book', label: 'Book', keywords: ['lecture', 'book', 'course', 'reading', 'docs'], Component: BookOpen },
  { id: 'eng:file', label: 'Document', keywords: ['document', 'note', 'page', 'file'], Component: FileText },
  { id: 'eng:code', label: 'Code', keywords: ['code', 'programming', 'software', 'dev'], Component: Code2 },
  { id: 'eng:terminal', label: 'Terminal', keywords: ['terminal', 'bash', 'shell', 'cli'], Component: Terminal },
  { id: 'eng:cpu', label: 'CPU / Chip', keywords: ['cpu', 'esp32', 'iot', 'embedded', 'chip', 'hardware'], Component: Cpu },
  { id: 'eng:circuit', label: 'Circuit Board', keywords: ['circuit', 'pcb', 'hardware', 'ee', 'electronics'], Component: CircuitBoard },
  { id: 'eng:binary', label: 'Binary', keywords: ['binary', 'data', 'bits', 'c', 'low-level'], Component: Binary },
  { id: 'eng:matrix', label: 'Matrix / Grid', keywords: ['matrix', 'matlab', 'grid', 'table', 'linear'], Component: Grid3X3 },
  { id: 'eng:function', label: 'Math Function', keywords: ['math', 'function', 'calculus', 'fx', 'formula'], Component: FunctionSquare },
  { id: 'eng:waveform', label: 'Waveform / Signal', keywords: ['signal', 'dsp', 'wave', 'frequency', 'chart'], Component: Activity },
  { id: 'eng:network', label: 'Network', keywords: ['network', 'mqtt', 'tcp', 'wireless', 'iot'], Component: Network },
  { id: 'eng:database', label: 'Database', keywords: ['sql', 'database', 'storage', 'disk', 'data'], Component: Database },
  { id: 'eng:git', label: 'Branch / Graph', keywords: ['tree', 'graph', 'git', 'branch', 'algorithm'], Component: GitBranch },
  { id: 'eng:atom', label: 'Atom / Physics', keywords: ['physics', 'atom', 'quantum', 'science'], Component: Atom },
  { id: 'eng:flask', label: 'Lab / Experiment', keywords: ['lab', 'experiment', 'chemistry', 'test'], Component: FlaskConical },
  { id: 'eng:compass', label: 'Compass / CAD', keywords: ['geometry', 'cad', 'draft', 'design', 'explore'], Component: Compass },
  { id: 'eng:layers', label: 'Layers / Stack', keywords: ['stack', 'osi', 'layers', 'architecture'], Component: Layers },
  { id: 'eng:bulb', label: 'Idea / Tip', keywords: ['idea', 'lightbulb', 'tip', 'insight'], Component: Lightbulb },
  { id: 'eng:target', label: 'Target / Goal', keywords: ['target', 'goal', 'milestone', 'exam'], Component: Target },
  { id: 'eng:flag', label: 'Flag', keywords: ['flag', 'marker', 'priority'], Component: Flag },
  { id: 'eng:calendar', label: 'Calendar', keywords: ['calendar', 'date', 'schedule', 'plan'], Component: Calendar },
  { id: 'eng:clock', label: 'Clock / Time', keywords: ['clock', 'time', 'timer', 'deadline'], Component: Clock },
  { id: 'eng:check', label: 'Check / Done', keywords: ['check', 'done', 'complete', 'verified'], Component: CheckCircle2 },
  { id: 'eng:alert', label: 'Warning', keywords: ['warning', 'alert', 'caution', 'bug'], Component: AlertTriangle },
  { id: 'eng:shield', label: 'Shield / Security', keywords: ['shield', 'security', 'auth', 'protect'], Component: Shield },
  { id: 'eng:lock', label: 'Lock', keywords: ['lock', 'private', 'crypto', 'tls'], Component: Lock },
  { id: 'eng:key', label: 'Key', keywords: ['key', 'password', 'token', 'access'], Component: Key },
  { id: 'eng:globe', label: 'Globe / Web', keywords: ['globe', 'web', 'internet', 'http'], Component: Globe },
  { id: 'eng:rocket', label: 'Rocket / Launch', keywords: ['rocket', 'launch', 'project', 'ship'], Component: Rocket },
  { id: 'eng:wrench', label: 'Tools / Wrench', keywords: ['wrench', 'tools', 'fix', 'build', 'config'], Component: Wrench },
  { id: 'eng:palette', label: 'Design / Palette', keywords: ['palette', 'design', 'color', 'theme', 'art'], Component: Palette },
  { id: 'eng:zap', label: 'Energy / Zap', keywords: ['zap', 'lightning', 'power', 'fast', 'voltage'], Component: Zap },
  { id: 'eng:music', label: 'Audio / Music', keywords: ['music', 'audio', 'sound', 'media'], Component: Music },
  { id: 'eng:camera', label: 'Camera / Media', keywords: ['camera', 'photo', 'image', 'video'], Component: Camera },
];

const VALID_COLOR_IDS = new Set<string>(NOTION_COLOR_TOKENS.map((t) => t.id));

export function parseIconSpec(raw: string): {
  kind: 'empty' | 'emoji' | 'lucide';
  baseId: string;
  colorId: NotionColorId;
} {
  if (!raw) return { kind: 'empty', baseId: '', colorId: 'default' };
  if (raw.startsWith('eng:')) {
    const parts = raw.split(':');
    const baseId = `eng:${parts[1] || 'file'}`;
    const rawColor = parts[2] || 'default';
    const colorId: NotionColorId = VALID_COLOR_IDS.has(rawColor)
      ? (rawColor as NotionColorId)
      : 'default';
    return { kind: 'lucide', baseId, colorId };
  }
  return { kind: 'emoji', baseId: raw, colorId: 'default' };
}

export function formatIconSpec(baseId: string, colorId: NotionColorId): string {
  if (!colorId || colorId === 'default') return baseId;
  return `${baseId}:${colorId}`;
}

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

  const parsed = parseIconSpec(icon);

  if (parsed.kind === 'empty') {
    return <FileText className={`${sizeClasses} shrink-0 ${className}`} />;
  }

  if (parsed.kind === 'lucide') {
    const found = ENGINEERING_ICONS.find((item) => item.id === parsed.baseId);
    const IconComp = found ? found.Component : FileText;
    const colorStyle =
      parsed.colorId !== 'default'
        ? { color: `var(--notion-text-${parsed.colorId})` }
        : undefined;
    return (
      <IconComp
        style={colorStyle}
        className={`${sizeClasses} shrink-0 ${colorStyle ? '' : className}`}
      />
    );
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
    <span
      className={`inline-flex items-center justify-center select-none shrink-0 ${textClasses} ${className}`}
    >
      {parsed.baseId}
    </span>
  );
};
