import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Link2, Send } from 'lucide-react';
import type {
  DatabaseCellValue,
  DatabasePropertySchema,
  DatabaseViewConfig,
  NotionColorId,
} from '../../../../shared/types';
import { getTitleProperty } from '../../../database/databaseHelpers';
import {
  DatabaseCellEditor,
  type DatabaseEvalContext,
} from '../DatabaseCellEditor';

function buildInitialDraft(
  properties: DatabasePropertySchema[]
): Record<string, DatabaseCellValue> {
  const init: Record<string, DatabaseCellValue> = {};
  for (const prop of properties) {
    if (prop.type === 'rollup' || prop.type === 'formula') continue;
    if (prop.type === 'checkbox') init[prop.id] = false;
    else if (prop.type === 'multi_select' || prop.type === 'relation')
      init[prop.id] = [];
    else if (prop.type === 'number') init[prop.id] = null;
    else if (prop.type === 'status')
      init[prop.id] = prop.options?.[0]?.label ?? '';
    else init[prop.id] = '';
  }
  return init;
}

export const FormView: React.FC<{
  pageId?: string;
  pageTitle?: string;
  properties: DatabasePropertySchema[];
  view: DatabaseViewConfig;
  evalContext: DatabaseEvalContext;
  readOnly?: boolean;
  onUpdateView: (patch: Partial<DatabaseViewConfig>) => void;
  onAddPropertyOption: (
    propertyId: string,
    label: string,
    color: NotionColorId
  ) => void;
  onSubmitForm: (values: Record<string, DatabaseCellValue>) => void;
}> = ({
  pageId,
  pageTitle,
  properties,
  view,
  evalContext,
  readOnly = false,
  onUpdateView,
  onAddPropertyOption,
  onSubmitForm,
}) => {
  const titleProp = useMemo(() => getTitleProperty(properties), [properties]);

  const editableFields = useMemo(() => {
    const visibleSet = new Set(view.visiblePropertyIds);
    const ordered = [
      titleProp,
      ...properties.filter(
        (p) =>
          p.id !== titleProp.id &&
          p.type !== 'rollup' &&
          p.type !== 'formula' &&
          visibleSet.has(p.id)
      ),
    ];
    return ordered;
  }, [properties, titleProp, view.visiblePropertyIds]);

  const [draft, setDraft] = useState<Record<string, DatabaseCellValue>>(() =>
    buildInitialDraft(properties)
  );
  const [submittedCount, setSubmittedCount] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyFormLink = async () => {
    try {
      const url = new URL(window.location.href);
      if (pageId) url.searchParams.set('page', pageId);
      url.searchParams.set('view', view.id);
      await navigator.clipboard.writeText(url.toString());
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard permission failure
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    onSubmitForm(draft);
    setSubmittedCount((c) => c + 1);
    setDraft(buildInitialDraft(properties));
  };

  return (
    <div data-form-view="true" className="py-4">
      <div className="max-w-xl mx-auto rounded-2xl border border-borderSubtle bg-canvas shadow-sm overflow-hidden">
        {/* Top Accent Banner */}
        <div className="h-2 bg-accent/80" />

        <div className="p-6 sm:p-8 space-y-6">
          {/* Header & Share Link */}
          <div className="space-y-2 border-b border-borderSubtle pb-4">
            <div className="flex items-start justify-between gap-3">
              <input
                type="text"
                aria-label="Form title"
                readOnly={readOnly}
                value={
                  view.formTitle ??
                  `${pageTitle?.trim() || 'Untitled Database'} Form`
                }
                onChange={(e) => onUpdateView({ formTitle: e.target.value })}
                className="flex-1 bg-transparent text-xl font-bold text-textPrimary focus:outline-none"
              />
              {pageId && (
                <button
                  type="button"
                  onClick={() => void handleCopyFormLink()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-borderSubtle bg-elevated/50 hover:bg-hover text-xs text-textSecondary hover:text-textPrimary transition shrink-0"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[var(--notion-text-green)]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Copy form link</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <input
              type="text"
              aria-label="Form description"
              readOnly={readOnly}
              value={
                view.formDescription ??
                'Submit an entry directly into this database.'
              }
              onChange={(e) =>
                onUpdateView({ formDescription: e.target.value })
              }
              className="w-full bg-transparent text-xs text-textSecondary focus:outline-none"
            />
          </div>

          {submittedCount > 0 && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg border border-borderSubtle bg-elevated/60 text-xs text-textPrimary"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[var(--notion-text-green)] shrink-0" />
                <span>
                  Response submitted — row added to database ({submittedCount}{' '}
                  submitted)
                </span>
              </div>
            </div>
          )}

          {/* Entry Fields */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {editableFields.map((prop) => {
              const inputId = `form_field_${view.id}_${prop.id}`;
              const val = draft[prop.id] ?? null;

              return (
                <div key={prop.id} className="space-y-1.5">
                  <label
                    htmlFor={inputId}
                    className="block text-xs font-medium text-textPrimary"
                  >
                    {prop.name}
                    {prop.id === titleProp.id && (
                      <span className="text-[var(--notion-text-red)] ml-0.5">
                        *
                      </span>
                    )}
                  </label>

                  {prop.type === 'title' || prop.type === 'text' ? (
                    <input
                      id={inputId}
                      type="text"
                      required={prop.id === titleProp.id}
                      disabled={readOnly}
                      value={typeof val === 'string' ? val : ''}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          [prop.id]: e.target.value,
                        }))
                      }
                      placeholder={
                        prop.type === 'title'
                          ? `Enter ${prop.name.toLowerCase()}...`
                          : 'Your answer...'
                      }
                      className="w-full px-3 py-2 rounded-lg bg-elevated/40 border border-borderSubtle text-xs text-textPrimary placeholder:text-textMuted focus:outline-none focus:border-accent"
                    />
                  ) : prop.type === 'number' ? (
                    <input
                      id={inputId}
                      type="number"
                      disabled={readOnly}
                      value={val === null || val === undefined ? '' : String(val)}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          [prop.id]:
                            e.target.value === '' ? null : Number(e.target.value),
                        }))
                      }
                      placeholder="0"
                      className="w-full px-3 py-2 rounded-lg bg-elevated/40 border border-borderSubtle text-xs font-mono text-textPrimary placeholder:text-textMuted focus:outline-none focus:border-accent"
                    />
                  ) : prop.type === 'date' ? (
                    <input
                      id={inputId}
                      type="date"
                      disabled={readOnly}
                      value={typeof val === 'string' ? val : ''}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          [prop.id]: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-elevated/40 border border-borderSubtle text-xs text-textPrimary focus:outline-none focus:border-accent"
                    />
                  ) : prop.type === 'url' ? (
                    <input
                      id={inputId}
                      type="url"
                      disabled={readOnly}
                      value={typeof val === 'string' ? val : ''}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          [prop.id]: e.target.value,
                        }))
                      }
                      placeholder="https://..."
                      className="w-full px-3 py-2 rounded-lg bg-elevated/40 border border-borderSubtle text-xs text-textPrimary placeholder:text-textMuted focus:outline-none focus:border-accent"
                    />
                  ) : (
                    <div className="px-3 py-2 rounded-lg bg-elevated/40 border border-borderSubtle">
                      <DatabaseCellEditor
                        property={prop}
                        value={val}
                        evalContext={evalContext}
                        onChange={(nextVal) =>
                          setDraft((prev) => ({ ...prev, [prop.id]: nextVal }))
                        }
                        onAddOption={(label, color) =>
                          onAddPropertyOption(prop.id, label, color)
                        }
                      />
                    </div>
                  )}
                </div>
              );
            })}

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="submit"
                disabled={readOnly}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-white text-xs font-medium hover:opacity-90 disabled:opacity-50 transition"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Submit</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
