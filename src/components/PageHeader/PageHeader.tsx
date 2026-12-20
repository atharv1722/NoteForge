import React, { useEffect, useRef, useState } from 'react';
import {
  ImagePlus,
  Loader2,
  MoveVertical,
  Palette,
  SlidersHorizontal,
  SmilePlus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  COVER_GRADIENTS,
  resolveCoverGradientCss,
  type PageCover,
} from '../../../shared/types';
import { storage, useResolvedAssetUrl } from '../../storage';
import { PageIconView } from '../Common/PageIconView';
import { IconPickerPopover } from '../Common/IconPickerPopover';

export const PageHeader: React.FC<{
  title: string;
  icon: string;
  cover: PageCover;
  isPrintMode?: boolean;
  onChangeTitle: (newTitle: string) => void;
  onChangeIcon: (newIcon: string) => void;
  onChangeCover: (newCover: PageCover) => void;
  onEnterToEditor?: () => void;
}> = ({
  title,
  icon,
  cover,
  isPrintMode = false,
  onChangeTitle,
  onChangeIcon,
  onChangeCover,
  onEnterToEditor,
}) => {
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [repositioning, setRepositioning] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  const titleRef = useRef<HTMLTextAreaElement>(null);
  const coverMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);

  const hasCover = cover.type !== 'none' && Boolean(cover.value);
  const resolvedCoverImageUrl = useResolvedAssetUrl(
    cover.type === 'image' ? cover.value : ''
  );
  const focalY = Number.isFinite(cover.focalY) ? cover.focalY : 50;

  // Auto-resize borderless H1 textarea
  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [title]);

  useEffect(() => {
    if (!coverPickerOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (
        coverMenuRef.current &&
        !coverMenuRef.current.contains(e.target as Node)
      ) {
        setCoverPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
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
    if (!repositioning || isPrintMode || !bannerRef.current) return;
    e.preventDefault();
    const startY = e.clientY;
    const startFocal = focalY;
    const height = bannerRef.current.getBoundingClientRect().height || 200;

    const onMove = (ev: MouseEvent) => {
      const deltaY = ev.clientY - startY;
      const deltaPct = (deltaY / height) * 100;
      const next = Math.round(Math.min(100, Math.max(0, startFocal - deltaPct)));
      onChangeCover({ ...cover, focalY: next });
    };

    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  return (
    <div className="w-full">
      {/* Cover Banner */}
      {hasCover && (
        <div
          ref={bannerRef}
          onMouseDown={handleBannerDrag}
          className={`group/cover relative w-full overflow-hidden border-b border-borderSubtle select-none ${
            isPrintMode ? 'h-36 rounded-t-xl mb-2' : 'h-48 sm:h-56'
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

          {/* Cover Actions & Vertical Focal-Point Reposition Controls */}
          {!isPrintMode && (
            <div className="no-print absolute inset-0 pointer-events-none">
              <div className="max-w-4xl mx-auto h-full relative px-6 sm:px-14">
                <div
                  className={`pointer-events-auto absolute bottom-3 right-6 sm:right-14 flex items-center gap-1.5 transition-opacity ${
                    coverPickerOpen || repositioning
                      ? 'opacity-100'
                      : 'opacity-0 group-hover/cover:opacity-100'
                  }`}
                >
                  <div className="relative" ref={coverMenuRef}>
                    <button
                      type="button"
                      onClick={() => {
                        setRepositioning(false);
                        setCoverPickerOpen((prev) => !prev);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0A0C10]/80 hover:bg-[#0A0C10] text-white text-xs font-medium backdrop-blur border border-white/15 shadow-lg transition"
                    >
                      <Palette className="w-3.5 h-3.5" />
                      <span>Change cover</span>
                    </button>

                    {coverPickerOpen && (
                      <div className="absolute right-0 top-full mt-2 z-50 w-80 rounded-xl bg-elevated border border-borderStrong shadow-2xl p-3 text-textPrimary">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-semibold">
                            Tech & OLED Gradients
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onChangeCover({ type: 'none', value: '', focalY: 50 });
                              setCoverPickerOpen(false);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] text-rose-400 hover:underline"
                          >
                            <Trash2 className="w-3 h-3" />
                            Remove
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2 mb-3">
                          {COVER_GRADIENTS.map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                onChangeCover({
                                  type: 'gradient',
                                  value: preset.id,
                                  focalY: 50,
                                });
                              }}
                              className={`group/item relative h-12 rounded-lg overflow-hidden border transition text-left p-2 flex items-end ${
                                cover.type === 'gradient' &&
                                cover.value === preset.id
                                  ? 'border-accent ring-2 ring-accent/40'
                                  : 'border-white/10 hover:border-white/30'
                              }`}
                              style={{ background: preset.css }}
                            >
                              <span className="text-[10px] font-medium text-white/90 drop-shadow">
                                {preset.name}
                              </span>
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={uploadingCover}
                          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-hover hover:bg-borderSubtle border border-borderSubtle text-xs font-medium transition"
                        >
                          {uploadingCover ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                          ) : (
                            <Upload className="w-3.5 h-3.5 text-accent" />
                          )}
                          <span>
                            {uploadingCover
                              ? 'Uploading banner...'
                              : 'Upload Custom Local Image'}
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
                          }}
                        />
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setCoverPickerOpen(false);
                      setRepositioning((prev) => !prev);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium backdrop-blur border shadow-lg transition ${
                      repositioning
                        ? 'bg-accent text-white border-accent'
                        : 'bg-[#0A0C10]/80 hover:bg-[#0A0C10] text-white border-white/15'
                    }`}
                  >
                    <MoveVertical className="w-3.5 h-3.5" />
                    <span>{repositioning ? 'Done' : 'Reposition'}</span>
                  </button>
                </div>

                {/* Interactive Vertical Focal-Point Slider */}
                {repositioning && (
                  <div
                    onMouseDown={(e) => e.stopPropagation()}
                    className="pointer-events-auto absolute top-3 right-6 sm:right-14 flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#0A0C10]/90 backdrop-blur border border-white/20 text-white text-xs shadow-xl"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-accent" />
                    <span className="text-[11px] text-slate-300">
                      Focal Y:
                    </span>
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
                      className="w-28 accent-blue-500 cursor-pointer"
                    />
                    <span className="font-mono text-[11px] w-8 text-right">
                      {focalY}%
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Icon Badge + H1 Page Title */}
      <div
        className={`max-w-4xl mx-auto px-6 sm:px-14 ${
          isPrintMode ? 'pt-3 pb-4' : hasCover ? 'pb-5' : 'pt-10 pb-5'
        }`}
      >
        <div className="group/header relative">
          {/* Overlapping Page Icon Badge */}
          <div className="relative inline-block">
            <button
              type="button"
              disabled={isPrintMode}
              onClick={() => {
                if (!isPrintMode) setIconPickerOpen((prev) => !prev);
              }}
              title={isPrintMode ? undefined : 'Change page icon'}
              className={`flex items-center justify-center rounded-2xl border transition shadow-md ${
                hasCover && !isPrintMode ? '-mt-9 mb-3' : 'mb-3'
              } ${
                isPrintMode
                  ? 'w-12 h-12 bg-gray-100 border-gray-300 text-gray-900'
                  : 'w-16 h-16 bg-elevated border-borderStrong hover:border-accent text-accent'
              }`}
            >
              <PageIconView icon={icon} size={isPrintMode ? 'lg' : 'xl'} />
            </button>

            {iconPickerOpen && !isPrintMode && (
              <IconPickerPopover
                currentIcon={icon}
                onSelect={(next) => onChangeIcon(next)}
                onClose={() => setIconPickerOpen(false)}
              />
            )}
          </div>

          {/* Hover Quick Actions when no cover is set */}
          {!hasCover && !isPrintMode && (
            <div className="no-print opacity-0 group-hover/header:opacity-100 transition-opacity flex items-center gap-2 mb-2 text-xs text-textMuted">
              <button
                type="button"
                onClick={() =>
                  onChangeCover({
                    type: 'gradient',
                    value: 'cyber-blueprint',
                    focalY: 50,
                  })
                }
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-hover hover:text-textPrimary transition"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Add cover</span>
              </button>
              <button
                type="button"
                onClick={() => setIconPickerOpen(true)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-hover hover:text-textPrimary transition"
              >
                <SmilePlus className="w-3.5 h-3.5" />
                <span>Change icon</span>
              </button>
            </div>
          )}

          {/* Editable H1 Title */}
          {isPrintMode ? (
            <h1 className="text-3xl font-bold tracking-tight text-[#111827] m-0 leading-tight">
              {title || 'Untitled'}
            </h1>
          ) : (
            <textarea
              ref={titleRef}
              rows={1}
              value={title}
              onChange={(e) => onChangeTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onEnterToEditor?.();
                }
              }}
              placeholder="Untitled"
              className="w-full bg-transparent border-none outline-none resize-none overflow-hidden text-3xl sm:text-4xl font-bold tracking-tight text-textPrimary placeholder:text-textMuted/40 leading-tight"
            />
          )}
        </div>
      </div>
    </div>
  );
};
