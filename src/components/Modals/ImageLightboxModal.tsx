import React, { useEffect, useState } from 'react';
import { RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

export const ImageLightboxModal: React.FC<{
  src: string | null;
  caption?: string;
  onClose: () => void;
}> = ({ src, caption, onClose }) => {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    setScale(1);
  }, [src]);

  useEffect(() => {
    if (!src) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === '+' || e.key === '=') {
        setScale((s) => Math.min(2.5, Number((s + 0.25).toFixed(2))));
      }
      if (e.key === '-') {
        setScale((s) => Math.max(0.5, Number((s - 0.25).toFixed(2))));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [src, onClose]);

  if (!src) return null;

  return (
    <div
      onClick={onClose}
      className="no-print fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-6 select-none"
    >
      {/* Top Toolbar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed top-4 right-5 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#171B24] border border-[#2F374A] text-white shadow-2xl z-10"
      >
        <button
          type="button"
          onClick={() =>
            setScale((s) => Math.max(0.5, Number((s - 0.25).toFixed(2))))
          }
          title="Zoom Out (-)"
          className="p-1.5 rounded-lg hover:bg-white/10 transition"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <span className="font-mono text-xs w-12 text-center">
          {Math.round(scale * 100)}%
        </span>
        <button
          type="button"
          onClick={() =>
            setScale((s) => Math.min(2.5, Number((s + 0.25).toFixed(2))))
          }
          title="Zoom In (+)"
          className="p-1.5 rounded-lg hover:bg-white/10 transition"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setScale(1)}
          title="Reset Zoom"
          className="p-1.5 rounded-lg hover:bg-white/10 transition"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        <span className="w-px h-4 bg-white/20 mx-0.5" />
        <button
          type="button"
          onClick={onClose}
          title="Close (Esc)"
          className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400 transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Image Viewport */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-[92vw] max-h-[82vh] overflow-auto flex items-center justify-center"
      >
        <img
          src={src}
          alt={caption || 'Zoomed diagram'}
          style={{
            transform: `scale(${scale})`,
            transformOrigin: 'center center',
          }}
          className="max-w-full max-h-[78vh] object-contain transition-transform duration-150 rounded-lg"
        />
      </div>

      {caption && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-4 px-4 py-1.5 rounded-full bg-[#171B24]/90 border border-white/10 text-xs text-slate-200 max-w-2xl text-center"
        >
          {caption}
        </div>
      )}
    </div>
  );
};
