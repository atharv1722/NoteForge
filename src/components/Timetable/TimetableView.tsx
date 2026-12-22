import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Clock,
  MapPin,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type {
  NotionColorId,
  SubjectAttendance,
  TimetableData,
  TimetableDay,
  TimetableSlot,
  TreeNodeMeta,
} from '../../../shared/types';

export const TIMETABLE_DAYS: TimetableDay[] = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
];

const START_HOUR = 8; // 08:00
const END_HOUR = 20;  // 20:00
const HOUR_HEIGHT = 58; // px per hour

const COLOR_SWATCHES: NotionColorId[] = [
  'blue',
  'green',
  'purple',
  'orange',
  'yellow',
  'pink',
  'red',
  'brown',
  'gray',
  'default',
];

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return START_HOUR * 60;
  return h * 60 + m;
}

export function formatHourLabel(hour: number): string {
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12} ${suffix}`;
}

export function getTodayTimetableDay(now: Date = new Date()): TimetableDay | null {
  const dow = now.getDay(); // 0=Sun, 1=Mon..6=Sat
  if (dow === 0) return null;
  return TIMETABLE_DAYS[dow - 1] ?? null;
}

export function computeAttendanceStats(rec?: SubjectAttendance): {
  present: number;
  absent: number;
  cancelled: number;
  totalHeld: number;
  percent: number | null;
  tone: 'green' | 'yellow' | 'red' | 'gray';
} {
  const present = rec?.present ?? 0;
  const absent = rec?.absent ?? 0;
  const cancelled = rec?.cancelled ?? 0;
  const totalHeld = present + absent;
  if (totalHeld === 0) {
    return { present, absent, cancelled, totalHeld, percent: null, tone: 'gray' };
  }
  const percent = Math.round((present / totalHeld) * 100);
  const tone = percent >= 75 ? 'green' : percent >= 60 ? 'yellow' : 'red';
  return { present, absent, cancelled, totalHeld, percent, tone };
}

function makeSlotId(): string {
  return `cls_${Date.now().toString(36)}_${Math.random().toString(16).slice(2, 6)}`;
}

export function normalizeTimetableData(raw?: TimetableData | null): TimetableData {
  return {
    slots: Array.isArray(raw?.slots) ? raw!.slots : [],
    attendance: raw?.attendance ? { ...raw.attendance } : {},
  };
}

interface SlotDraft {
  id: string | null;
  subject: string;
  room: string;
  teacher: string;
  note: string;
  day: TimetableDay;
  startTime: string;
  endTime: string;
  color: NotionColorId;
  linkedPageId: string;
}

export const TimetableView: React.FC<{
  timetable?: TimetableData;
  treeNodes: TreeNodeMeta[];
  onChangeTimetable: (next: TimetableData) => void;
  onOpenLectureNote: (slot: TimetableSlot) => void;
}> = ({ timetable, treeNodes, onChangeTimetable, onOpenLectureNote }) => {
  const data = useMemo(() => normalizeTimetableData(timetable), [timetable]);
  const [now, setNow] = useState<Date>(() => new Date());
  const [draft, setDraft] = useState<SlotDraft | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const todayDay = getTodayTimetableDay(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const { ongoingSlot, upNextInfo } = useMemo(() => {
    if (!todayDay) return { ongoingSlot: null, upNextInfo: null };
    const todaysSlots = data.slots
      .filter((s) => s.day === todayDay)
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

    const current =
      todaysSlots.find(
        (s) =>
          nowMinutes >= timeToMinutes(s.startTime) &&
          nowMinutes < timeToMinutes(s.endTime)
      ) ?? null;

    const upcoming =
      todaysSlots.find((s) => timeToMinutes(s.startTime) > nowMinutes) ?? null;

    return {
      ongoingSlot: current,
      upNextInfo: upcoming
        ? {
            slot: upcoming,
            minsAway: timeToMinutes(upcoming.startTime) - nowMinutes,
          }
        : null,
    };
  }, [data.slots, todayDay, nowMinutes]);

  const uniqueSubjects = useMemo(() => {
    const set = new Set<string>();
    for (const s of data.slots) {
      if (s.subject.trim()) set.add(s.subject.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [data.slots]);

  const activePages = useMemo(
    () => treeNodes.filter((n) => !n.isTrashed),
    [treeNodes]
  );

  const openNewSlot = (day: TimetableDay = todayDay ?? 'Mon', startHour = 9) => {
    const sh = String(startHour).padStart(2, '0');
    const eh = String(Math.min(END_HOUR, startHour + 1)).padStart(2, '0');
    setDraft({
      id: null,
      subject: '',
      room: '',
      teacher: '',
      note: '',
      day,
      startTime: `${sh}:00`,
      endTime: `${eh}:00`,
      color: 'blue',
      linkedPageId: '',
    });
  };

  const openEditSlot = (slot: TimetableSlot) => {
    setDraft({
      id: slot.id,
      subject: slot.subject,
      room: slot.room,
      teacher: slot.teacher ?? '',
      note: slot.note ?? '',
      day: slot.day,
      startTime: slot.startTime,
      endTime: slot.endTime,
      color: slot.color ?? 'blue',
      linkedPageId: slot.linkedPageId ?? '',
    });
  };

  const handleSaveDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const cleanSubject = draft.subject.trim();
    if (!cleanSubject) return;
    const startMins = timeToMinutes(draft.startTime);
    const endMins = timeToMinutes(draft.endTime);
    if (endMins <= startMins) return;

    const slot: TimetableSlot = {
      id: draft.id ?? makeSlotId(),
      subject: cleanSubject,
      room: draft.room.trim(),
      teacher: draft.teacher.trim(),
      note: draft.note.trim(),
      day: draft.day,
      startTime: draft.startTime,
      endTime: draft.endTime,
      color: draft.color,
      linkedPageId: draft.linkedPageId || null,
    };

    const nextSlots = draft.id
      ? data.slots.map((s) => (s.id === draft.id ? slot : s))
      : [...data.slots, slot];

    onChangeTimetable({ ...data, slots: nextSlots });
    setDraft(null);
  };

  const handleDeleteSlot = (slotId: string) => {
    onChangeTimetable({
      ...data,
      slots: data.slots.filter((s) => s.id !== slotId),
    });
    setDraft(null);
  };

  const handleLogAttendance = (
    subject: string,
    kind: keyof SubjectAttendance,
    delta = 1
  ) => {
    const key = subject.trim();
    if (!key) return;
    const prev = data.attendance[key] ?? { present: 0, absent: 0, cancelled: 0 };
    const nextRec: SubjectAttendance = {
      ...prev,
      [kind]: Math.max(0, prev[kind] + delta),
    };
    onChangeTimetable({
      ...data,
      attendance: {
        ...data.attendance,
        [key]: nextRec,
      },
    });
  };

  const hours = Array.from(
    { length: END_HOUR - START_HOUR },
    (_, i) => START_HOUR + i
  );
  const gridHeight = hours.length * HOUR_HEIGHT;
  const currentTimeTopPx =
    nowMinutes >= START_HOUR * 60 && nowMinutes <= END_HOUR * 60
      ? ((nowMinutes - START_HOUR * 60) / 60) * HOUR_HEIGHT
      : null;

  const formatCountdown = (mins: number) => {
    if (mins < 60) return `in ${mins}m`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `in ${h}h ${m}m` : `in ${h}h`;
  };

  return (
    <div data-timetable-view="true" className="flex-1 px-6 sm:px-10 py-8 pb-24 space-y-6 select-none">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Header Bar */}
        <div className="flex items-start sm:items-center justify-between gap-4 flex-wrap">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <CalendarDays className="w-5 h-5 text-accent" />
              <h1 className="text-2xl font-bold tracking-tight text-textPrimary">
                Weekly Timetable
              </h1>
            </div>
            <div className="flex items-center gap-2 flex-wrap text-xs text-textSecondary">
              {ongoingSlot ? (
                <span
                  style={{
                    backgroundColor: 'var(--notion-highlight-green)',
                    color: 'var(--notion-text-green)',
                  }}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full font-medium"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-current nf-pulse-soft" />
                  <span>
                    Now: {ongoingSlot.subject}
                    {ongoingSlot.room ? ` (${ongoingSlot.room})` : ''}
                  </span>
                </span>
              ) : upNextInfo ? (
                <span
                  style={{
                    backgroundColor: 'var(--notion-highlight-blue)',
                    color: 'var(--notion-text-blue)',
                  }}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full font-medium"
                >
                  <Clock className="w-3 h-3" />
                  <span>
                    Up next: {upNextInfo.slot.subject} •{' '}
                    {formatCountdown(upNextInfo.minsAway)}
                  </span>
                </span>
              ) : (
                <span>
                  {todayDay
                    ? 'No more classes scheduled today'
                    : 'Sunday — enjoy your break'}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => openNewSlot(todayDay ?? 'Mon', 9)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent text-white text-xs font-medium hover:opacity-90 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add class</span>
          </button>
        </div>

        {/* Attendance Summary Strip */}
        {uniqueSubjects.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-medium uppercase tracking-wider text-textMuted">
              Attendance
            </div>
            <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
              {uniqueSubjects.map((subject) => {
                const stats = computeAttendanceStats(data.attendance[subject]);
                return (
                  <div
                    key={subject}
                    data-attendance-card={subject}
                    className="min-w-[190px] rounded-lg border border-borderSubtle bg-elevated/40 px-3 py-2 flex flex-col justify-between gap-2 shrink-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-textPrimary truncate">
                        {subject}
                      </span>
                      <span
                        data-attendance-pct={subject}
                        style={{
                          backgroundColor: `var(--notion-highlight-${stats.tone})`,
                          color: `var(--notion-text-${stats.tone})`,
                        }}
                        className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold shrink-0"
                      >
                        {stats.percent === null ? '—' : `${stats.percent}%`}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-1 text-[10px]">
                      <span className="text-textMuted font-mono">
                        {stats.present}/{stats.totalHeld}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          title={`Mark ${subject} Present`}
                          onClick={() => handleLogAttendance(subject, 'present', 1)}
                          className="px-1.5 py-0.5 rounded bg-canvas border border-borderSubtle hover:border-[var(--notion-text-green)] hover:text-[var(--notion-text-green)] transition"
                        >
                          +P
                        </button>
                        <button
                          type="button"
                          title={`Mark ${subject} Absent`}
                          onClick={() => handleLogAttendance(subject, 'absent', 1)}
                          className="px-1.5 py-0.5 rounded bg-canvas border border-borderSubtle hover:border-[var(--notion-text-red)] hover:text-[var(--notion-text-red)] transition"
                        >
                          +A
                        </button>
                        <button
                          type="button"
                          title={`Mark ${subject} Cancelled`}
                          onClick={() =>
                            handleLogAttendance(subject, 'cancelled', 1)
                          }
                          className="px-1.5 py-0.5 rounded bg-canvas border border-borderSubtle hover:border-borderStrong hover:text-textPrimary transition"
                        >
                          +C
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Mon–Sat Weekly Grid */}
        <div className="rounded-xl border border-borderSubtle bg-canvas overflow-x-auto">
          <div className="min-w-[760px]">
            {/* Day Header */}
            <div className="grid grid-cols-[64px_repeat(6,1fr)] border-b border-borderSubtle bg-[var(--table-header-bg)]">
              <div className="px-2 py-2.5 text-[11px] font-medium text-textMuted text-center border-r border-borderSubtle">
                Time
              </div>
              {TIMETABLE_DAYS.map((day) => {
                const isToday = day === todayDay;
                return (
                  <div
                    key={day}
                    className={`px-2 py-2.5 text-xs font-semibold text-center border-r last:border-r-0 border-borderSubtle ${
                      isToday ? 'text-accent' : 'text-textSecondary'
                    }`}
                  >
                    {day}
                    {isToday && (
                      <span className="ml-1.5 text-[9px] font-medium px-1.5 py-0.5 rounded-full bg-accent/15 text-accent">
                        Today
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Hourly Body */}
            <div className="grid grid-cols-[64px_repeat(6,1fr)]">
              {/* Time Gutter */}
              <div
                style={{ height: gridHeight }}
                className="relative border-r border-borderSubtle bg-elevated/15"
              >
                {hours.map((hr, idx) => (
                  <div
                    key={hr}
                    style={{ top: idx * HOUR_HEIGHT, height: HOUR_HEIGHT }}
                    className="absolute inset-x-0 px-1.5 pt-1 text-[10px] font-mono text-textMuted text-right border-b border-borderSubtle/50"
                  >
                    {formatHourLabel(hr)}
                  </div>
                ))}
              </div>

              {/* Day Columns */}
              {TIMETABLE_DAYS.map((day) => {
                const isToday = day === todayDay;
                const daySlots = data.slots.filter((s) => s.day === day);
                return (
                  <div
                    key={day}
                    data-timetable-day={day}
                    style={{ height: gridHeight }}
                    className={`relative border-r last:border-r-0 border-borderSubtle ${
                      isToday ? 'bg-accent/[0.025]' : ''
                    }`}
                  >
                    {/* Clickable Hour Cells */}
                    {hours.map((hr, idx) => (
                      <button
                        key={hr}
                        type="button"
                        aria-label={`Add class ${day} ${hr}:00`}
                        onClick={() => openNewSlot(day, hr)}
                        style={{ top: idx * HOUR_HEIGHT, height: HOUR_HEIGHT }}
                        className="w-full absolute inset-x-0 border-b border-borderSubtle/50 hover:bg-hover/35 transition-colors cursor-pointer"
                      />
                    ))}

                    {/* Live Current-Time Hairline */}
                    {isToday && currentTimeTopPx !== null && (
                      <div
                        data-current-time-line="true"
                        style={{ top: currentTimeTopPx }}
                        className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                      >
                        <div className="w-2 h-2 -ml-1 rounded-full bg-[var(--notion-text-red)]" />
                        <div className="flex-1 h-[1.5px] bg-[var(--notion-text-red)]" />
                      </div>
                    )}

                    {/* Class Slot Cards */}
                    {daySlots.map((slot) => {
                      const sMins = Math.max(
                        START_HOUR * 60,
                        timeToMinutes(slot.startTime)
                      );
                      const eMins = Math.min(
                        END_HOUR * 60,
                        Math.max(sMins + 30, timeToMinutes(slot.endTime))
                      );
                      const topPx = ((sMins - START_HOUR * 60) / 60) * HOUR_HEIGHT;
                      const heightPx = Math.max(
                        34,
                        ((eMins - sMins) / 60) * HOUR_HEIGHT - 3
                      );
                      const isOngoing = ongoingSlot?.id === slot.id;
                      const tint = slot.color || 'blue';

                      return (
                        <div
                          key={slot.id}
                          data-timetable-slot={slot.subject}
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditSlot(slot);
                          }}
                          style={{
                            top: topPx + 1.5,
                            height: heightPx,
                            backgroundColor: `var(--notion-block-bg-${tint})`,
                            borderColor: isOngoing
                              ? 'var(--accent-primary)'
                              : 'var(--border-subtle)',
                          }}
                          className={`nf-card-lift absolute left-1 right-1 z-10 rounded-lg border px-2 py-1.5 overflow-hidden cursor-pointer flex flex-col justify-between ${
                            isOngoing ? 'ring-1 ring-accent/50' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <div
                              style={{ color: `var(--notion-text-${tint})` }}
                              className="text-xs font-semibold truncate leading-tight"
                            >
                              {slot.subject}
                            </div>
                            <div className="text-[10px] text-textSecondary truncate mt-0.5">
                              {slot.startTime}–{slot.endTime}
                              {slot.room ? ` • ${slot.room}` : ''}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-1">
                            {slot.teacher ? (
                              <span className="text-[10px] text-textMuted truncate">
                                {slot.teacher}
                              </span>
                            ) : (
                              <span />
                            )}
                            <button
                              type="button"
                              title={`Open lecture note for ${slot.subject}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenLectureNote(slot);
                              }}
                              className="p-0.5 rounded hover:bg-canvas/70 text-textSecondary hover:text-textPrimary transition shrink-0"
                            >
                              <BookOpen className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit Class Modal */}
      {draft && (
        <div
          onClick={() => setDraft(null)}
          className="no-print fixed inset-0 z-50 bg-black/50 flex items-center justify-center px-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="nf-modal-in w-full max-w-md rounded-xl notion-popover p-5 space-y-4 text-xs text-textPrimary"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                {draft.id ? 'Edit class' : 'Add class'}
              </h2>
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="p-1 rounded hover:bg-hover text-textMuted hover:text-textPrimary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDraft} className="space-y-3">
              <div>
                <label className="block text-[11px] text-textSecondary mb-1">
                  Subject *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={draft.subject}
                  onChange={(e) =>
                    setDraft({ ...draft, subject: e.target.value })
                  }
                  placeholder="e.g., Signals & Systems"
                  className="w-full px-2.5 py-1.5 rounded-md bg-canvas border border-borderSubtle text-xs focus:outline-none focus:border-accent"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-textSecondary mb-1">
                    Day
                  </label>
                  <select
                    aria-label="Class day"
                    value={draft.day}
                    onChange={(e) =>
                      setDraft({ ...draft, day: e.target.value as TimetableDay })
                    }
                    className="w-full px-2 py-1.5 rounded-md bg-canvas border border-borderSubtle text-xs"
                  >
                    {TIMETABLE_DAYS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-textSecondary mb-1">
                    Start
                  </label>
                  <input
                    type="time"
                    aria-label="Start time"
                    value={draft.startTime}
                    onChange={(e) =>
                      setDraft({ ...draft, startTime: e.target.value })
                    }
                    className="w-full px-2 py-1.5 rounded-md bg-canvas border border-borderSubtle text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-textSecondary mb-1">
                    End
                  </label>
                  <input
                    type="time"
                    aria-label="End time"
                    value={draft.endTime}
                    onChange={(e) =>
                      setDraft({ ...draft, endTime: e.target.value })
                    }
                    className="w-full px-2 py-1.5 rounded-md bg-canvas border border-borderSubtle text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="flex items-center gap-1 text-[11px] text-textSecondary mb-1">
                    <MapPin className="w-3 h-3" />
                    <span>Room</span>
                  </label>
                  <input
                    type="text"
                    value={draft.room}
                    onChange={(e) =>
                      setDraft({ ...draft, room: e.target.value })
                    }
                    placeholder="Room 302"
                    className="w-full px-2.5 py-1.5 rounded-md bg-canvas border border-borderSubtle text-xs focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1 text-[11px] text-textSecondary mb-1">
                    <User className="w-3 h-3" />
                    <span>Teacher</span>
                  </label>
                  <input
                    type="text"
                    value={draft.teacher}
                    onChange={(e) =>
                      setDraft({ ...draft, teacher: e.target.value })
                    }
                    placeholder="Prof. Rao"
                    className="w-full px-2.5 py-1.5 rounded-md bg-canvas border border-borderSubtle text-xs focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-textSecondary mb-1">
                  Color tint
                </label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {COLOR_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Color ${c}`}
                      onClick={() => setDraft({ ...draft, color: c })}
                      style={{
                        backgroundColor:
                          c === 'default'
                            ? 'var(--bg-hover)'
                            : `var(--notion-text-${c})`,
                      }}
                      className={`w-5 h-5 rounded-full transition ${
                        draft.color === c
                          ? 'ring-2 ring-offset-2 ring-offset-elevated ring-accent scale-110'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-textSecondary mb-1">
                  Linked lecture page (optional)
                </label>
                <select
                  aria-label="Linked lecture page"
                  value={draft.linkedPageId}
                  onChange={(e) =>
                    setDraft({ ...draft, linkedPageId: e.target.value })
                  }
                  className="w-full px-2 py-1.5 rounded-md bg-canvas border border-borderSubtle text-xs"
                >
                  <option value="">Auto-create from Lecture Notes template</option>
                  {activePages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title || 'Untitled'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-textSecondary mb-1">
                  Note
                </label>
                <input
                  type="text"
                  value={draft.note}
                  onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                  placeholder="Optional reminder or lab details..."
                  className="w-full px-2.5 py-1.5 rounded-md bg-canvas border border-borderSubtle text-xs focus:outline-none focus:border-accent"
                />
              </div>

              {/* Quick actions inside edit mode */}
              {draft.id && draft.subject.trim() && (
                <div className="pt-2 border-t border-borderSubtle flex items-center justify-between gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      const found = data.slots.find((s) => s.id === draft.id);
                      if (found) {
                        setDraft(null);
                        onOpenLectureNote(found);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-borderSubtle bg-elevated hover:bg-hover text-xs text-textPrimary transition"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-accent" />
                    <span>Open Lecture Note</span>
                  </button>

                  <div className="flex items-center gap-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() => handleLogAttendance(draft.subject, 'present', 1)}
                      className="px-2 py-1 rounded bg-[var(--notion-highlight-green)] text-[var(--notion-text-green)] font-medium hover:opacity-85"
                    >
                      Present
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLogAttendance(draft.subject, 'absent', 1)}
                      className="px-2 py-1 rounded bg-[var(--notion-highlight-red)] text-[var(--notion-text-red)] font-medium hover:opacity-85"
                    >
                      Absent
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleLogAttendance(draft.subject, 'cancelled', 1)
                      }
                      className="px-2 py-1 rounded bg-hover text-textSecondary font-medium hover:opacity-85"
                    >
                      Cancelled
                    </button>
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-borderSubtle flex items-center justify-between">
                {draft.id ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteSlot(draft.id!)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-hover text-[var(--notion-text-red)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDraft(null)}
                    className="px-3 py-1.5 rounded-md hover:bg-hover text-textSecondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-md bg-accent text-white font-medium hover:opacity-90"
                  >
                    {draft.id ? 'Save' : 'Add class'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
