import React, { useEffect } from 'react';
import { LayoutTemplate, Trash2, X } from 'lucide-react';
import type { PageTemplate } from '../../../shared/types';
import { BUILT_IN_TEMPLATES } from '../../templates/builtInTemplates';
import { PageIconView } from '../Common/PageIconView';

export const TemplatesModal: React.FC<{
  open: boolean;
  customTemplates: PageTemplate[];
  onUseTemplate: (template: PageTemplate) => void;
  onDeleteTemplate: (templateId: string) => void;
  onClose: () => void;
}> = ({ open, customTemplates, onUseTemplate, onDeleteTemplate, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const renderCard = (tpl: PageTemplate) => (
    <div
      key={tpl.id}
      className="group relative rounded-xl border border-borderSubtle bg-elevated/50 hover:bg-hover/60 hover:border-borderStrong p-3.5 flex flex-col justify-between gap-3 transition"
    >
      <div className="space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <PageIconView icon={tpl.icon} size="md" className="text-textPrimary" />
            <h3 className="text-xs font-semibold text-textPrimary truncate">
              {tpl.name}
            </h3>
          </div>
          {!tpl.isBuiltIn && (
            <button
              type="button"
              title="Delete custom template"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteTemplate(tpl.id);
              }}
              className="opacity-0 group-hover:opacity-100 p-1 rounded text-textMuted hover:text-[var(--notion-text-red)] hover:bg-hover transition shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <p className="text-[11px] text-textSecondary leading-relaxed line-clamp-2">
          {tpl.description || 'Custom saved page template.'}
        </p>
      </div>

      <button
        type="button"
        onClick={() => {
          onUseTemplate(tpl);
          onClose();
        }}
        className="w-full py-1.5 rounded-md bg-canvas hover:bg-accent hover:text-white border border-borderSubtle text-xs font-medium text-textPrimary transition"
      >
        Use template
      </button>
    </div>
  );

  return (
    <div
      onClick={onClose}
      className="no-print fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[82vh] rounded-xl notion-popover overflow-hidden flex flex-col text-textPrimary"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-borderSubtle bg-sidebar shrink-0">
          <div className="flex items-center gap-2">
            <LayoutTemplate className="w-4 h-4 text-textMuted" />
            <div>
              <h2 className="text-sm font-semibold">Templates</h2>
              <p className="text-[11px] text-textSecondary">
                Start a new page from a built-in layout or your saved templates
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-hover text-textMuted hover:text-textPrimary transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 bg-canvas space-y-5">
          {customTemplates.length > 0 && (
            <section className="space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-textMuted">
                Your Templates ({customTemplates.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {customTemplates.map(renderCard)}
              </div>
            </section>
          )}

          <section className="space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-textMuted">
              Built-in Templates
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {BUILT_IN_TEMPLATES.map(renderCard)}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
