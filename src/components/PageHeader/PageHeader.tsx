import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BadgeCheck,
  ImagePlus,
  Loader2,
  MoveVertical,
  SlidersHorizontal,
  SmilePlus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  COVER_PRESETS,
  DEFAULT_PAGE_PREFERENCES,
  resolveCoverGradientCss,
  type PageCover,
  type PagePreferences,
} from '../../../shared/types';
import { storage, useResolvedAssetUrl } from '../../storage';
import { getPageFontClass } from '../../theme/themeEngine';
import { PageIconView } from '../Common/PageIconView';
import { IconPickerPopover } from '../Common/IconPickerPopover';

export const PageHeader: React.FC<{
  title: string;
  icon: string;
  cover: PageCover;
  prefs?: PagePreferences;
  isPrintMode?: boolean;
  onChangeTitle: (newTitle: string) => void;
  onChangeIcon: (newIcon: string) => void;
  onChangeCover: (newCover: PageCover) => void;
  onEnterToEditor?: () => void;
}> = ({
  title,
  icon,
  cover,
  prefs = DEFAULT_PAGE_PREFERENCES,
  isPrintMode = false,
  onChangeTitle,
  onChangeIcon,
  onChangeCover,
  onEnterToEditor,
}) => {
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [coverMenuPos, setCoverMenuPos] = useState<{ top: number; left: number } | null>(null);
  const [repositioning, setRepositioning] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  const titleRef = useRef<HTMLTextAreaElement>(null);
  const coverBtnRef = useRef<HTMLButtonElement>(null);
  const coverMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);

  const hasCover = cover.type !== 'none' && Boolean(cover.value);
  const hasIcon = Boolean(icon);
  const isLocked = Boolean(prefs.locked) && !isPrintMode;
  const resolvedCoverImageUrl = useResolvedAssetUrl(
    cover.type === 'image' ? cover.value : ''
  );
  const focalY = Number.isFinite(cover.focalY) ? cover.focalY : 50;

  const fontClass = getPageFontClass(prefs.font);
  const columnWidthClass = isPrintMode
    ? 'max-w-4xl mx-auto px-6 sm:px-14'
    : prefs.fullWidth
    ? 'max-w-full px-10 sm:px-20'
    : 'max-w-[720px] mx-auto px-6 sm:px-12';

  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [title, prefs.smallText, prefs.fullWidth]);

  useEffect(() => {
    if (!coverPickerOpen) return;
    const updatePos = () => {
      const btn = coverBtnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const menuWidth = 288;
      const menuHeight = 290;
      const left = Math.max(
        12,
        Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12)
      );
      const top =
        window.innerHeight - rect.bottom < menuHeight && rect.top > menuHeight
          ? Math.max(12, rect.top - menuHeight - 6)
          : rect.bottom + 6;
      setCoverMenuPos({ top, left });
    };
    updatePos();

    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        coverMenuRef.current &&
        !coverMenuRef.current.contains(target) &&
        !(coverBtnRef.current && coverBtnRef.current.contains(target))
      ) {
        setCoverPickerOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCoverPickerOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [coverPickerOpen]);

  const handleUploadCustomCover = async (file: File) => {
    setUploadingCover(true);
    try {
      const uploaded = await storage.uploadAsset(file);
      onChangeCover({
        type: 'image',
        value: uploaded.url,
        focalY: 50,
      });
      setCoverPickerOpen(false);
    } catch (err) {
      console.error('Cover upload failed:', err);
    } finally {
      setUploadingCover(false);
    }
  };

  const handleBannerDrag = (e: React.MouseEvent) => {
    if (!repositioning || isPrintMode || isLocked || !bannerRef.current) return;
    e.preventDefault();
    const startY = e.clientY;
    const startFocal = focalY;
    const height = bannerRef.current.getBoundingClientRect().height || 200;

    const onMove = (ev: MouseEvent) => {
      const deltaY = ev.clientY - startY;
      const deltaPct = (deltaY / height) * 100;
      const next = Math.round(
        Math.min(100, Math.max(0, startFocal - deltaPct))
      );
      onChangeCover({ ...cover, focalY: next });
    };

    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  const gradientPresets = COVER_PRESETS.filter((p) => p.kind === 'gradient');
  const solidPresets = COVER_PRESETS.filter((p) => p.kind === 'solid');

  return (
    <div className={`w-full ${fontClass}`}>
      {/* Matte Cover Banner */}
      {hasCover && (
        <div
          ref={bannerRef}
          onMouseDown={handleBannerDrag}
          className={`group/cover relative z-0 w-full overflow-hidden border-b border-borderSubtle select-none ${
            isPrintMode ? 'h-36 mb-2' : 'h-48 sm:h-56'
          } ${repositioning ? 'cursor-ns-resize' : ''}`}
          style={
            cover.type === 'gradient' || cover.type === 'solid'
              ? {
                  background: resolveCoverGradientCss(cover.value),
                  backgroundPosition: `50% ${focalY}%`,
                }
              : undefined
          }
        >
          {cover.type === 'image' && (resolvedCoverImageUrl || cover.value) && (
            <img
              src={resolvedCoverImageUrl || cover.value}
              alt="Page cover"
              style={{ objectPosition: `50% ${focalY}%` }}
              className="w-full h-full object-cover pointer-events-none"
            />
          )}

          {!isPrintMode && !isLocked && (
            <div className="no-print absolute inset-0 pointer-events-none">
              <div className={`${columnWidthClass} h-full relative`}>
                <div
                  className={`pointer-events-auto absolute bottom-2.5 right-6 sm:right-12 flex items-center gap-1 transition-opacity ${
                    coverPickerOpen || repositioning
                      ? 'opacity-100'
                      : 'opacity-0 group-hover/cover:opacity-100'
                  }`}
                >
                  <div className="relative">
                    <button
                      ref={coverBtnRef}
                      type="button"
                      onClick={() => {
                        setRepositioning(false);
                        setCoverPickerOpen((prev) => !prev);
                      }}
                      className="px-2.5 py-1 rounded-md notion-popover text-xs text-textSecondary hover:text-textPrimary transition"
                    >
                      Change cover
                    </button>

                    {coverPickerOpen &&
                      coverMenuPos &&
                      createPortal(
                        <div
                          ref={coverMenuRef}
                          style={{
                            position: 'fixed',
                            top: coverMenuPos.top,
                            left: coverMenuPos.left,
                            zIndex: 9999,
                          }}
                          className="no-print w-72 rounded-xl notion-popover p-3 text-textPrimary"
                        >
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[11px] font-medium text-textSecondary">
                            Gradients
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onChangeCover({
                                type: 'none',
                                value: '',
                                focalY: 50,
                              });
                              setCoverPickerOpen(false);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] text-textSecondary hover:text-textPrimary"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-4 gap-1.5 mb-3">
                          {gradientPresets.map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              title={preset.name}
                              onClick={() => {
                                onChangeCover({
                                  type: 'gradient',
                                  value: preset.id,
                                  focalY: 50,
                                });
                              }}
                              className={`h-9 rounded-md border transition ${
                                cover.value === preset.id
                                  ? 'border-accent ring-1 ring-accent'
                                  : 'border-borderSubtle hover:border-borderStrong'
                              }`}
                              style={{ background: preset.css }}
                            />
                          ))}
                        </div>

                        <div className="text-[11px] font-medium text-textSecondary mb-1.5">
                          Solid colors
                        </div>
                        <div className="grid grid-cols-4 gap-1.5 mb-3">
                          {solidPresets.map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              title={preset.name}
                              onClick={() => {
                                onChangeCover({
                                  type: 'solid',
                                  value: preset.id,
                                  focalY: 50,
                                });
                              }}
                              className={`h-7 rounded-md border transition ${
                                cover.value === preset.id
                                  ? 'border-accent ring-1 ring-accent'
                                  : 'border-borderSubtle hover:border-borderStrong'
                              }`}
                              style={{ background: preset.css }}
                            />
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={uploadingCover}
                          className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md bg-hover hover:bg-active border border-borderSubtle text-xs text-textPrimary transition"
                        >
                          {uploadingCover ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5 text-textSecondary" />
                          )}
                          <span>
                            {uploadingCover ? 'Uploading...' : 'Upload image'}
                          </span>
                        </button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadCustomCover(f);
                            e.target.value = '';
                          }}
                        />
                        </div>,
                        document.body
                      )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setCoverPickerOpen(false);
                      setRepositioning((prev) => !prev);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs transition ${
                      repositioning
                        ? 'bg-accent text-white'
                        : 'notion-popover text-textSecondary hover:text-textPrimary'
                    }`}
                  >
                    <MoveVertical className="w-3 h-3" />
                    <span>{repositioning ? 'Save position' : 'Reposition'}</span>
                  </button>
                </div>

                {repositioning && (
                  <div
                    onMouseDown={(e) => e.stopPropagation()}
                    className="pointer-events-auto absolute top-2.5 right-6 sm:right-12 flex items-center gap-2 px-3 py-1.5 rounded-lg notion-popover text-xs text-textPrimary"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-textMuted" />
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={focalY}
                      onChange={(e) =>
                        onChangeCover({
                          ...cover,
                          focalY: Number(e.target.value),
                        })
                      }
                      className="w-24 accent-[#2383E2] cursor-pointer"
                    />
                    <span className="font-mono text-[11px] text-textSecondary w-8 text-right">
                      {focalY}%
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Icon Badge + Ghost Hover Controls + Verified Indicator + H1 Title */}
      <div
        className={`${columnWidthClass} ${
          isPrintMode ? 'pt-3 pb-4' : hasCover ? 'pb-4' : 'pt-12 pb-4'
        }`}
      >
        <div className="group/header relative z-10">
          {/* Page Icon when explicitly set — floats cleanly over bottom-left edge of cover like Notion */}
          {hasIcon && (
            <div className="relative inline-block">
              <button
                type="button"
                disabled={isPrintMode || isLocked}
                onClick={() => {
                  if (!isPrintMode && !isLocked) {
                    setIconPickerOpen((prev) => !prev);
                  }
                }}
                title={isPrintMode || isLocked ? undefined : 'Change icon'}
                className={`flex items-center justify-center bg-transparent border-0 ring-0 shadow-none p-0 transition ${
                  hasCover && !isPrintMode
                    ? '-mt-10 mb-2.5'
                    : hasCover && isPrintMode
                    ? '-mt-8 mb-2'
                    : 'mb-2'
                } ${
                  isPrintMode || isLocked
                    ? 'cursor-default'
                    : 'hover:opacity-85 cursor-pointer'
                }`}
              >
                <PageIconView
                  icon={icon}
                  size={isPrintMode ? 'lg' : 'xl'}
                  className="text-textPrimary"
                />
              </button>

              {iconPickerOpen && !isPrintMode && !isLocked && (
                <IconPickerPopover
                  currentIcon={icon}
                  onSelect={(next) => onChangeIcon(next)}
                  onRemove={() => onChangeIcon('')}
                  onClose={() => setIconPickerOpen(false)}
                />
              )}
            </div>
          )}

          {/* Hover-only subtle ghost links when icon and/or cover are unset */}
          {!isPrintMode && !isLocked && (!hasIcon || !hasCover) && (
            <div
              className={`no-print relative flex items-center gap-1 min-h-[26px] mb-1.5 text-xs text-textMuted transition-opacity ${
                iconPickerOpen && !hasIcon
                  ? 'opacity-100'
                  : !title.trim()
                  ? 'opacity-60 group-hover/header:opacity-100'
                  : 'opacity-0 group-hover/header:opacity-100'
              }`}
            >
              {!hasIcon && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIconPickerOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-hover hover:text-textSecondary transition"
                  >
                    <SmilePlus className="w-3.5 h-3.5" />
                    <span>Add icon</span>
                  </button>

                  {iconPickerOpen && (
                    <IconPickerPopover
                      currentIcon={icon}
                      onSelect={(next) => onChangeIcon(next)}
                      onClose={() => setIconPickerOpen(false)}
                    />
                  )}
                </div>
              )}

              {!hasCover && (
                <button
                  type="button"
                  onClick={() =>
                    onChangeCover({
                      type: 'gradient',
                      value: 'matte-graphite',
                      focalY: 50,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-hover hover:text-textSecondary transition"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Add cover</span>
                </button>
              )}
            </div>
          )}

          {/* Subtle Verified Badge + Date */}
          {prefs.verified && (
            <div className="mb-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-hover/80 border border-borderSubtle text-[11px] text-textSecondary">
              <BadgeCheck className="w-3.5 h-3.5 text-accent shrink-0" />
              <span>
                Verified
                {prefs.verifiedAt
                  ? ` • ${new Date(prefs.verifiedAt).toLocaleDateString()}`
                  : ''}
              </span>
            </div>
          )}

          {/* Clean Borderless Editable H1 Title */}
          {isPrintMode ? (
            <h1 className="text-3xl font-bold tracking-tight text-[#373530] m-0 leading-tight">
              {title?.trim() || 'Untitled'}
            </h1>
          ) : (
            <textarea
              ref={titleRef}
              rows={1}
              value={title}
              readOnly={isLocked}
              spellCheck={prefs.spellcheck !== false}
              onChange={(e) => onChangeTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onEnterToEditor?.();
                }
              }}
              placeholder="Untitled"
              className={`w-full block bg-transparent border-none outline-none resize-none overflow-hidden font-bold tracking-tight text-textPrimary placeholder:text-textSecondary/60 leading-tight ${
                prefs.smallText
                  ? 'text-2xl sm:text-3xl'
                  : 'text-3xl sm:text-[40px]'
              }`}
            />
          )}
        </div>
      </div>
    </div>
  );
};
