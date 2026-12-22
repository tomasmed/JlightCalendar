"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  X,
  Upload,
  Calendar,
  Check,
  AlertCircle,
  FileText,
  Clock,
  MapPin,
  Repeat,
  Users,
  CheckCircle2,
  Sparkles,
} from "lucide-react";
import { Inhabitant } from "./inhabitants-modal";
import { parseIcsCalendar, ParsedIcsCalendar } from "@/lib/ics";
import { rruleToFrequency } from "@/lib/recurrence";
import { adaptMemberColor, useActiveTheme } from "@/lib/theme";
import { useTranslation } from "@/lib/i18n";

export interface ImportCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  galaxyId: string;
  galaxyName: string;
  inhabitants: Inhabitant[];
  familyColor?: string;
  onImportComplete?: () => void;
}

export function ImportCalendarModal({
  isOpen,
  onClose,
  galaxyId,
  galaxyName,
  inhabitants,
  familyColor = "#ef4444",
  onImportComplete,
}: ImportCalendarModalProps) {
  // All React hooks declared unconditionally at top
  const { t } = useTranslation();
  const activeTheme = useActiveTheme();
  const [tab, setTab] = useState<"file" | "paste">("file");
  const [icsText, setIcsText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedCalendar, setParsedCalendar] = useState<ParsedIcsCalendar | null>(
    null
  );
  const [parseError, setParseError] = useState<string | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string>("all");
  const [deduplicate, setDeduplicate] = useState(true);
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    importedCount: number;
    skippedCount: number;
    calendarName?: string | null;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Compute theme-adapted member color for the currently selected inhabitant
  const activeMemberColor = useMemo(() => {
    if (selectedMemberId === "all") {
      return adaptMemberColor(familyColor || "#ef4444", activeTheme);
    }
    const member = inhabitants.find((inh) => inh.id === selectedMemberId);
    return member
      ? adaptMemberColor(member.color, activeTheme)
      : adaptMemberColor(familyColor || "#ef4444", activeTheme);
  }, [selectedMemberId, inhabitants, familyColor, activeTheme]);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setTab("file");
      setIcsText("");
      setFileName(null);
      setParsedCalendar(null);
      setParseError(null);
      setSelectedMemberId("all");
      setDeduplicate(true);
      setIsImporting(false);
      setImportResult(null);
      setIsDragging(false);
    }
  }, [isOpen]);

  const handleParseContent = (rawText: string, sourceName?: string) => {
    setParseError(null);
    setImportResult(null);
    if (!rawText.trim()) {
      setParsedCalendar(null);
      return;
    }
    try {
      const parsed = parseIcsCalendar(rawText);
      if (!parsed.events || parsed.events.length === 0) {
        setParseError(t("importModal.noEventsError"));
        setParsedCalendar(null);
        return;
      }
      setParsedCalendar(parsed);
      if (sourceName) {
        setFileName(sourceName);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t("importModal.parseError");
      setParseError(msg);
      setParsedCalendar(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      setIcsText(content);
      handleParseContent(content, file.name);
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      setIcsText(content);
      handleParseContent(content, file.name);
    };
    reader.readAsText(file);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handlePasteChange = (val: string) => {
    setIcsText(val);
    if (val.includes("BEGIN:VCALENDAR")) {
      handleParseContent(val, t("importModal.pastedContentSource"));
    } else {
      setParsedCalendar(null);
    }
  };

  const handleExecuteImport = async () => {
    if (!parsedCalendar || !icsText) return;
    setIsImporting(true);
    setParseError(null);

    try {
      const res = await fetch("/api/events/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          galaxyId,
          icsText,
          memberId: selectedMemberId === "all" ? null : selectedMemberId,
          deduplicate,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || t("importModal.importError"));
      }

      setImportResult({
        importedCount: data.importedCount,
        skippedCount: data.skippedCount,
        calendarName: data.calendarName || parsedCalendar.calendarName,
      });

      if (onImportComplete) {
        onImportComplete();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t("importModal.executeError");
      setParseError(msg);
    } finally {
      setIsImporting(false);
    }
  };

  // Safe early return after all hooks
  if (!isOpen) return null;

  const eventCount = parsedCalendar?.events?.length || 0;

  const formatLocalizedRecurrence = (rrule?: string | null) => {
    const freq = rruleToFrequency(rrule);
    switch (freq) {
      case "daily":
        return t("recurrence.repeatsDaily");
      case "weekday":
        return t("recurrence.repeatsWeekday");
      case "weekly":
        return t("recurrence.repeatsWeekly");
      case "biweekly":
        return t("recurrence.repeatsBiweekly");
      case "monthly":
        return t("recurrence.repeatsMonthly");
      default:
        return t("recurrence.none");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="relative w-full max-w-2xl bg-cosmos-surface border border-cosmos-border rounded-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-cosmos-border shrink-0 bg-cosmos-surface/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-starlight/10 border border-starlight/20 text-starlight">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="import-modal-title"
                className="text-base sm:text-lg font-bold text-cosmos-text leading-tight"
              >
                {t("importModal.title")}
              </h2>
              <p className="text-xs text-cosmos-muted">
                {t("importModal.subtitlePrefix")}{" "}
                <span className="text-starlight font-semibold">
                  {galaxyName}
                </span>{" "}
                {t("importModal.subtitleSuffix")}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label={t("importModal.closeAria")}
            className="p-2.5 rounded-xl text-cosmos-muted hover:text-cosmos-text hover:bg-cosmos-card transition min-w-[48px] min-h-[48px] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {importResult ? (
            /* Success State */
            <div className="py-8 flex flex-col items-center text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-starlight/20 border border-starlight/30 flex items-center justify-center text-starlight">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="space-y-1">
                <h3 className="text-xl font-bold text-cosmos-text">
                  {t("importModal.successTitle")}
                </h3>
                <p className="text-sm text-cosmos-muted max-w-md">
                  {t("importModal.successBody", {
                    count: importResult.importedCount,
                    eventWord:
                      importResult.importedCount === 1
                        ? t("exportModal.eventSingular")
                        : t("exportModal.eventPlural"),
                    galaxy: galaxyName,
                  })}
                  {importResult.skippedCount > 0 && (
                    <span className="block mt-1 text-xs text-amber-400/90">
                      {t("importModal.duplicatesSkipped", {
                        count: importResult.skippedCount,
                        eventWord:
                          importResult.skippedCount === 1
                            ? t("exportModal.eventSingular")
                            : t("exportModal.eventPlural"),
                      })}
                    </span>
                  )}
                </p>
              </div>

              <div className="pt-4 flex items-center gap-3">
                <button
                  onClick={() => {
                    setImportResult(null);
                    setParsedCalendar(null);
                    setIcsText("");
                    setFileName(null);
                  }}
                  className="px-4 py-3 rounded-xl border border-cosmos-border bg-cosmos-card hover:bg-cosmos-cardHover text-sm font-semibold text-cosmos-text transition min-h-[48px] cursor-pointer"
                >
                  {t("importModal.importAnother")}
                </button>
                <button
                  onClick={onClose}
                  className="px-6 py-3 rounded-xl theme-focus-pill text-sm font-bold transition min-h-[48px] shadow-lg cursor-pointer"
                >
                  {t("common.done")}
                </button>
              </div>
            </div>
          ) : (
            /* Upload / Configuration State */
            <>
              {/* Method Switcher Tabs */}
              <div className="flex rounded-xl bg-cosmos-deep/60 p-1 border border-cosmos-border shrink-0">
                <button
                  type="button"
                  onClick={() => setTab("file")}
                  className={`flex-1 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition min-h-[44px] cursor-pointer ${
                    tab === "file"
                      ? "theme-focus-pill"
                      : "text-cosmos-muted hover:text-cosmos-text"
                  }`}
                >
                  <Upload className="w-4 h-4" />
                  <span>{t("importModal.tabUploadFile")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab("paste")}
                  className={`flex-1 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition min-h-[44px] cursor-pointer ${
                    tab === "paste"
                      ? "theme-focus-pill"
                      : "text-cosmos-muted hover:text-cosmos-text"
                  }`}
                >
                  <FileText className="w-4 h-4" />
                  <span>{t("importModal.tabPasteText")}</span>
                </button>
              </div>

              {/* Tab 1: File Upload / Drag & Drop */}
              {tab === "file" && (
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".ics,text/calendar"
                    onChange={handleFileChange}
                    className="hidden"
                    aria-label={t("importModal.uploadAria")}
                  />

                  <div
                    onDrop={handleDrop}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-2xl p-6 sm:p-8 text-center cursor-pointer transition flex flex-col items-center justify-center gap-3 ${
                      isDragging
                        ? "border-starlight bg-starlight/10 scale-[0.99]"
                        : "border-cosmos-border hover:border-starlight/40 bg-cosmos-surface/40 hover:bg-cosmos-card/40"
                    }`}
                  >
                    <div className="p-3.5 rounded-2xl bg-starlight/10 text-starlight border border-starlight/20">
                      <Calendar className="w-7 h-7" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-cosmos-text">
                        {fileName ? (
                          <span className="text-starlight font-bold">{fileName}</span>
                        ) : (
                          t("importModal.dropzonePrompt")
                        )}
                      </p>
                      <p className="text-xs text-cosmos-muted mt-1">
                        {t("importModal.dropzoneSubtext")}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        fileInputRef.current?.click();
                      }}
                      className="mt-1 px-4 py-2 rounded-xl text-xs font-bold bg-cosmos-card hover:bg-cosmos-cardHover border border-cosmos-border text-cosmos-text transition min-h-[44px] flex items-center justify-center cursor-pointer"
                    >
                      {t("importModal.selectFile")}
                    </button>
                  </div>
                </div>
              )}

              {/* Tab 2: Paste Raw Text */}
              {tab === "paste" && (
                <div className="space-y-2">
                  <label
                    htmlFor="ics-paste-area"
                    className="block text-xs font-semibold text-cosmos-muted uppercase tracking-wider"
                  >
                    {t("importModal.rawIcsLabel")}
                  </label>
                  <textarea
                    id="ics-paste-area"
                    value={icsText}
                    onChange={(e) => handlePasteChange(e.target.value)}
                    placeholder="BEGIN:VCALENDAR&#10;VERSION:2.0&#10;PRODID:-//Example//EN&#10;BEGIN:VEVENT&#10;SUMMARY:Soccer Practice&#10;..."
                    className="w-full h-36 p-3.5 rounded-xl bg-cosmos-surface border border-cosmos-border text-xs font-mono text-cosmos-text focus:outline-none focus:border-starlight focus:ring-1 focus:ring-starlight transition"
                  />
                  {icsText && !parsedCalendar && (
                    <button
                      type="button"
                      onClick={() =>
                        handleParseContent(icsText, t("importModal.pastedShortSource"))
                      }
                      className="px-4 py-2 rounded-xl text-xs font-bold theme-focus-pill transition min-h-[44px] cursor-pointer"
                    >
                      {t("importModal.parseCalendar")}
                    </button>
                  )}
                </div>
              )}

              {/* Parse Error Notification */}
              {parseError && (
                <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{parseError}</span>
                </div>
              )}

              {/* Parsed Preview & Options Section */}
              {parsedCalendar && eventCount > 0 && (
                <div className="space-y-4 pt-2 border-t border-cosmos-border">
                  {/* Summary Bar */}
                  <div className="p-3.5 rounded-xl bg-starlight/10 border border-starlight/20 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Sparkles className="w-4 h-4 text-starlight" />
                      <span className="text-xs sm:text-sm font-bold text-cosmos-text">
                        {t("importModal.readyToImport", {
                          count: eventCount,
                          eventWord:
                            eventCount === 1
                              ? t("exportModal.eventSingular")
                              : t("exportModal.eventPlural"),
                        })}
                        {parsedCalendar.calendarName
                          ? t("importModal.fromCalendarName", {
                              name: parsedCalendar.calendarName,
                            })
                          : ""}
                      </span>
                    </div>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-starlight/20 text-starlight border border-starlight/30">
                      {t("importModal.rfcVerified")}
                    </span>
                  </div>

                  {/* Settings Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Attribution / Inhabitant assignment */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="import-member-select"
                          className="text-xs font-semibold text-cosmos-muted flex items-center gap-1.5"
                        >
                          <Users className="w-3.5 h-3.5 text-starlight" />
                          <span>{t("importModal.assignToMember")}</span>
                        </label>
                        <span
                          className="text-[11px] font-bold px-2 py-0.5 rounded-md border flex items-center gap-1.5 transition-colors"
                          style={{
                            borderColor: `${activeMemberColor}50`,
                            backgroundColor: `${activeMemberColor}1a`,
                            color: activeMemberColor,
                          }}
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0 shadow-sm"
                            style={{ backgroundColor: activeMemberColor }}
                          />
                          <span>
                            {selectedMemberId === "all"
                              ? t("common.everyone")
                              : inhabitants.find((i) => i.id === selectedMemberId)?.displayName ||
                                t("importModal.memberFallback")}
                          </span>
                        </span>
                      </div>

                      <div className="relative">
                        <div
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full shrink-0 pointer-events-none shadow-sm transition-colors duration-150 border border-cosmos-border"
                          style={{ backgroundColor: activeMemberColor }}
                        />
                        <select
                          id="import-member-select"
                          value={selectedMemberId}
                          onChange={(e) => setSelectedMemberId(e.target.value)}
                          className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-cosmos-surface border border-cosmos-border text-xs sm:text-sm text-cosmos-text focus:outline-none focus:border-starlight focus:ring-1 focus:ring-starlight transition min-h-[48px] cursor-pointer"
                          style={{
                            borderLeftWidth: "4px",
                            borderLeftColor: activeMemberColor,
                          }}
                        >
                          <option
                            value="all"
                            className="bg-cosmos-card text-cosmos-text py-1"
                          >
                            {t("importModal.wholeFamilyOption")}
                          </option>
                          {inhabitants.map((inh) => {
                            const adaptedColor = adaptMemberColor(inh.color, activeTheme);
                            return (
                              <option
                                key={inh.id}
                                value={inh.id}
                                className="bg-cosmos-card text-cosmos-text py-1"
                              >
                                ● {inh.displayName} ({inh.role})
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>

                    {/* Deduplication Toggle */}
                    <div className="flex items-end">
                      <label
                        htmlFor="import-dedup-checkbox"
                        className="w-full flex items-center gap-3 p-3 rounded-xl bg-cosmos-surface border border-cosmos-border cursor-pointer hover:bg-cosmos-card/40 transition min-h-[48px]"
                      >
                        <input
                          id="import-dedup-checkbox"
                          type="checkbox"
                          checked={deduplicate}
                          onChange={(e) => setDeduplicate(e.target.checked)}
                          className="w-4 h-4 rounded text-starlight focus:ring-starlight border-cosmos-border bg-cosmos-surface"
                        />
                        <div className="text-xs">
                          <span className="font-semibold text-cosmos-text block">
                            {t("importModal.skipDuplicates")}
                          </span>
                          <span className="text-cosmos-muted block text-[11px]">
                            {t("importModal.skipDuplicatesDesc")}
                          </span>
                        </div>
                      </label>
                    </div>
                  </div>

                  {/* Event Preview List */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-cosmos-muted uppercase tracking-wider block">
                      {t("importModal.eventsPreview", {
                        shown: Math.min(eventCount, 5),
                        total: eventCount,
                      })}
                    </span>
                    <div className="max-h-48 overflow-y-auto space-y-2 rounded-xl bg-cosmos-surface/40 p-2 border border-cosmos-border">
                      {parsedCalendar.events.slice(0, 5).map((evt, idx) => (
                        <div
                          key={`${evt.externalUid}-${idx}`}
                          className="p-2.5 rounded-lg bg-cosmos-card border border-cosmos-border/60 text-xs flex flex-col gap-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-cosmos-text truncate max-w-[70%]">
                              {evt.title}
                            </span>
                            {evt.rrule && (
                              <span className="text-[10px] flex items-center gap-1 text-starlight font-medium">
                                <Repeat className="w-3 h-3" />
                                {formatLocalizedRecurrence(evt.rrule)}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-cosmos-muted text-[11px]">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3 text-starlight" />
                              {evt.isAllDay
                                ? `${evt.startTime.slice(0, 10)} (${t("common.allDay")})`
                                : `${evt.startTime.replace("T", " ")}`}
                            </span>
                            {evt.location && (
                              <span className="flex items-center gap-1 truncate max-w-[150px]">
                                <MapPin className="w-3 h-3 text-starlight-tension" />
                                {evt.location}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                      {eventCount > 5 && (
                        <div className="text-center py-1 text-[11px] text-cosmos-muted font-medium">
                          {t("importModal.moreEvents", { count: eventCount - 5 })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        {!importResult && (
          <div className="px-5 py-4 border-t border-cosmos-border bg-cosmos-surface/80 flex items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-cosmos-border bg-cosmos-card hover:bg-cosmos-cardHover text-xs sm:text-sm font-semibold text-cosmos-text transition min-h-[48px] cursor-pointer"
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              disabled={!parsedCalendar || eventCount === 0 || isImporting}
              onClick={handleExecuteImport}
              className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition min-h-[48px] shadow-lg cursor-pointer ${
                parsedCalendar && eventCount > 0 && !isImporting
                  ? "theme-focus-pill"
                  : "bg-cosmos-card border border-cosmos-border text-cosmos-muted cursor-not-allowed"
              }`}
            >
              {isImporting ? (
                <>
                  <div className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                  <span>{t("importModal.importing")}</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  <span>
                    {eventCount > 0
                      ? t("importModal.importCountEvents", { count: eventCount })
                      : t("importModal.importEvents")}
                  </span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
