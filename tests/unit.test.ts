import fs from "fs";
import path from "path";
import ts from "typescript";
import {
  rruleToFrequency,
  frequencyToRrule,
  getRecurrenceLabel,
  parseExdates,
  computeEventTimes,
  computeDurationMinutes,
  expandRecurringEvents,
  formatLocalDate,
  getEventEndDate,
  getEventSpanDays,
  isMultiDayAllDayEvent,
  eventCoversDate,
  getMultiDayProgressLabel,
  layoutSpanningWeekEvents,
  BaseCalendarEventItem,
} from "./../src/lib/recurrence";
import {
  parseMemberIds,
  getEventColors,
  getEventBackgroundStyle,
  getEventSortKey,
  compareEventsByTime,
  parseEventTimeMinutes,
  layoutDayEvents,
  CalendarEvent,
} from "./../src/components/calendar-view";
import {
  escapeIcsText,
  unescapeIcsText,
  foldIcsLine,
  formatIcsDateTime,
  formatIcsAllDayEndExclusive,
  filterEventsForTimeWindow,
  generateIcsCalendar,
  buildGoogleCalendarTemplateUrl,
  parseIcsDate,
  parseIcsDurationMinutes,
  parseIcsCalendar,
} from "./../src/lib/ics";
import {
  generateCometCode,
  generateCometSlug,
  normalizeJoinCode,
  generateCometCode,
  generateCometSlug,
  normalizeJoinCode,
} from "./../src/db/schema";
import {
  parseScreensaverConfig,
  maskScreensaverConfig,
  mergeScreensaverConfigUpdate,
  validateGooglePhotosShareUrl,
  toGooglePhotos1080pUrl,
  extractGooglePhotosFromHtml,
  validateExternalConnectorUrl,
  parseImmichShareLink,
  normalizeImmichAssets,
  buildImmichUpstreamThumbnailUrl,
  selectPhotosForRotation,
  resolveConnectorPhotos,
} from "./../src/lib/photos";
import {
  DEFAULT_KIOSK_DISPLAY_SETTINGS,
  IDLE_PHOTO_MINUTE_OPTIONS,
  KIOSK_DISPLAY_STORAGE_KEY,
  shouldHoldWakeLock,
  normalizeKioskDisplaySettings,
  loadKioskDisplaySettings,
  saveKioskDisplaySettings,
  isWakeLockSupported,
  StorageLike,
  WakeLockNavigatorLike,
} from "./../src/lib/kiosk-display";
import {
  isFullscreenSupported,
  isFullscreenActive,
  enterFullscreen,
  exitFullscreen,
  toggleFullscreen,
  FullscreenDocumentLike,
} from "./../src/lib/fullscreen";
import {
  buildGalaxyInviteUrl,
  buildJoinCallbackUrl,
  parseJoinIntentFromSearch,
} from "./../src/lib/invite";
import {
  LOCALE_OPTIONS,
  LOCALE_STORAGE_KEY,
  DEFAULT_LOCALE,
  TRANSLATIONS,
  resolveLocale,
  getLocaleOption,
  getDateFnsLocale,
  translate,
  type TranslationKey,
} from "./../src/lib/i18n";

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`✗ FAILED: ${message}`);
    process.exit(1);
  } else {
    console.log(`✓ Passed: ${message}`);
  }
}

/**
 * Inspects a TypeScript/TSX source string using the TypeScript compiler AST
 * and detects any React Hook (`use*`) called after an early `return` statement
 * within the same component/function body (React Rules of Hooks violation).
 */
export function findHooksAfterEarlyReturn(
  sourceText: string,
  fileName: string = "component.tsx"
): string[] {
  const sourceFile = ts.createSourceFile(
    fileName,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  );

  const violations: string[] = [];

  function isHookCall(node: ts.Node): string | null {
    if (ts.isCallExpression(node)) {
      const expr = node.expression;
      if (ts.isIdentifier(expr) && /^use[A-Z0-9]/.test(expr.text)) {
        return expr.text;
      }
      if (
        ts.isPropertyAccessExpression(expr) &&
        ts.isIdentifier(expr.expression) &&
        expr.expression.text === "React" &&
        /^use[A-Z0-9]/.test(expr.name.text)
      ) {
        return `React.${expr.name.text}`;
      }
    }
    return null;
  }

  function statementContainsReturn(stmt: ts.Statement): boolean {
    if (ts.isReturnStatement(stmt)) return true;
    if (ts.isIfStatement(stmt)) {
      return (
        statementContainsReturn(stmt.thenStatement) ||
        (stmt.elseStatement ? statementContainsReturn(stmt.elseStatement) : false)
      );
    }
    if (ts.isBlock(stmt)) {
      return stmt.statements.some(statementContainsReturn);
    }
    return false;
  }

  function findHookCallsInStatement(stmt: ts.Statement): { hookName: string; line: number }[] {
    const found: { hookName: string; line: number }[] = [];

    function walkExpr(node: ts.Node) {
      // Do not descend into nested function declarations/expressions/arrows
      // because those have their own execution scope (e.g., event handlers or sub-render helpers).
      if (
        ts.isFunctionDeclaration(node) ||
        ts.isFunctionExpression(node) ||
        ts.isArrowFunction(node) ||
        ts.isMethodDeclaration(node)
      ) {
        return;
      }
      const hook = isHookCall(node);
      if (hook) {
        const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
        found.push({ hookName: hook, line: line + 1 });
      }
      ts.forEachChild(node, walkExpr);
    }

    walkExpr(stmt);
    return found;
  }

  function checkFunctionBody(body: ts.Block, fnName: string) {
    let seenEarlyReturnAtLine: number | null = null;

    for (const stmt of body.statements) {
      const hooksInStmt = findHookCallsInStatement(stmt);
      if (seenEarlyReturnAtLine !== null && hooksInStmt.length > 0) {
        for (const h of hooksInStmt) {
          violations.push(
            `${fileName}:${h.line} — Hook '${h.hookName}' in '${fnName}' is called after an early return at line ${seenEarlyReturnAtLine}`
          );
        }
      }

      if (seenEarlyReturnAtLine === null && statementContainsReturn(stmt)) {
        const { line } = sourceFile.getLineAndCharacterOfPosition(stmt.getStart(sourceFile));
        seenEarlyReturnAtLine = line + 1;
      }
    }
  }

  function visit(node: ts.Node) {
    if (
      (ts.isFunctionDeclaration(node) ||
        ts.isFunctionExpression(node) ||
        ts.isArrowFunction(node)) &&
      node.body &&
      ts.isBlock(node.body)
    ) {
      let fnName = "anonymous";
      if (ts.isFunctionDeclaration(node) && node.name) {
        fnName = node.name.text;
      } else if (ts.isVariableDeclaration(node.parent) && ts.isIdentifier(node.parent.name)) {
        fnName = node.parent.name.text;
      }
      checkFunctionBody(node.body, fnName);
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return violations;
}

function collectTsxFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsxFiles(fullPath));
    } else if (entry.isFile() && (entry.name.endsWith(".tsx") || entry.name.endsWith(".ts"))) {
      results.push(fullPath);
    }
  }
  return results;
}

console.log("====================================================");
console.log("🧪 1. Testing React Rules of Hooks AST Guard");
console.log("====================================================");

// 1a. Verify the AST guard catches a synthetic hook-after-early-return bug
const brokenComponentSnippet = `
export function BrokenEventModal({ isOpen }: { isOpen: boolean }) {
  const [title, setTitle] = useState("");
  if (!isOpen) return null;
  const [showDeleteChoice, setShowDeleteChoice] = useState(false);
  return <div>{title}</div>;
}
`;
const syntheticViolations = findHooksAfterEarlyReturn(brokenComponentSnippet, "BrokenEventModal.tsx");
assert(
  syntheticViolations.length === 1 && syntheticViolations[0].includes("useState"),
  "AST guard detects useState hook called after 'if (!isOpen) return null'"
);

// 1b. Scan all source files in src/ to guarantee zero hook-ordering violations
const srcDir = path.resolve(process.cwd(), "src");
const allSrcFiles = collectTsxFiles(srcDir);
assert(allSrcFiles.length > 15, `Scanned ${allSrcFiles.length} source files in src/`);

const codebaseViolations: string[] = [];
for (const filePath of allSrcFiles) {
  const content = fs.readFileSync(filePath, "utf8");
  const relPath = path.relative(process.cwd(), filePath);
  const fileViolations = findHooksAfterEarlyReturn(content, relPath);
  codebaseViolations.push(...fileViolations);
}

if (codebaseViolations.length > 0) {
  console.error("React Rules of Hooks violations detected:\n" + codebaseViolations.join("\n"));
}
assert(
  codebaseViolations.length === 0,
  "Zero React Rules of Hooks (hook after early return) violations across all src/ files"
);

console.log("\n====================================================");
console.log("🧪 2. Testing RRULE & Recurrence Engine");
console.log("====================================================");

assert(rruleToFrequency("FREQ=DAILY") === "daily", "daily rrule");
assert(rruleToFrequency("FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR") === "weekday", "weekday rrule");
assert(rruleToFrequency("FREQ=WEEKLY") === "weekly", "weekly rrule");
assert(rruleToFrequency("FREQ=WEEKLY;INTERVAL=2") === "biweekly", "biweekly rrule");
assert(rruleToFrequency("FREQ=MONTHLY") === "monthly", "monthly rrule");
assert(rruleToFrequency(null) === "none", "null rrule");
assert(frequencyToRrule("weekly") === "FREQ=WEEKLY", "weekly freq to rrule");
assert(frequencyToRrule("biweekly") === "FREQ=WEEKLY;INTERVAL=2", "biweekly freq to rrule");
assert(getRecurrenceLabel("FREQ=WEEKLY;INTERVAL=2") === "Repeats every 2 weeks", "biweekly recurrence label");
assert(
  JSON.stringify(parseExdates('["2026-10-15","2026-10-29"]')) ===
    JSON.stringify(["2026-10-15", "2026-10-29"]),
  "parseExdates parses JSON array string"
);
assert(
  JSON.stringify(parseExdates("2026-10-15, 2026-10-29")) ===
    JSON.stringify(["2026-10-15", "2026-10-29"]),
  "parseExdates parses comma-separated string"
);

console.log("\n====================================================");
console.log("🧪 3. Testing Event Times & Duration (Zero Drift)");
console.log("====================================================");

const { startTimeISO, endTimeISO } = computeEventTimes("2026-10-14", "09:00", 60, false);
assert(startTimeISO === "2026-10-14T09:00:00", "startTimeISO matches local 9:00 AM");
assert(endTimeISO === "2026-10-14T10:00:00", "endTimeISO matches local 10:00 AM");
assert(computeDurationMinutes(startTimeISO, endTimeISO) === 60, "duration is exactly 60 mins");

const fifteenMin = computeEventTimes("2026-10-14", "14:30", 15, false);
assert(fifteenMin.startTimeISO === "2026-10-14T14:30:00", "15m startTime");
assert(fifteenMin.endTimeISO === "2026-10-14T14:45:00", "15m endTime");
assert(
  computeDurationMinutes(fifteenMin.startTimeISO, fifteenMin.endTimeISO) === 15,
  "15m duration is exactly 15 mins"
);

const allDayTimes = computeEventTimes("2026-10-14", "09:00", 60, true);
assert(allDayTimes.startTimeISO === "2026-10-14T00:00:00", "all-day start is 00:00:00");
assert(allDayTimes.endTimeISO === "2026-10-14T23:59:59", "all-day end is 23:59:59");
assert(formatLocalDate(new Date(2026, 9, 11)) === "2026-10-11", "formatLocalDate formats local YYYY-MM-DD");

console.log("\n====================================================");
console.log("🧪 4. Testing Recurring Expansion & Exdates");
console.log("====================================================");

const rangeStart = new Date(2026, 9, 1); // Oct 1, 2026 (Thursday)
const rangeEnd = new Date(2026, 9, 7);   // Oct 7, 2026 (Wednesday)
const monthEnd = new Date(2026, 9, 31);  // Oct 31, 2026

const dailyEvent: BaseCalendarEventItem = {
  id: "evt-daily",
  date: "2026-10-01",
  time: "08:00 AM",
  startTime: "2026-10-01T08:00:00",
  endTime: "2026-10-01T08:30:00",
  rrule: "FREQ=DAILY",
  title: "Morning Walk",
};

const expandedDaily = expandRecurringEvents([dailyEvent], rangeStart, rangeEnd);
assert(expandedDaily.length === 7, `Expected 7 daily occurrences, got ${expandedDaily.length}`);
assert(expandedDaily[0].id === "evt-daily", "First occurrence preserves original id");
assert(expandedDaily[1].id === "evt-daily_2026-10-02", "Second occurrence has date-suffixed id");
assert(expandedDaily[1].baseEventId === "evt-daily", "Occurrence preserves baseEventId");

const weekdayEvent: BaseCalendarEventItem = {
  id: "evt-weekday",
  date: "2026-10-01",
  time: "09:00 AM",
  startTime: "2026-10-01T09:00:00",
  endTime: "2026-10-01T10:00:00",
  rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
  title: "School Dropoff",
};
const expandedWeekday = expandRecurringEvents([weekdayEvent], rangeStart, rangeEnd);
assert(expandedWeekday.length === 5, `Expected 5 weekday occurrences, got ${expandedWeekday.length}`);

const weeklyEvent: BaseCalendarEventItem = {
  id: "evt-weekly",
  date: "2026-10-01",
  time: "04:00 PM",
  startTime: "2026-10-01T16:00:00",
  endTime: "2026-10-01T17:00:00",
  rrule: "FREQ=WEEKLY",
  title: "Soccer Practice",
};
const expandedWeekly = expandRecurringEvents([weeklyEvent], rangeStart, monthEnd);
assert(expandedWeekly.length === 5, `Expected 5 weekly occurrences in Oct, got ${expandedWeekly.length}`);

const biweeklyEvent: BaseCalendarEventItem = {
  id: "evt-payday",
  date: "2026-10-01",
  time: "09:00 AM",
  startTime: "2026-10-01T09:00:00",
  endTime: "2026-10-01T09:30:00",
  rrule: "FREQ=WEEKLY;INTERVAL=2",
  title: "Biweekly Payday Orbit",
};
const expandedBiweekly = expandRecurringEvents([biweeklyEvent], rangeStart, monthEnd);
assert(expandedBiweekly.length === 3, `Expected 3 biweekly occurrences in Oct, got ${expandedBiweekly.length}`);
assert(expandedBiweekly[0].date === "2026-10-01", "Biweekly occurrence 1 is Oct 1");
assert(expandedBiweekly[1].date === "2026-10-15", "Biweekly occurrence 2 is Oct 15");
assert(expandedBiweekly[2].date === "2026-10-29", "Biweekly occurrence 3 is Oct 29");

const biweeklyWithExdate: BaseCalendarEventItem = {
  ...biweeklyEvent,
  exdates: ["2026-10-15"],
};
const expandedWithExdate = expandRecurringEvents([biweeklyWithExdate], rangeStart, monthEnd);
assert(expandedWithExdate.length === 2, `Expected 2 occurrences after exdate exclusion, got ${expandedWithExdate.length}`);
assert(expandedWithExdate.every((e) => e.date !== "2026-10-15"), "Excluded occurrence Oct 15 is omitted");

console.log("\n====================================================");
console.log("🧪 5. Testing Calendar View Multi-Member & Layout Helpers");
console.log("====================================================");

assert(
  JSON.stringify(parseMemberIds('["mem_leo","mem_mia"]')) === JSON.stringify(["mem_leo", "mem_mia"]),
  "parseMemberIds parses JSON array"
);
const mockInhabitants = [
  { id: "mem_leo", color: "#8b5cf6" },
  { id: "mem_mia", color: "#f59e0b" },
];
const multiColors = getEventColors({ memberIds: ["mem_leo", "mem_mia"] }, mockInhabitants, "#ef4444");
assert(
  JSON.stringify(multiColors) === JSON.stringify(["#8b5cf6", "#f59e0b"]),
  "getEventColors resolves multiple inhabitant colors"
);
const familyColors = getEventColors({ memberIds: [] }, mockInhabitants, "#ef4444");
assert(familyColors[0] === "#ef4444", "getEventColors falls back to Whole-Family color when unassigned");

const splitBg = getEventBackgroundStyle(["#8b5cf6", "#f59e0b"], "30");
assert(splitBg.background.includes("linear-gradient"), "2-member event generates diagonal split gradient");

const sampleTimedEvents: CalendarEvent[] = [
  {
    id: "evt-1",
    memberId: "mem_leo",
    title: "Overlap A",
    date: "2026-10-14",
    time: "10:00 AM",
    startTime: "2026-10-14T10:00:00",
    endTime: "2026-10-14T11:00:00",
    duration: "1 hr",
    color: "#8b5cf6",
  },
  {
    id: "evt-2",
    memberId: "mem_mia",
    title: "Overlap B",
    date: "2026-10-14",
    time: "10:30 AM",
    startTime: "2026-10-14T10:30:00",
    endTime: "2026-10-14T11:30:00",
    duration: "1 hr",
    color: "#f59e0b",
  },
];
const positioned = layoutDayEvents(sampleTimedEvents, 64);
assert(positioned.length === 2, "layoutDayEvents positions both overlapping timed events");
assert(positioned[0].totalCols === 2 && positioned[1].totalCols === 2, "Overlapping events are placed in 2 columns");
assert(positioned[0].colIndex === 0 && positioned[1].colIndex === 1, "Overlapping events receive distinct column indices");
assert(getEventSortKey({ ...sampleTimedEvents[0], isAllDay: true }) === -1, "All-day events sort first (-1)");
assert(compareEventsByTime(sampleTimedEvents[0], sampleTimedEvents[1]) < 0, "10:00 AM sorts before 10:30 AM");
assert(parseEventTimeMinutes(sampleTimedEvents[0]).startMinutes === 600, "10:00 AM parses to 600 minutes");

console.log("\n====================================================");
console.log("🧪 6. Testing Two-Row Mobile KioskHeader Structure");
console.log("====================================================");

const kioskHeaderPath = path.resolve(__dirname, "../src/components/kiosk-header.tsx");
const kioskHeaderSource = fs.readFileSync(kioskHeaderPath, "utf-8");

assert(
  kioskHeaderSource.includes("flex-col md:flex-row"),
  "KioskHeader uses flex-col on mobile and md:flex-row on desktop for two-row mobile layout"
);
assert(
  kioskHeaderSource.includes('data-testid="kiosk-header-row-1"') &&
    kioskHeaderSource.includes('data-testid="kiosk-header-row-2"'),
  "KioskHeader defines distinct row-1 and row-2 containers for mobile mode"
);
assert(
  !kioskHeaderSource.includes("<span>{accessMode} Mode</span>"),
  "KioskHeader omits legacy PIN/Access Mode gate button in favor of direct editing"
);
assert(
  kioskHeaderSource.includes('data-testid="kiosk-clock-display"') &&
    kioskHeaderSource.includes("hidden sm:flex"),
  "KioskHeader hides redundant kiosk clock on <640px mobile phones where OS clock is visible"
);
assert(
  kioskHeaderSource.includes('data-testid="theme-picker-backdrop"') &&
    kioskHeaderSource.includes("fixed inset-0 bg-black/75 backdrop-blur-sm z-50 md:hidden"),
  "KioskHeader renders dedicated backdrop overlay for mobile theme picker modal dismissal"
);
assert(
  kioskHeaderSource.includes("w-full max-w-sm sm:max-w-md my-auto") &&
    kioskHeaderSource.includes("max-h-[85vh] overflow-y-auto"),
  "KioskHeader theme picker modal uses vertical auto-margins and viewport height constraints to prevent top clipping on mobile"
);
assert(
  kioskHeaderSource.includes("hidden md:block absolute top-12 right-0") &&
    kioskHeaderSource.includes("w-80 lg:w-96"),
  "KioskHeader theme picker reverts to localized absolute dropdown below button on desktop"
);
assert(
  kioskHeaderSource.includes('aria-label={t("theme.closeThemeStudio")}') &&
    TRANSLATIONS.en["theme.closeThemeStudio"] === "Close Theme Studio",
  "KioskHeader theme picker modal provides accessible close button"
);
assert(
  kioskHeaderSource.includes('data-testid="galaxy-account-switcher"') &&
    kioskHeaderSource.includes('data-testid="galaxy-account-section"') &&
    !kioskHeaderSource.includes("showUserMenu"),
  "KioskHeader consolidates Google Login / User Profile into the Galaxy & Account Hub dropdown to prevent mobile and desktop header clipping"
);
assert(
  kioskHeaderSource.includes('data-testid="galaxy-picker-backdrop"') &&
    kioskHeaderSource.includes('data-testid="locale-picker-backdrop"'),
  "KioskHeader renders mobile-safe centered modal backdrops for both Galaxy Hub and Language Switcher to prevent viewport clipping"
);

console.log("\n====================================================");
console.log("🧪 7. Testing Mobile Redesign (Split Month Agenda, FABs, Unified Chores Strip)");
console.log("====================================================");

const calendarViewPath = path.resolve(__dirname, "../src/components/calendar-view.tsx");
const calendarViewSource = fs.readFileSync(calendarViewPath, "utf-8");

assert(
  calendarViewSource.includes('data-testid="calendar-toolbar-row-1"') &&
    calendarViewSource.includes('data-testid="calendar-toolbar-row-2"'),
  "CalendarView condenses top controls into a 2-row toolbar (row-1 and row-2)"
);
assert(
  calendarViewSource.includes('data-testid="mobile-month-agenda"') &&
    calendarViewSource.includes("selectedAgendaDate"),
  "CalendarView renders a Split Month + Live Agenda lower pane on mobile (<640px)"
);
assert(
  calendarViewSource.includes('data-testid="mobile-add-event-fab"'),
  "CalendarView renders a thumb-zone Floating Action Button (FAB) for adding events on mobile"
);
assert(
  calendarViewSource.includes("sticky left-0 z-20"),
  "CalendarView Week View pins the Time Axis column with sticky left-0 z-20 during horizontal scroll"
);

const choresViewPath = path.resolve(__dirname, "../src/components/chores-view.tsx");
const choresViewSource = fs.readFileSync(choresViewPath, "utf-8");

assert(
  choresViewSource.includes('data-testid="chores-unified-filter-strip"'),
  "ChoresView combines member filter chips and star balances into a unified interactive strip"
);
assert(
  choresViewSource.includes('data-testid="mobile-add-chore-fab"'),
  "ChoresView renders a thumb-zone Floating Action Button (FAB) for adding chores on mobile"
);

// ==========================================
// 8. Testing Agent Auth & Bot Wall Stencil Helpers
// ==========================================
console.log("\n====================================================");
console.log("🧪 8. Testing Agent Auth & Bot Wall Stencil Helpers");
console.log("====================================================");

const {
  generateAgentPat,
  generateDeviceHandshakeCodes,
  hashSecret,
  isValidStencil16,
  decodeStencil16ToGrid,
  encodeGridToStencil16,
  sanitizeRune,
  STENCIL_PRESETS,
} = require("../src/lib/agent-auth");

// PAT Generation
const pat1 = generateAgentPat();
assert(pat1.rawToken.startsWith("jlight_ag_"), "PAT token starts with jlight_ag_ prefix");
assert(pat1.tokenHash === hashSecret(pat1.rawToken), "tokenHash is SHA-256 of rawToken");
assert(pat1.keyPrefix.startsWith("jlight_ag_"), "keyPrefix contains prefix");

// Device Handshake Codes
const hs = generateDeviceHandshakeCodes();
assert(hs.deviceCode.startsWith("jlight_dc_"), "deviceCode starts with jlight_dc_");
assert(/^BOT-\d{4}$/.test(hs.userCode), "userCode matches BOT-XXXX format");

// Stencil validation & roundtrip
assert(isValidStencil16(STENCIL_PRESETS.robot.hex), "Robot stencil hex is valid 64-char");
assert(!isValidStencil16("123"), "Short hex string is invalid stencil");
assert(!isValidStencil16(null), "Null is invalid stencil");

const robotGrid = decodeStencil16ToGrid(STENCIL_PRESETS.robot.hex);
assert(robotGrid.length === 16, "Grid has 16 rows");
assert(robotGrid[0].length === 16, "Grid has 16 columns");
const reEncoded = encodeGridToStencil16(robotGrid);
assert(reEncoded.toLowerCase() === STENCIL_PRESETS.robot.hex.toLowerCase(), "Roundtrip encode/decode preserves stencil hex");

// Rune Sanitization
assert(sanitizeRune("⚡") === "⚡", "Sanitizes rune emoji");
assert(sanitizeRune("") === "◈", "Empty string defaults to ◈");
assert(sanitizeRune(null) === "◈", "Null defaults to ◈");
assert(sanitizeRune("anything", true) === "∅", "Buffed status produces ∅");

// ==========================================
// 9. Testing High-Entropy CSPRNG Join Code Generation & Normalization
// ==========================================
console.log("\n====================================================");
console.log("🧪 9. Testing High-Entropy CSPRNG Join Code Generation & Normalization");
console.log("====================================================");

const { generateJoinCode, normalizeJoinCode } = require("../src/db/schema");

const code1 = generateJoinCode();
assert(
  /^GLX-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/.test(code1),
  `Join code matches 8-char format GLX-XXXX-XXXX (got ${code1})`
);
assert(code1.length === 13, "Join code total string length is 13 characters");

const sampleCodes = new Set();
for (let i = 0; i < 50; i++) {
  sampleCodes.add(generateJoinCode());
}
assert(sampleCodes.size === 50, "50 randomly generated join codes are strictly unique");

assert(
  normalizeJoinCode("8P9A2M4K") === "GLX-8P9A-2M4K",
  "normalizeJoinCode adds GLX- and chunks 8 unformatted characters"
);
assert(
  normalizeJoinCode("GLX8P9A2M4K") === "GLX-8P9A-2M4K",
  "normalizeJoinCode formats GLX-prefixed 8 unhyphenated characters"
);
assert(
  normalizeJoinCode("glx-8p9a-2m4k") === "GLX-8P9A-2M4K",
  "normalizeJoinCode uppercases lowercase hyphenated code"
);
assert(
  normalizeJoinCode("GLX7SZXX") === "GLX-7SZXX",
  "normalizeJoinCode preserves legacy 5-char codes"
);

// ==========================================
// 10. Testing Material Archetype Theme Engine & Hue-Preserving Member Colors
// ==========================================
console.log("\n====================================================");
console.log("🧪 10. Testing Material Archetype Theme Engine & Hue-Preserving Member Colors");
console.log("====================================================");

const {
  THEME_OPTIONS,
  resolveTheme,
  getThemeOption,
  adaptMemberColor,
} = require("../src/lib/theme");

assert(
  Array.isArray(THEME_OPTIONS) && THEME_OPTIONS.length === 10,
  `THEME_OPTIONS exposes all 10 curated palettes (got ${THEME_OPTIONS?.length})`
);

const creamyCount = THEME_OPTIONS.filter((t: { archetype: string }) => t.archetype === "creamy").length;
const oslCount = THEME_OPTIONS.filter((t: { archetype: string }) => t.archetype === "osl").length;
assert(
  creamyCount === 5 && oslCount === 5,
  `Theme Studio maintains a symmetric 5 Creamy + 5 OSL split (got ${creamyCount} + ${oslCount})`
);

const expectedThemes = [
  "mocha",
  "matcha",
  "oat",
  "latte",
  "christmas",
  "over-volt-blue",
  "yakuza-purple",
  "red-dragon",
  "neon-green",
  "north-pole",
];
for (const tid of expectedThemes) {
  const opt = getThemeOption(tid);
  assert(opt.id === tid, `getThemeOption('${tid}') resolves matching palette`);
  // Mother-Color Invariant: No pure #000000 or #ffffff in any palette token
  for (const [tokenKey, hexVal] of Object.entries(opt.palette)) {
    const lower = String(hexVal).toLowerCase();
    assert(
      lower !== "#000000" && lower !== "#ffffff",
      `Theme '${tid}' token '${tokenKey}' obeys Mother-Color rule (no pure black/white, got ${hexVal})`
    );
  }
}

assert(
  !THEME_OPTIONS.some((t: { id: string }) => t.id === "halloween"),
  "Retired 'halloween' (All Hallows) theme is removed from Theme Studio options"
);

const christmasOpt = getThemeOption("christmas");
assert(
  christmasOpt.archetype === "creamy" && !christmasOpt.isLight,
  "Nordic Yule ('christmas') uses Creamy Dark (Matte PBT) archetype"
);

const northPoleOpt = getThemeOption("north-pole");
assert(
  northPoleOpt.archetype === "osl" && !northPoleOpt.isLight && northPoleOpt.emoji === "🎅",
  "North Pole ('north-pole') uses Archetype B (OSL) dark holiday archetype"
);

assert(
  resolveTheme("milky-way") === "mocha",
  "Legacy 'milky-way' theme ID gracefully aliases to 'mocha'"
);
assert(
  resolveTheme("christmas") === "christmas",
  "'christmas' resolves to Nordic Yule Matte PBT theme"
);
assert(
  resolveTheme("north-pole") === "north-pole",
  "'north-pole' resolves to North Pole all-out holiday theme"
);
assert(
  resolveTheme("halloween") === "christmas",
  "Retired 'halloween' theme ID auto-migrates to 'christmas' (Nordic Yule)"
);
assert(
  resolveTheme("unknown-theme") === "mocha",
  "Unknown theme ID falls back to 'mocha'"
);

const globalsCssContent = fs.readFileSync(
  path.join(process.cwd(), "src/app/globals.css"),
  "utf-8"
);
assert(
  globalsCssContent.includes('[data-theme="christmas"]') &&
    globalsCssContent.includes('[data-theme="christmas"] body'),
  "globals.css defines Nordic Yule ('christmas') tokens and CSS-only bokeh atmosphere"
);
assert(
  globalsCssContent.includes('[data-theme="north-pole"]') &&
    globalsCssContent.includes('[data-theme="north-pole"] body') &&
    globalsCssContent.includes('[data-theme="north-pole"] .theme-today-badge') &&
    globalsCssContent.includes('[data-theme="north-pole"] .theme-focus-pill') &&
    globalsCssContent.includes("@keyframes np-snowfall") &&
    globalsCssContent.includes("@keyframes np-bulb-twinkle") &&
    globalsCssContent.includes("prefers-reduced-motion: reduce"),
  "globals.css defines North Pole ('north-pole') tokens, candy-cane/ornament styling, pure-CSS snow & garland animations, and prefers-reduced-motion fallback"
);

const spiritOverlayContent = fs.readFileSync(
  path.join(process.cwd(), "src/components/christmas-spirit-overlay.tsx"),
  "utf-8"
);
assert(
  spiritOverlayContent.includes('activeTheme !== "north-pole"') &&
    spiritOverlayContent.includes("pointer-events-none") &&
    spiritOverlayContent.includes('aria-hidden="true"') &&
    spiritOverlayContent.includes("z-[45]") &&
    !spiritOverlayContent.includes("requestAnimationFrame"),
  "ChristmasSpiritOverlay renders only for 'north-pole', uses pointer-events-none, aria-hidden, z-[45] garland, and avoids JS animation loops"
);

const homePageContent = fs.readFileSync(
  path.join(process.cwd(), "src/app/page.tsx"),
  "utf-8"
);
assert(
  !homePageContent.includes("border-cyan-500/40 px-3 py-1.5 text-xs flex flex-wrap items-center justify-between gap-2 shrink-0 z-50") &&
    !homePageContent.includes("border-purple-500/40 px-3 py-1.5 text-center text-xs flex items-center justify-center gap-2 sm:gap-3 shrink-0 z-50"),
  "Ephemeral Comet and Sandbox Demo banners stay below z-[45] North Pole garland and z-50 NightSleepOverlay"
);

// Hue-preserving member color adaptation check
function hexToHue(hex: string): number {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return h * 360;
}

function hueDistance(h1: number, h2: number): number {
  const diff = Math.abs(h1 - h2) % 360;
  return diff > 180 ? 360 - diff : diff;
}

const rawEmerald = "#10b981"; // Family member green
const rawHue = hexToHue(rawEmerald);

const mochaGreen = adaptMemberColor(rawEmerald, "mocha");
const christmasGreen = adaptMemberColor(rawEmerald, "christmas");
const northPoleGreen = adaptMemberColor(rawEmerald, "north-pole");
const latteGreen = adaptMemberColor(rawEmerald, "latte");
const oslGreen = adaptMemberColor(rawEmerald, "over-volt-blue");

assert(
  hueDistance(rawHue, hexToHue(mochaGreen)) < 18,
  `Creamy Dark ('mocha') preserves green semantic hue (${rawEmerald} -> ${mochaGreen})`
);
assert(
  hueDistance(rawHue, hexToHue(christmasGreen)) < 18,
  `Creamy Dark ('christmas') preserves green semantic hue (${rawEmerald} -> ${christmasGreen})`
);
assert(
  hueDistance(rawHue, hexToHue(northPoleGreen)) < 18,
  `Holiday OSL ('north-pole') preserves green semantic hue (${rawEmerald} -> ${northPoleGreen})`
);
assert(
  hueDistance(rawHue, hexToHue(latteGreen)) < 18,
  `Creamy Daylight ('latte') preserves green semantic hue (${rawEmerald} -> ${latteGreen})`
);
assert(
  hueDistance(rawHue, hexToHue(oslGreen)) < 18,
  `Cyberpunk OSL ('over-volt-blue') preserves green semantic hue (${rawEmerald} -> ${oslGreen})`
);
assert(
  mochaGreen !== latteGreen &&
    latteGreen !== oslGreen &&
    christmasGreen !== oslGreen &&
    christmasGreen !== northPoleGreen,
  `Member color materiality adapts distinctly across Creamy Dark (${mochaGreen}, ${christmasGreen}), Daylight (${latteGreen}), OSL (${oslGreen}), and North Pole (${northPoleGreen})`
);

console.log("\n====================================================");
console.log("☄️  7. Testing Ephemeral Comet Codes & RFC 5545 .ics Portability");
console.log("====================================================");

const cometCode = generateCometCode();
assert(
  /^CMT-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/.test(cometCode),
  `generateCometCode() produces valid CMT-XXXX-XXXX format (${cometCode})`
);
assert(
  normalizeJoinCode("cmt8p9a2m4k") === "CMT-8P9A-2M4K",
  "normalizeJoinCode() normalizes unhyphenated CMT code to CMT-8P9A-2M4K"
);
const cometSlug = generateCometSlug("Q4 Product Launch & Sync!");
assert(
  cometSlug.startsWith("q4-product-launch-sync-") && cometSlug.length > 24,
  `generateCometSlug() generates URL-safe slug (${cometSlug})`
);

assert(
  escapeIcsText("Meeting; Room A, Floor 2\nBring notes") ===
    "Meeting\\; Room A\\, Floor 2\\nBring notes",
  "escapeIcsText() escapes semicolons, commas, and newlines per RFC 5545"
);

const longLine = "DESCRIPTION:" + "A".repeat(100);
const folded = foldIcsLine(longLine);
assert(
  folded.includes("\r\n ") && folded.split("\r\n")[0].length === 75,
  "foldIcsLine() folds lines > 75 chars with CRLF + space"
);

assert(
  formatIcsDateTime("2026-10-25T14:30:00", false) === "20261025T143000",
  "formatIcsDateTime() formats timed ISO event to YYYYMMDDTHHMMSS"
);
assert(
  formatIcsDateTime("2026-10-25T00:00:00", true) === "20261025" &&
    formatIcsAllDayEndExclusive("2026-10-25T23:59:59") === "20261026",
  "All-day .ics DTSTART/DTEND uses exclusive next-day end date (20261025 -> 20261026)"
);

const sampleIcsEvents = [
  {
    id: "evt_kickoff",
    title: "Sprint Kickoff, Team A",
    description: "Align on Q4 deliverables",
    location: "Zoom / Orbit Room",
    startTime: "2026-11-02T10:00:00",
    endTime: "2026-11-02T11:00:00",
    isAllDay: false,
    memberId: "mem_alex",
  },
  {
    id: "evt_standup",
    title: "Daily Standup",
    startTime: "2026-11-02T09:00:00",
    endTime: "2026-11-02T09:15:00",
    isAllDay: false,
    rrule: "FREQ=DAILY",
    exdates: ["2026-11-04"],
    memberId: "mem_alex",
  },
  {
    id: "evt_outside",
    title: "December Retro",
    startTime: "2026-12-15T15:00:00",
    endTime: "2026-12-15T16:00:00",
    isAllDay: false,
    memberId: "mem_sam",
  },
];

const windowExpanded = filterEventsForTimeWindow(sampleIcsEvents, {
  startDate: "2026-11-02",
  endDate: "2026-11-05",
  mode: "expanded",
});
// Kickoff on Nov 2 + Daily Standup on Nov 2, Nov 3, Nov 5 (Nov 4 excluded via exdates!) = 4 events; Dec 15 excluded
assert(
  windowExpanded.length === 4 &&
    !windowExpanded.some((e) => e.startTime.startsWith("2026-11-04")) &&
    !windowExpanded.some((e) => e.id === "evt_outside"),
  `filterEventsForTimeWindow() expands recurring events inside [2026-11-02, 2026-11-05] and respects exdates (got ${windowExpanded.length})`
);

const icsDoc = generateIcsCalendar(sampleIcsEvents, {
  calendarName: "Q4 Sprint Comet",
  startDate: "2026-11-02",
  endDate: "2026-11-05",
  mode: "expanded",
  participants: [{ id: "mem_alex", displayName: "Alex" }],
});

assert(
  icsDoc.startsWith("BEGIN:VCALENDAR\r\n") &&
    icsDoc.includes("X-WR-CALNAME:Q4 Sprint Comet\r\n") &&
    icsDoc.includes("SUMMARY:Sprint Kickoff\\, Team A\r\n") &&
    icsDoc.includes("CATEGORIES:Alex\r\n") &&
    icsDoc.trimEnd().endsWith("END:VCALENDAR"),
  "generateIcsCalendar() emits valid RFC 5545 VCALENDAR with escaped summaries and participant categories"
);

const gcalUrl = buildGoogleCalendarTemplateUrl(sampleIcsEvents[0]);
assert(
  gcalUrl.startsWith("https://calendar.google.com/calendar/render?") &&
    gcalUrl.includes("dates=20261102T100000%2F20261102T110000"),
  "buildGoogleCalendarTemplateUrl() generates valid 1-click Google Calendar template link"
);

// Unescaping
assert(
  unescapeIcsText("Line 1\\nLine 2\\, with comma\\; and semicolon\\\\backslash") ===
    "Line 1\nLine 2, with comma; and semicolon\\backslash",
  "unescapeIcsText() unescapes newlines, commas, semicolons, and backslashes per RFC 5545"
);

// Date parsing
const parsedAllDayDate = parseIcsDate("20261025", { VALUE: "DATE" });
assert(
  parsedAllDayDate.isAllDay === true &&
    parsedAllDayDate.dateStr === "2026-10-25" &&
    parsedAllDayDate.isoString === "2026-10-25T00:00:00",
  "parseIcsDate() parses 8-digit date with VALUE=DATE as all-day"
);

const parsedTimedDate = parseIcsDate("20261025T143000Z");
assert(
  parsedTimedDate.isAllDay === false &&
    parsedTimedDate.dateStr === "2026-10-25" &&
    parsedTimedDate.isoString === "2026-10-25T14:30:00",
  "parseIcsDate() parses UTC datetime to ISO format"
);

// Duration parsing
assert(
  parseIcsDurationMinutes("PT1H30M") === 90 &&
    parseIcsDurationMinutes("PT45M") === 45 &&
    parseIcsDurationMinutes("P1D") === 1440,
  "parseIcsDurationMinutes() parses hours, minutes, and days to minutes"
);

// Calendar parsing
const sampleIcsContent = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "PRODID:-//Sample Org//Test Calendar//EN",
  "X-WR-CALNAME:Starlight Academy Schedule",
  "X-WR-CALDESC:School terms and events",
  "BEGIN:VEVENT",
  "UID:school_gym_001@academy.org",
  "SUMMARY:Gym Class\\, 5th Grade",
  "DESCRIPTION:Bring sneakers and water bottle.\\nLockers provided.",
  "LOCATION:Gymnasium B",
  "URL:https://academy.org/gym",
  "STATUS:CONFIRMED",
  "PRIORITY:1",
  "TRANSP:OPAQUE",
  "CLASS:PUBLIC",
  "GEO:37.386013;-122.082932",
  "ORGANIZER;CN=Coach Carter:mailto:carter@academy.org",
  "ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;CN=Leo:mailto:leo@jlight.test",
  "DTSTART:20261103T133000",
  "DTEND:20261103T143000",
  "CATEGORIES:School,Physical Education",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:school_holiday_002@academy.org",
  "SUMMARY:Veterans Day Observance",
  "DTSTART;VALUE=DATE:20261111",
  "DTEND;VALUE=DATE:20261112",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:school_band_003@academy.org",
  "SUMMARY:Weekly Band Practice",
  "DTSTART:20261104T153000",
  "DURATION:PT1H",
  "RRULE:FREQ=WEEKLY;BYDAY=WE",
  "EXDATE:20261125T153000",
  "BEGIN:VALARM",
  "ACTION:DISPLAY",
  "DESCRIPTION:Reminder",
  "TRIGGER:-PT15M",
  "END:VALARM",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

const parsedCal = parseIcsCalendar(sampleIcsContent);
assert(
  parsedCal.calendarName === "Starlight Academy Schedule" &&
    parsedCal.description === "School terms and events" &&
    parsedCal.events.length === 3,
  `parseIcsCalendar() parses calendar metadata and all 3 events (got ${parsedCal.events.length})`
);

const gymEvt = parsedCal.events.find((e) => e.externalUid === "school_gym_001@academy.org");
assert(
  gymEvt !== undefined &&
    gymEvt.title === "Gym Class, 5th Grade" &&
    gymEvt.description === "Bring sneakers and water bottle.\nLockers provided." &&
    gymEvt.location === "Gymnasium B" &&
    gymEvt.startTime === "2026-11-03T13:30:00" &&
    gymEvt.endTime === "2026-11-03T14:30:00" &&
    gymEvt.isAllDay === false &&
    gymEvt.url === "https://academy.org/gym" &&
    gymEvt.status === "CONFIRMED" &&
    gymEvt.priority === 1 &&
    gymEvt.transparency === "OPAQUE" &&
    gymEvt.classification === "PUBLIC" &&
    gymEvt.geo === "37.386013;-122.082932" &&
    gymEvt.organizer?.name === "Coach Carter" &&
    gymEvt.organizer?.email === "carter@academy.org" &&
    gymEvt.attendees?.[0]?.name === "Leo" &&
    gymEvt.attendees?.[0]?.email === "leo@jlight.test" &&
    gymEvt.attendees?.[0]?.status === "ACCEPTED",
  "parseIcsCalendar() parses URL, STATUS, PRIORITY, TRANSP, CLASS, GEO, ORGANIZER, and ATTENDEE"
);

const holidayEvt = parsedCal.events.find((e) => e.externalUid === "school_holiday_002@academy.org");
assert(
  holidayEvt !== undefined &&
    holidayEvt.title === "Veterans Day Observance" &&
    holidayEvt.isAllDay === true &&
    holidayEvt.startTime === "2026-11-11T00:00:00" &&
    holidayEvt.endTime === "2026-11-11T23:59:59",
  "parseIcsCalendar() adjusts exclusive next-day all-day DTEND to inclusive 23:59:59"
);

const bandEvt = parsedCal.events.find((e) => e.externalUid === "school_band_003@academy.org");
assert(
  bandEvt !== undefined &&
    bandEvt.title === "Weekly Band Practice" &&
    bandEvt.rrule === "FREQ=WEEKLY;BYDAY=WE" &&
    Array.isArray(bandEvt.exdates) &&
    bandEvt.exdates.includes("2026-11-25") &&
    bandEvt.endTime === "2026-11-04T16:30:00" &&
    bandEvt.alarms?.[0]?.trigger === "-PT15M" &&
    bandEvt.alarms?.[0]?.action === "DISPLAY" &&
    bandEvt.alarms?.[0]?.description === "Reminder",
  "parseIcsCalendar() parses DURATION, RRULE, EXDATE, and VALARM"
);

// Round-trip verification: generateIcsCalendar -> parseIcsCalendar
const richEvent = {
  id: "evt_rich",
  title: "Parent Teacher Conference",
  startTime: "2026-11-03T16:00:00",
  endTime: "2026-11-03T16:30:00",
  url: "https://meet.google.com/abc-defg-hij",
  status: "CONFIRMED",
  priority: 2,
  transparency: "OPAQUE",
  classification: "PRIVATE",
  geo: "40.7128;-74.0060",
  organizer: { name: "Principal Vance", email: "vance@school.org" },
  attendees: [{ name: "Alice", email: "alice@jlight.test", status: "ACCEPTED" }],
  alarms: [{ trigger: "-PT30M", action: "DISPLAY", description: "Meeting soon" }],
};

const richDoc = generateIcsCalendar([richEvent], {
  calendarName: "Rich Export",
  startDate: "2026-11-03",
  endDate: "2026-11-03",
});
const richParsed = parseIcsCalendar(richDoc);
assert(
  richParsed.events.length === 1 &&
    richParsed.events[0].url === "https://meet.google.com/abc-defg-hij" &&
    richParsed.events[0].status === "CONFIRMED" &&
    richParsed.events[0].priority === 2 &&
    richParsed.events[0].classification === "PRIVATE" &&
    richParsed.events[0].organizer?.name === "Principal Vance" &&
    richParsed.events[0].attendees?.[0]?.name === "Alice" &&
    richParsed.events[0].alarms?.[0]?.trigger === "-PT30M",
  "generateIcsCalendar() and parseIcsCalendar() provide lossless round-trip for all RFC 5545 properties"
);

// Round-trip verification: generateIcsCalendar -> parseIcsCalendar
const roundTripDoc = generateIcsCalendar(sampleIcsEvents, {
  calendarName: "Roundtrip Test",
  startDate: "2026-11-02",
  endDate: "2026-11-05",
  mode: "rrule",
});
const roundTripParsed = parseIcsCalendar(roundTripDoc);
assert(
  roundTripParsed.events.length === 2 &&
    roundTripParsed.events.some((e) => e.title === "Sprint Kickoff, Team A") &&
    roundTripParsed.events.some((e) => e.title === "Daily Standup" && e.rrule?.includes("FREQ=DAILY")),
  "Round-trip RFC 5545 export and import preserves event titles and recurrence rules"
);

// Verification of ImportCalendarModal theme and member color inheritance
const importModalPath = path.resolve(__dirname, "../src/components/import-calendar-modal.tsx");
assert(fs.existsSync(importModalPath), "import-calendar-modal.tsx exists");
const importModalContent = fs.readFileSync(importModalPath, "utf-8");
assert(
  importModalContent.includes("adaptMemberColor") &&
    importModalContent.includes("useActiveTheme"),
  "ImportCalendarModal imports adaptMemberColor and useActiveTheme"
);
assert(
  importModalContent.includes("borderLeftColor: activeMemberColor") &&
    importModalContent.includes("activeMemberColor"),
  "ImportCalendarModal binds selected member's theme-adapted color to dropdown border and badge"
);
assert(
  !importModalContent.includes("bg-cosmos-canvas"),
  "ImportCalendarModal eliminates invalid bg-cosmos-canvas class in favor of valid theme tokens"
);

// ====================================================
// 🤖 9. Testing CI Code Reviewer Workflow & Small Device UI/UX Lens
// ====================================================
console.log(
  "\n====================================================\n🤖 9. Testing CI Code Reviewer Configuration & UI/UX Lens\n===================================================="
);

const workflowPath = path.resolve(__dirname, "../.github/workflows/code-review.yml");
assert(fs.existsSync(workflowPath), ".github/workflows/code-review.yml exists");
const workflowContent = fs.readFileSync(workflowPath, "utf-8");
assert(
  workflowContent.includes("uses: tomasmed/ci-code-reviewer@master") || workflowContent.includes("uses: tomasmed/ci-code-reviewer@v1"),
  "Workflow invokes tomasmed/ci-code-reviewer action"
);
assert(
  workflowContent.includes('model: "gemini/gemini-helium"'),
  "Workflow configures gemini/gemini-helium as the CI Code Reviewer model"
);
assert(
  workflowContent.includes("pull_request:") &&
    workflowContent.includes("pull-requests: write"),
  "Workflow configures pull_request trigger with pull-requests: write permissions"
);

const configPath = path.resolve(__dirname, "../.ci-reviewer.yml");
assert(fs.existsSync(configPath), ".ci-reviewer.yml configuration file exists");
const configContent = fs.readFileSync(configPath, "utf-8");
assert(
  configContent.includes('model: "gemini/gemini-helium"'),
  ".ci-reviewer.yml configures gemini/gemini-helium as default LLM model"
);
assert(
  configContent.includes("small_device_ui_ux"),
  ".ci-reviewer.yml defines dedicated 'small_device_ui_ux' review lens"
);
assert(
  configContent.includes("48px x 48px") &&
    configContent.includes("docs/adr/0013-recurring-events-and-mobile-touch-ux.md") &&
    configContent.includes("docs/adr/0019-hosted-service-first-agpl-and-pin-gate-removal.md"),
  ".ci-reviewer.yml lens checks 48px touch targets and injects ADR 0013 and ADR 0019 context"
);
assert(
  !configContent.includes("Suppress or disable destructive actions, configuration, and editing when in kid mode."),
  ".ci-reviewer.yml does not enforce removed UI kid-mode gate (ADR 0019)"
);

const markdownLensPath = path.resolve(__dirname, "../.ci-reviewer/lenses/small-device-ui-ux.md");
assert(fs.existsSync(markdownLensPath), ".ci-reviewer/lenses/small-device-ui-ux.md markdown lens exists");
const markdownLensContent = fs.readFileSync(markdownLensPath, "utf-8");
assert(
  markdownLensContent.includes("name: small_device_ui_ux") &&
    markdownLensContent.includes("Lead UI/UX Designer and Mobile Interaction Specialist") &&
    markdownLensContent.includes("docs/adr/0019-hosted-service-first-agpl-and-pin-gate-removal.md"),
  "Markdown lens contains frontmatter, specialized UI/UX persona prompt, and ADR 0019 context"
);

// ====================================================
// 🖼️ 10. Testing Photo Screensaver Connectors & Kiosk Cache Engine
// ====================================================
console.log(
  "\n====================================================\n🖼️ 10. Testing Photo Screensaver Connectors & Kiosk Cache Engine\n===================================================="
);

const defaultPhotoCfg = parseScreensaverConfig(null);
assert(
  defaultPhotoCfg.provider === "sample" &&
    defaultPhotoCfg.maxCachedPhotos === 15 &&
    defaultPhotoCfg.portraitFillMode === "blur" &&
    defaultPhotoCfg.transitionDurationMs === 2500,
  "parseScreensaverConfig() defaults to 15 maxCachedPhotos, 'blur' portrait fill, and 2500ms gentle fade"
);

const clampedCfg = parseScreensaverConfig({
  maxCachedPhotos: 999,
  slideIntervalSeconds: 2,
  transitionDurationMs: 9000,
  brightnessPercent: 10,
  immichApiKey: "secret-immich-key",
});
assert(
  clampedCfg.maxCachedPhotos === 50 &&
    clampedCfg.slideIntervalSeconds === 8 &&
    clampedCfg.transitionDurationMs === 5000 &&
    clampedCfg.brightnessPercent === 40,
  "parseScreensaverConfig() clamps cache limits, interval, transition duration, and brightness to safe bounds"
);

const maskedCfg = maskScreensaverConfig(clampedCfg);
assert(
  maskedCfg.immichApiKey === "" && maskedCfg.hasImmichApiKey === true,
  "maskScreensaverConfig() strips raw immichApiKey and sets hasImmichApiKey=true"
);

const mergedCfg = mergeScreensaverConfigUpdate(clampedCfg, {
  albumName: "Summer 2026",
  immichApiKey: "••••••••",
});
assert(
  mergedCfg.immichApiKey === "secret-immich-key" &&
    mergedCfg.albumName === "Summer 2026",
  "mergeScreensaverConfigUpdate() preserves existing API key when masked placeholder is submitted"
);

// Google Photos URL validation & 1080p URL rewriting
assert(
  validateGooglePhotosShareUrl("https://photos.app.goo.gl/AbCdEf123456").valid === true,
  "validateGooglePhotosShareUrl() accepts https://photos.app.goo.gl/... short links"
);
assert(
  validateGooglePhotosShareUrl("https://photos.google.com/share/AF1Qip_test?key=xyz").valid === true,
  "validateGooglePhotosShareUrl() accepts https://photos.google.com/share/... links"
);
assert(
  validateGooglePhotosShareUrl("https://evil.example.com/share/123").valid === false,
  "validateGooglePhotosShareUrl() rejects non-Google domains"
);
assert(
  toGooglePhotos1080pUrl("https://lh3.googleusercontent.com/pw/AP1GczTestPhoto1234567890=w4000-h3000") ===
    "https://lh3.googleusercontent.com/pw/AP1GczTestPhoto1234567890=w1920-h1080",
  "toGooglePhotos1080pUrl() strips original dimensions and caps resolution at =w1920-h1080"
);

// Extract Google Photos from Shared Album HTML
const mockGoogleAlbumHtml = `
  <script>
    AF_initDataCallback({key: 'ds:1', data: [
      ["https://lh3.googleusercontent.com/pw/AP1GczLandscapePhotoAsset1234567890", 4032, 3024],
      ["https://lh3.googleusercontent.com/pw/AP1GczPortraitPhotoAsset0987654321", 2160, 3840],
      ["https://lh3.googleusercontent.com/a/ACg8ocTinyProfileAvatarIcon12345678", 64, 64]
    ]});
  </script>
`;
const extractedGoogle = extractGooglePhotosFromHtml(mockGoogleAlbumHtml, 15);
assert(
  extractedGoogle.length === 2,
  `extractGooglePhotosFromHtml() extracts album photos and ignores tiny avatar icons (got ${extractedGoogle.length})`
);
assert(
  extractedGoogle[0].url.endsWith("=w1920-h1080") &&
    extractedGoogle[0].isPortrait === false,
  "First extracted Google Photo is 1080p landscape"
);
assert(
  extractedGoogle[1].url.endsWith("=w1920-h1080") &&
    extractedGoogle[1].isPortrait === true,
  "Second extracted Google Photo is detected as portrait (2160x3840)"
);

// Immich Share Link & SSRF validation
assert(
  validateExternalConnectorUrl("http://169.254.169.254/latest/meta-data").valid === false,
  "validateExternalConnectorUrl() blocks AWS/cloud metadata SSRF address"
);
const parsedImmichShare = parseImmichShareLink(
  "https://immich.myfamily.org/share/k9X2mP8qL4zR"
);
assert(
  parsedImmichShare.valid === true &&
    parsedImmichShare.baseUrl === "https://immich.myfamily.org" &&
    parsedImmichShare.shareKey === "k9X2mP8qL4zR",
  "parseImmichShareLink() extracts base origin and share key"
);

const normalizedImmich = normalizeImmichAssets(
  {
    assets: [
      {
        id: "asset-img-1",
        type: "IMAGE",
        exifInfo: {
          exifImageWidth: 1080,
          exifImageHeight: 1920,
          description: "Beach Sunset",
        },
      },
      {
        id: "asset-vid-2",
        type: "VIDEO",
        originalMimeType: "video/mp4",
      },
    ],
  },
  "galaxy_sol_family",
  15
);
assert(
  normalizedImmich.length === 1 &&
    normalizedImmich[0].id === "immich-asset-img-1" &&
    normalizedImmich[0].isPortrait === true &&
    normalizedImmich[0].url.includes("/api/photos/proxy?galaxyId=galaxy_sol_family&assetId=asset-img-1"),
  "normalizeImmichAssets() filters out videos, detects portrait images, and builds proxy URLs"
);

const upstreamThumb = buildImmichUpstreamThumbnailUrl(
  parseScreensaverConfig({
    provider: "immich",
    immichShareUrl: "https://immich.myfamily.org/share/k9X2mP8qL4zR",
  }),
  "asset-img-1"
);
assert(
  Boolean(
    upstreamThumb &&
      upstreamThumb.url ===
        "https://immich.myfamily.org/api/assets/asset-img-1/thumbnail?size=preview&key=k9X2mP8qL4zR"
  ),
  "buildImmichUpstreamThumbnailUrl() builds 1080p size=preview thumbnail URL with share key"
);

// Rotation cap test
const manyPhotos = Array.from({ length: 30 }, (_, i) => ({
  id: `p-${i}`,
  url: `https://example.com/photo-${i}.jpg`,
  provider: "sample" as const,
}));
const cappedSelection = selectPhotosForRotation(manyPhotos, 12, true, 42);
assert(
  cappedSelection.length === 12,
  "selectPhotosForRotation() strictly caps playlist to maxCachedPhotos (12)"
);

// Verify ScreensaverView UI implementation
const screensaverViewPath = path.resolve(
  __dirname,
  "../src/components/screensaver-view.tsx"
);
const screensaverViewSource = fs.readFileSync(screensaverViewPath, "utf-8");
assert(
  !screensaverViewSource.includes("animate-pulse"),
  "ScreensaverView removes harsh 'animate-pulse' dimming effect in favor of gentle crossfades"
);
assert(
  screensaverViewSource.includes("blur-2xl") &&
    screensaverViewSource.includes("object-contain"),
  "ScreensaverView renders blurred ambient backdrop fill (blur-2xl) behind uncropped portrait photos"
);
assert(
  screensaverViewSource.includes("window.caches.open") &&
    screensaverViewSource.includes("jlight-screensaver-images-v1"),
  "ScreensaverView caches images locally in browser CacheStorage for zero ongoing server compute"
);
assert(
  screensaverViewSource.includes("useActiveTheme") &&
    screensaverViewSource.includes("bg-cosmos-card") &&
    screensaverViewSource.includes("border-cosmos-border") &&
    screensaverViewSource.includes("theme-focus-pill") &&
    screensaverViewSource.includes('t("screensaver.title")') &&
    TRANSLATIONS.en["screensaver.title"] === "Family Photo Frame",
  "ScreensaverView applies active theme tokens and humanized end-user copy to the photo frame modal"
);

// ---------------------------------------------------------------------------
// 15. Open-Source AGPLv3 License & ADR 0019 Documentation Hygiene Verification
// ---------------------------------------------------------------------------
console.log("\n📜 [15] Testing AGPLv3 License, ADR 0019 & Documentation Hygiene...");

const licensePath = path.resolve(__dirname, "../LICENSE");
assert(fs.existsSync(licensePath), "Repository root contains a LICENSE file");
const licenseText = fs.readFileSync(licensePath, "utf-8");
assert(
  licenseText.includes("GNU AFFERO GENERAL PUBLIC LICENSE") &&
    licenseText.includes("Version 3, 19 November 2007") &&
    licenseText.includes("13. Remote Network Interaction"),
  "LICENSE contains the official GNU Affero General Public License v3.0 (AGPLv3) text"
);

const adr0019Path = path.resolve(
  __dirname,
  "../docs/adr/0019-hosted-service-first-agpl-and-pin-gate-removal.md"
);
assert(
  fs.existsSync(adr0019Path),
  "ADR 0019 (Hosted Cloud Service First, AGPLv3, and UI PIN Gate Removal) exists in docs/adr/"
);
const adr0019Text = fs.readFileSync(adr0019Path, "utf-8");
assert(
  adr0019Text.includes("GNU Affero General Public License v3.0 (AGPL-3.0)") &&
    adr0019Text.includes("Hosted Cloud Service First") &&
    adr0019Text.includes("Supersedes ADR 0002"),
  "ADR 0019 documents Hosted Cloud Service First architecture, AGPLv3 licensing, and superseding ADR 0002 UI PIN gate"
);

const layoutPath = path.resolve(__dirname, "../src/app/layout.tsx");
const layoutSource = fs.readFileSync(layoutPath, "utf-8");
assert(
  layoutSource.includes("open-source, cloud-synced smart calendar") &&
    !layoutSource.includes("in-house, local-first"),
  "src/app/layout.tsx metadata reflects open-source, cloud-synced architecture"
);

const readmePath = path.resolve(__dirname, "../README.md");
const readmeText = fs.readFileSync(readmePath, "utf-8");
assert(
  readmeText.includes("GNU Affero General Public License v3.0 (AGPL-3.0)") &&
    readmeText.includes("0019-hosted-service-first-agpl-and-pin-gate-removal.md"),
  "README.md references AGPLv3 license and ADR 0019"
);

// ---------------------------------------------------------------------------
// 16. Security & Privacy Hardening Verification (/api/members & AUTH_SECRET)
// ---------------------------------------------------------------------------
console.log("\n🔒 [16] Testing /api/members Privacy Scoping & Production AUTH_SECRET Guard...");

const authSourcePath = path.resolve(__dirname, "../src/auth.ts");
const authSource = fs.readFileSync(authSourcePath, "utf-8");
assert(
  !authSource.includes("jlight-calendar-secret-default-key-change-in-production") &&
    authSource.includes("resolveAuthSecret") &&
    authSource.includes("crypto.randomBytes(32).toString(\"hex\")"),
  "src/auth.ts removes static production fallback secret and uses resolveAuthSecret() with CSPRNG fallback"
);

const membersApiPath = path.resolve(__dirname, "../src/app/api/members/route.ts");
const membersApiSource = fs.readFileSync(membersApiPath, "utf-8");
assert(
  membersApiSource.includes("resolveRequestActor") &&
    membersApiSource.includes("verifyActorGalaxyAccess") &&
    membersApiSource.includes("eq(galaxyMembers.galaxyId, galaxyId)"),
  "src/app/api/members/route.ts enforces verifyActorGalaxyAccess and scopes queries by galaxyId"
);

// ---------------------------------------------------------------------------
// 17. Multi-Day All-Day Events, Spanning Lane Packing & +N More Overflow
// ---------------------------------------------------------------------------
console.log("\n🏖️ [17] Testing Multi-Day All-Day Events, Spanning Lanes & Overflow...");

const multiDayTimes = computeEventTimes("2026-07-10", "00:00", 60, true, "2026-07-14");
assert(
  multiDayTimes.startTimeISO === "2026-07-10T00:00:00" &&
    multiDayTimes.endTimeISO === "2026-07-14T23:59:59",
  "computeEventTimes produces inclusive local start/end timestamps for multi-day all-day events"
);

const clampedTimes = computeEventTimes("2026-07-10", "00:00", 60, true, "2026-07-08");
assert(
  clampedTimes.endTimeISO === "2026-07-10T23:59:59",
  "computeEventTimes clamps endDate < startDate back to startDate"
);

const vacationEvt: BaseCalendarEventItem = {
  id: "evt_vac_1",
  title: "Hawaii Vacation",
  date: "2026-07-10",
  time: "All Day",
  startTime: "2026-07-10T00:00:00",
  endTime: "2026-07-14T23:59:59",
  isAllDay: true,
};

assert(
  getEventEndDate(vacationEvt) === "2026-07-14",
  "getEventEndDate extracts inclusive end date for multi-day all-day event"
);
assert(
  getEventSpanDays("2026-07-10", "2026-07-14") === 5,
  "getEventSpanDays computes 5 inclusive days for Jul 10–14"
);
assert(
  isMultiDayAllDayEvent(vacationEvt) === true,
  "isMultiDayAllDayEvent identifies multi-day all-day event"
);
assert(
  eventCoversDate(vacationEvt, "2026-07-09") === false &&
    eventCoversDate(vacationEvt, "2026-07-10") === true &&
    eventCoversDate(vacationEvt, "2026-07-12") === true &&
    eventCoversDate(vacationEvt, "2026-07-14") === true &&
    eventCoversDate(vacationEvt, "2026-07-15") === false,
  "eventCoversDate matches every inclusive day of a multi-day span"
);
assert(
  getMultiDayProgressLabel(vacationEvt, "2026-07-12") === "Day 3 of 5" &&
    getMultiDayProgressLabel(vacationEvt, "2026-07-15") === null,
  "getMultiDayProgressLabel formats 'Day X of Y' for covered dates"
);

// Spanning lane packing & week-boundary clipping
const julWeek = [
  "2026-07-06", // Mon (0)
  "2026-07-07", // Tue (1)
  "2026-07-08", // Wed (2)
  "2026-07-09", // Thu (3)
  "2026-07-10", // Fri (4)
  "2026-07-11", // Sat (5)
  "2026-07-12", // Sun (6)
];
const spanningTestEvents: BaseCalendarEventItem[] = [
  {
    id: "span_prev",
    title: "Grandparents Visit",
    date: "2026-07-04",
    time: "All Day",
    startTime: "2026-07-04T00:00:00",
    endTime: "2026-07-08T23:59:59",
    isAllDay: true,
  },
  vacationEvt,
  {
    id: "span_camp",
    title: "Summer Camp",
    date: "2026-07-07",
    time: "All Day",
    startTime: "2026-07-07T00:00:00",
    endTime: "2026-07-11T23:59:59",
    isAllDay: true,
  },
  {
    id: "span_overflow",
    title: "School Holiday",
    date: "2026-07-10",
    time: "All Day",
    startTime: "2026-07-10T00:00:00",
    endTime: "2026-07-10T23:59:59",
    isAllDay: true,
  },
];

const cappedLayout = layoutSpanningWeekEvents(spanningTestEvents, julWeek, 2);
assert(
  cappedLayout.visibleLaneCount === 2 && cappedLayout.totalLaneCount === 3,
  "layoutSpanningWeekEvents caps visibleLaneCount at 2 while tracking totalLaneCount=3"
);
const prevSeg = cappedLayout.visibleSegments.find((s) => s.event.id === "span_prev");
const vacSeg = cappedLayout.visibleSegments.find((s) => s.event.id === "evt_vac_1");
assert(
  Boolean(prevSeg && prevSeg.startCol === 0 && prevSeg.span === 3 && prevSeg.continuesFromPrev && !prevSeg.continuesToNext),
  "layoutSpanningWeekEvents clips events starting before the week with continuesFromPrev=true"
);
assert(
  Boolean(vacSeg && vacSeg.startCol === 4 && vacSeg.span === 3 && !vacSeg.continuesFromPrev && vacSeg.continuesToNext && vacSeg.lane === 0),
  "layoutSpanningWeekEvents clips events ending after the week and greedily reuses Lane 0"
);
assert(
  cappedLayout.overflowByCol[4] === 1 && cappedLayout.overflowByCol[0] === 0,
  "layoutSpanningWeekEvents reports +1 overflow on Friday (col 4) when 3rd lane is hidden"
);

// Recurring multi-day all-day expansion preserves span
const recurringMultiDay: BaseCalendarEventItem = {
  id: "rec_multi",
  title: "Monthly Retreat",
  date: "2026-07-01",
  time: "All Day",
  startTime: "2026-07-01T00:00:00",
  endTime: "2026-07-03T23:59:59",
  isAllDay: true,
  rrule: "FREQ=MONTHLY",
};
const expandedMulti = expandRecurringEvents(
  [recurringMultiDay],
  new Date(2026, 6, 1),
  new Date(2026, 8, 30)
);
assert(
  expandedMulti.length === 3 &&
    expandedMulti[1].startTime === "2026-08-01T00:00:00" &&
    expandedMulti[1].endTime === "2026-08-03T23:59:59",
  "expandRecurringEvents preserves multi-day span on every recurring occurrence"
);

// RFC 5545 .ics export + overlap filtering + round-trip import for multi-day vacation
const multiIcs = generateIcsCalendar(
  [
    {
      id: "vac_ics_1",
      title: "Hawaii Vacation",
      startTime: "2026-07-10T00:00:00",
      endTime: "2026-07-14T23:59:59",
      isAllDay: true,
    },
  ],
  {
    calendarName: "Family Test",
    startDate: "2026-07-12",
    endDate: "2026-07-20",
  }
);
assert(
  multiIcs.includes("DTSTART;VALUE=DATE:20260710") &&
    multiIcs.includes("DTEND;VALUE=DATE:20260715"),
  "ICS export includes overlapping multi-day all-day event with RFC 5545 exclusive DTEND (Jul 15)"
);
const reimportedMulti = parseIcsCalendar(multiIcs).events;
assert(
  reimportedMulti.length === 1 &&
    reimportedMulti[0].isAllDay === true &&
    reimportedMulti[0].startTime === "2026-07-10T00:00:00" &&
    reimportedMulti[0].endTime === "2026-07-14T23:59:59",
  "ICS import round-trips exclusive DTEND back to inclusive 5-day local all-day event"
);

// Static UI integration checks for EventModal & CalendarView
const eventModalSrc = fs.readFileSync(
  path.resolve(__dirname, "../src/components/event-modal.tsx"),
  "utf-8"
);
assert(
  eventModalSrc.includes("event-end-date-input") &&
    eventModalSrc.includes('t("eventModal.daysReserved"') &&
    TRANSLATIONS.en["eventModal.daysReserved"].includes("Days Reserved"),
  "EventModal renders End Date picker and multi-day reserved badge for all-day events"
);
const calendarViewSrc = fs.readFileSync(
  path.resolve(__dirname, "../src/components/calendar-view.tsx"),
  "utf-8"
);
assert(
  calendarViewSrc.includes("layoutSpanningWeekEvents") &&
    calendarViewSrc.includes("month-spanning-band") &&
    calendarViewSrc.includes("week-all-day-spanning-grid") &&
    calendarViewSrc.includes("day-all-day-banner"),
  "CalendarView renders continuous top spanning ribbons in Month, Week, and Day views"
);

// ---------------------------------------------------------------------------
// 18. Fullscreen Mode Helpers & KioskHeader Integration
// ---------------------------------------------------------------------------
console.log("\n🖥️ [18] Testing Fullscreen Mode Helpers & KioskHeader Integration...");

assert(
  isFullscreenSupported(null) === false,
  "isFullscreenSupported(null) safely returns false during SSR"
);
assert(
  isFullscreenActive(null) === false,
  "isFullscreenActive(null) safely returns false during SSR"
);

const unsupportedDoc: FullscreenDocumentLike = {
  fullscreenEnabled: false,
  documentElement: {},
};
assert(
  isFullscreenSupported(unsupportedDoc) === false,
  "isFullscreenSupported returns false when requestFullscreen is unavailable"
);

const disabledStandardDoc: FullscreenDocumentLike = {
  fullscreenEnabled: false,
  documentElement: {
    requestFullscreen: async () => {},
  },
};
assert(
  isFullscreenSupported(disabledStandardDoc) === false,
  "isFullscreenSupported returns false when fullscreenEnabled is explicitly false"
);

const webkitDoc: FullscreenDocumentLike = {
  webkitFullscreenEnabled: true,
  webkitFullscreenElement: null,
  documentElement: {
    webkitRequestFullscreen: async () => {
      webkitDoc.webkitFullscreenElement = {} as Element;
    },
  },
  webkitExitFullscreen: async () => {
    webkitDoc.webkitFullscreenElement = null;
  },
};
assert(
  isFullscreenSupported(webkitDoc) === true,
  "isFullscreenSupported detects WebKit prefixed fullscreen API"
);

const fullscreenHeaderPath = path.resolve(
  __dirname,
  "../src/components/kiosk-header.tsx"
);
const fullscreenHeaderSource = fs.readFileSync(fullscreenHeaderPath, "utf-8");
assert(
  fullscreenHeaderSource.includes("useFullscreen") &&
    fullscreenHeaderSource.includes("kiosk-display-settings-button") &&
    fullscreenHeaderSource.includes("Maximize") &&
    fullscreenHeaderSource.includes("Minimize"),
  "KioskHeader consolidates Fullscreen & Display controls into a single Maximize/Minimize button"
);

const kioskDisplayModalPath = path.resolve(
  __dirname,
  "../src/components/kiosk-display-modal.tsx"
);
const kioskDisplayModalSource = fs.readFileSync(kioskDisplayModalPath, "utf-8");
assert(
  kioskDisplayModalSource.includes("useFullscreen") &&
    kioskDisplayModalSource.includes("fullscreen-toggle-button") &&
    kioskDisplayModalSource.includes("Maximize") &&
    kioskDisplayModalSource.includes("Minimize") &&
    kioskDisplayModalSource.includes("aria-pressed={isFullscreen}"),
  "KioskDisplayModal wires useFullscreen with accessible Maximize/Minimize toggle button"
);

(async () => {
  let enterCount = 0;
  let exitCount = 0;
  const standardDoc: FullscreenDocumentLike = {
    fullscreenEnabled: true,
    fullscreenElement: null,
    documentElement: {
      requestFullscreen: async () => {
        enterCount++;
        standardDoc.fullscreenElement = {} as Element;
      },
    },
    exitFullscreen: async () => {
      exitCount++;
      standardDoc.fullscreenElement = null;
    },
  };

  assert(
    isFullscreenSupported(standardDoc) === true,
    "isFullscreenSupported returns true for standard Fullscreen API"
  );
  assert(
    isFullscreenActive(standardDoc) === false,
    "isFullscreenActive is false before entering fullscreen"
  );

  const entered = await toggleFullscreen(standardDoc);
  assert(
    entered === true && enterCount === 1 && isFullscreenActive(standardDoc) === true,
    "toggleFullscreen enters fullscreen when inactive"
  );

  const exited = await toggleFullscreen(standardDoc);
  assert(
    exited === true && exitCount === 1 && isFullscreenActive(standardDoc) === false,
    "toggleFullscreen exits fullscreen when active"
  );

  const webkitEntered = await toggleFullscreen(webkitDoc);
  assert(
    webkitEntered === true && isFullscreenActive(webkitDoc) === true,
    "toggleFullscreen enters fullscreen via WebKit fallback"
  );

  const webkitExited = await exitFullscreen(webkitDoc);
  assert(
    webkitExited === true && isFullscreenActive(webkitDoc) === false,
    "exitFullscreen exits fullscreen via WebKit fallback"
  );

  // Rejection handling (e.g. blocked by browser permissions policy)
  const originalConsoleError = console.error;
  let loggedError = "";
  console.error = (...args: unknown[]) => {
    loggedError = args.join(" ");
  };
  const rejectingDoc: FullscreenDocumentLike = {
    fullscreenEnabled: true,
    fullscreenElement: null,
    documentElement: {
      requestFullscreen: async () => {
        throw new Error("Permissions check failed");
      },
    },
  };
  const failedEnter = await enterFullscreen(rejectingDoc);
  console.error = originalConsoleError;
  assert(
    failedEnter === false && loggedError.includes("Permissions check failed"),
    "enterFullscreen catches requestFullscreen errors gracefully without throwing"
  );

  // =========================================================================
  // KIOSK DISPLAY, PWA MANIFEST, WAKE LOCK & SLEEP SCHEDULE TESTS
  // =========================================================================
  console.log("\n=== Running PWA Manifest & Kiosk Display Tests ===");

  // 1. PWA Manifest & Icons
  const manifestPath = path.resolve(__dirname, "../public/manifest.json");
  assert(fs.existsSync(manifestPath), "public/manifest.json exists for PWA installability");
  const manifestJson = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
  assert(
    manifestJson.display === "fullscreen" &&
      Array.isArray(manifestJson.display_override) &&
      manifestJson.display_override.includes("fullscreen") &&
      manifestJson.start_url === "/",
    "manifest.json configures fullscreen PWA display and root start_url"
  );
  assert(
    Array.isArray(manifestJson.icons) &&
      manifestJson.icons.some((i: { sizes: string }) => i.sizes === "192x192") &&
      manifestJson.icons.some((i: { sizes: string }) => i.sizes === "512x512"),
    "manifest.json declares required 192x192 and 512x512 PNG icons"
  );
  for (const icon of manifestJson.icons as Array<{ src: string }>) {
    const iconFile = path.resolve(__dirname, "../public", icon.src.replace(/^\//, ""));
    assert(fs.existsSync(iconFile), `PWA icon file exists: ${icon.src}`);
  }
  assert(
    fs.existsSync(path.resolve(__dirname, "../public/icons/apple-touch-icon.png")),
    "apple-touch-icon.png exists for iPad/iOS standalone Home Screen"
  );

  // 2. Idle Photo Mode timeout options (1m, 2m, 5m, 10m, 15m, 30m — no 60m)
  assert(
    JSON.stringify(IDLE_PHOTO_MINUTE_OPTIONS) === JSON.stringify([1, 2, 5, 10, 15, 30]),
    "IDLE_PHOTO_MINUTE_OPTIONS offers 1m, 2m, 5m, 10m, 15m, and 30m"
  );

  // 3. Wake lock policy & support detection
  assert(
    shouldHoldWakeLock({ keepAwakeEnabled: true }, false) === true &&
      shouldHoldWakeLock({ keepAwakeEnabled: true }, true) === false &&
      shouldHoldWakeLock({ keepAwakeEnabled: false }, false) === false &&
      shouldHoldWakeLock({ keepAwakeEnabled: false }, true) === false,
    "shouldHoldWakeLock holds wake lock only when enabled and not sleeping"
  );

  const supportedNav: WakeLockNavigatorLike = {
    wakeLock: {
      request: async () => ({ release: async () => {} }),
    },
  };
  assert(
    isWakeLockSupported(supportedNav) === true &&
      isWakeLockSupported({}) === false &&
      isWakeLockSupported(null) === false,
    "isWakeLockSupported accurately detects Screen Wake Lock API support"
  );

  // 4. Settings normalization & storage persistence
  const storeMap = new Map<string, string>();
  const mockStorage: StorageLike = {
    getItem: (k) => storeMap.get(k) ?? null,
    setItem: (k, v) => {
      storeMap.set(k, v);
    },
  };

  const defaultLoaded = loadKioskDisplaySettings(mockStorage);
  assert(
    defaultLoaded.keepAwakeEnabled === DEFAULT_KIOSK_DISPLAY_SETTINGS.keepAwakeEnabled &&
      defaultLoaded.idlePhotoEnabled === false &&
      defaultLoaded.idlePhotoMinutes === 15,
    "loadKioskDisplaySettings returns defaults when storage is empty"
  );

  saveKioskDisplaySettings(
    {
      keepAwakeEnabled: true,
      idlePhotoEnabled: true,
      idlePhotoMinutes: 2,
    },
    mockStorage
  );
  const reloaded = loadKioskDisplaySettings(mockStorage);
  assert(
    reloaded.keepAwakeEnabled === true &&
      reloaded.idlePhotoEnabled === true &&
      reloaded.idlePhotoMinutes === 2,
    "saveKioskDisplaySettings and loadKioskDisplaySettings round-trip cleanly"
  );

  storeMap.set(KIOSK_DISPLAY_STORAGE_KEY, "{not-valid-json");
  const fallbackLoaded = loadKioskDisplaySettings(mockStorage);
  assert(
    fallbackLoaded.keepAwakeEnabled === true && fallbackLoaded.idlePhotoMinutes === 15,
    "loadKioskDisplaySettings recovers safely from corrupt JSON"
  );

  const clampedHigh = normalizeKioskDisplaySettings({ idlePhotoMinutes: 999 });
  const clampedLow = normalizeKioskDisplaySettings({ idlePhotoMinutes: 0 });
  assert(
    clampedHigh.idlePhotoMinutes === 30 && clampedLow.idlePhotoMinutes === 1,
    "normalizeKioskDisplaySettings clamps idlePhotoMinutes to [1, 30]"
  );

  // =========================================================================
  // Galaxy & Comet Invite Link Helpers
  // =========================================================================
  console.log("\nRunning Galaxy & Comet Invite Link unit tests...");

  assert(
    buildGalaxyInviteUrl("https://jlight.example.com", "glx-8k9a-2m4n") ===
      "https://jlight.example.com/?join=GLX-8K9A-2M4N",
    "buildGalaxyInviteUrl formats permanent galaxy invite link with uppercase join param"
  );

  assert(
    buildGalaxyInviteUrl("https://jlight.example.com/", "  GLX-HOME  ", false) ===
      "https://jlight.example.com/?join=GLX-HOME",
    "buildGalaxyInviteUrl strips trailing origin slash and trims whitespace"
  );

  assert(
    buildGalaxyInviteUrl("https://jlight.example.com", "cmt-4k8a-9z1p") ===
      "https://jlight.example.com/?comet=CMT-4K8A-9Z1P",
    "buildGalaxyInviteUrl routes CMT codes to ?comet= parameter"
  );

  assert(
    buildGalaxyInviteUrl("https://jlight.example.com", "TRIP-2026", true) ===
      "https://jlight.example.com/?comet=TRIP-2026",
    "buildGalaxyInviteUrl routes ephemeral galaxies to ?comet= parameter"
  );

  assert(
    buildGalaxyInviteUrl("https://jlight.example.com/", "   ") ===
      "https://jlight.example.com",
    "buildGalaxyInviteUrl returns clean origin when join code is blank"
  );

  assert(
    buildJoinCallbackUrl("glx-8k9a-2m4n") === "/?join=GLX-8K9A-2M4N" &&
      buildJoinCallbackUrl("cmt-1234") === "/?comet=CMT-1234" &&
      buildJoinCallbackUrl("") === "/" &&
      buildJoinCallbackUrl(null) === "/",
    "buildJoinCallbackUrl preserves permanent and comet codes across OAuth sign-in"
  );

  const parsedPermanent = parseJoinIntentFromSearch("?join=glx-8k9a-2m4n");
  assert(
    parsedPermanent.galaxyJoinCode === "GLX-8K9A-2M4N" &&
      parsedPermanent.cometCode === undefined,
    "parseJoinIntentFromSearch extracts permanent galaxy join code"
  );

  const parsedCometViaJoin = parseJoinIntentFromSearch("?join=cmt-4k8a");
  assert(
    parsedCometViaJoin.cometCode === "CMT-4K8A" &&
      parsedCometViaJoin.galaxyJoinCode === undefined,
    "parseJoinIntentFromSearch routes ?join=CMT-... to cometCode"
  );

  const parsedCometParam = parseJoinIntentFromSearch("?comet=weekend-trip");
  assert(
    parsedCometParam.cometCode === "weekend-trip" &&
      parsedCometParam.galaxyJoinCode === undefined,
    "parseJoinIntentFromSearch preserves ?comet= slug/code"
  );

  const parsedEmpty = parseJoinIntentFromSearch("?demo=true");
  assert(
    parsedEmpty.cometCode === undefined &&
      parsedEmpty.galaxyJoinCode === undefined,
    "parseJoinIntentFromSearch returns empty intent when neither param is present"
  );

  // ---------------------------------------------------------------------------
  // 20. Per-Device English / Spanish Localization (src/lib/i18n.ts)
  // ---------------------------------------------------------------------------
  console.log("\n🌐 [20] Testing English / Spanish Localization Engine (src/lib/i18n.ts)...");

  assert(
    LOCALE_OPTIONS.length === 2 &&
      LOCALE_OPTIONS.some((opt) => opt.id === "en" && opt.shortLabel === "EN" && opt.nativeName === "English") &&
      LOCALE_OPTIONS.some((opt) => opt.id === "es" && opt.shortLabel === "ES" && opt.nativeName === "Español"),
    "LOCALE_OPTIONS exposes English (en) and Spanish (es) with short labels and native names"
  );

  assert(
    LOCALE_STORAGE_KEY === "jlight_app_locale" && DEFAULT_LOCALE === "en",
    "i18n persists per-device locale under jlight_app_locale with 'en' as default"
  );

  assert(
    resolveLocale("en") === "en" &&
      resolveLocale("en-US") === "en" &&
      resolveLocale("EN_GB") === "en" &&
      resolveLocale("es") === "es" &&
      resolveLocale("es-MX") === "es" &&
      resolveLocale("es-ES") === "es" &&
      resolveLocale("es-419") === "es" &&
      resolveLocale("ES_ar") === "es" &&
      resolveLocale(null) === "en" &&
      resolveLocale(undefined) === "en" &&
      resolveLocale("") === "en" &&
      resolveLocale("fr-FR") === "en",
    "resolveLocale normalizes regional English/Spanish tags and falls back safely to 'en'"
  );

  assert(
    getLocaleOption("en").id === "en" &&
      getLocaleOption("es").id === "es" &&
      getLocaleOption("es-MX").id === "es" &&
      getLocaleOption("unknown").id === "en",
    "getLocaleOption returns matching LocaleOption for normalized locale values"
  );

  assert(
    getDateFnsLocale("en").code?.startsWith("en") === true &&
      getDateFnsLocale("es").code?.startsWith("es") === true,
    "getDateFnsLocale maps 'en' and 'es' to date-fns English and Spanish locales"
  );

  // 100% Dictionary Key Parity, Non-Empty Strings, and Matching {{placeholder}} Sets
  const enKeys = Object.keys(TRANSLATIONS.en).sort() as TranslationKey[];
  const esKeys = Object.keys(TRANSLATIONS.es).sort() as TranslationKey[];

  assert(
    enKeys.length > 0 && enKeys.length === esKeys.length,
    `TRANSLATIONS.en (${enKeys.length}) and TRANSLATIONS.es (${esKeys.length}) contain the exact same number of keys`
  );

  const missingInEs = enKeys.filter((k) => !(k in TRANSLATIONS.es));
  const extraInEs = esKeys.filter((k) => !(k in TRANSLATIONS.en));
  assert(
    missingInEs.length === 0 && extraInEs.length === 0,
    `100% dictionary key parity between TRANSLATIONS.en and TRANSLATIONS.es (missing: ${missingInEs.join(", ") || "none"}, extra: ${extraInEs.join(", ") || "none"})`
  );

  const emptyEntries: string[] = [];
  const placeholderMismatches: string[] = [];
  const extractPlaceholders = (text: string): string[] => {
    const matches = text.match(/\{\{\s*(\w+)\s*\}\}/g) || [];
    return Array.from(
      new Set(matches.map((m) => m.replace(/\{\{|\}\}/g, "").trim()))
    ).sort();
  };

  for (const key of enKeys) {
    const enVal = TRANSLATIONS.en[key];
    const esVal = TRANSLATIONS.es[key];
    if (typeof enVal !== "string" || enVal.trim().length === 0) {
      emptyEntries.push(`en:${key}`);
    }
    if (typeof esVal !== "string" || esVal.trim().length === 0) {
      emptyEntries.push(`es:${key}`);
    }
    const enPlaceholders = extractPlaceholders(enVal).join(",");
    const esPlaceholders = extractPlaceholders(esVal).join(",");
    if (enPlaceholders !== esPlaceholders) {
      placeholderMismatches.push(
        `${key} (en:[${enPlaceholders}] vs es:[${esPlaceholders}])`
      );
    }
  }

  assert(
    emptyEntries.length === 0,
    `All EN and ES translation strings are non-empty (empty: ${emptyEntries.join(", ") || "none"})`
  );
  assert(
    placeholderMismatches.length === 0,
    `All EN and ES translations share identical {{placeholder}} sets (mismatches: ${placeholderMismatches.join("; ") || "none"})`
  );

  // Interpolation verification in both English and Spanish
  assert(
    translate("en", "calendar.eventsCount", { count: 4 }) === "4 Events" &&
      translate("es", "calendar.eventsCount", { count: 4 }) === "4 eventos" &&
      translate("en", "eventModal.daysReserved", { count: 3 }) === "3 Days Reserved" &&
      translate("es", "eventModal.daysReserved", { count: 3 }) === "3 días reservados" &&
      translate("en", "screensaver.photoOfTotal", { current: 2, total: 10 }) === "Photo 2 of 10" &&
      translate("es", "screensaver.photoOfTotal", { current: 2, total: 10 }) === "Foto 2 de 10",
    "translate() interpolates {{param}} placeholders accurately in both English and Spanish"
  );

  // Static UI integration checks for Language Switchers & Boot Initialization
  const providersSrc = fs.readFileSync(
    path.resolve(__dirname, "../src/components/providers.tsx"),
    "utf-8"
  );
  assert(
    providersSrc.includes("getSavedLocale()") && providersSrc.includes("applyLocale("),
    "Providers initializes saved per-device locale on mount via getSavedLocale() and applyLocale()"
  );

  const landingPageSrc = fs.readFileSync(
    path.resolve(__dirname, "../src/components/landing-page.tsx"),
    "utf-8"
  );
  assert(
    kioskHeaderSource.includes('data-testid="locale-switcher"') &&
      kioskHeaderSource.includes("locale-option-") &&
      landingPageSrc.includes('data-testid="locale-switcher"') &&
      landingPageSrc.includes("locale-option-"),
    "Both KioskHeader and LandingPage expose accessible EN/ES language switchers"
  );

  const adr0020Path = path.resolve(
    __dirname,
    "../docs/adr/0020-client-i18n-en-es-localization.md"
  );
  assert(
    fs.existsSync(adr0020Path),
    "ADR 0020 (Client-Side EN/ES Localization) exists in docs/adr/"
  );

  console.log("\n✨ All unit and static guard tests passed successfully!");
})().catch((err) => {
  console.error(err);
  process.exit(1);
});


