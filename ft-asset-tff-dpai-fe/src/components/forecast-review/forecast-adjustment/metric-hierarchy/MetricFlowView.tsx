import { useState, useRef, useCallback, useEffect, useContext } from "react";
import {
  CurrencyDollar,
  Edit,
  Hashtag,
  Percentage,
  ZoomIn,
  ZoomOut,
  ZoomFit,
  Maximize,
  Minimize,
} from "@carbon/icons-react";
import {
  InlineNotification,
  Modal,
  NumberInput,
  RadioButton,
  RadioButtonGroup,
  Toggle,
} from "@carbon/react";
import AutoBalanceTooltip, { AUTO_BALANCE_MESSAGE_METRIC } from "../../../shared/AutoBalanceTooltip";
import type { MetricRow } from "./MetricHierarchy";
import {
  usdToPct,
  autoBalanceSiblings,
  updateFieldWithSync,
} from "./metricAdjustUtils";
import { ThemeContext } from "../../../../contexts/ThemeContext";
import "./MetricFlowView.scss";

// ─── Layout constants (from Figma: 239×48 nodes) ──────────────────────────────

const NODE_MIN_W = 239;
const NODE_H = 48;
const ICON_W = 48;
const TEXT_PAD_LEFT = 16; // gap between icon block right edge and text
const TEXT_PAD_RIGHT = 16; // right-side padding inside node
const COL_GAP = 120;
const ROW_GAP = 32;

// ─── Text measurement ─────────────────────────────────────────────────────────

/** Measure pixel width of a string using an off-screen canvas. Falls back to a
 *  character-width estimate when the Canvas API is unavailable (SSR/tests). */
let _measureCtx: CanvasRenderingContext2D | null | undefined;
function measureTextWidth(text: string, font: string): number {
  if (_measureCtx === undefined) {
    try {
      const canvas = document.createElement("canvas");
      _measureCtx = canvas.getContext("2d");
    } catch {
      _measureCtx = null;
    }
  }
  if (_measureCtx) {
    _measureCtx.font = font;
    return _measureCtx.measureText(text).width;
  }
  // Fallback: average character width ≈ 7.5 px at 14px
  return text.length * 7.5;
}

/** Compute the node width required to fit the row's name and subtitle. */
function computeNodeWidth(row: MetricRow, rootAmountSign = 1): number {
  const nameFW = measureTextWidth(row.name, "600 14px 'IBM Plex Sans', sans-serif");
  const usdStr = `$${row.adjustmentUSD.toLocaleString("en-US")}`;
  // Use signed pct so the node is wide enough to fit the minus sign when negative.
  const pctStr = ` (${rootAmountSign * row.propagationPct}%)`;
  const subtitleFW = measureTextWidth(usdStr + pctStr, "400 14px 'IBM Plex Sans', sans-serif");
  const textArea = Math.max(nameFW, subtitleFW);
  const total = ICON_W + TEXT_PAD_LEFT + textArea + TEXT_PAD_RIGHT;
  return Math.max(NODE_MIN_W, Math.ceil(total));
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface LayoutNode {
  row: MetricRow;
  x: number;
  y: number;
  depth: number;
  parentId: string | null;
  /** Pixel width of this node's rectangle (≥ NODE_MIN_W). */
  nodeW: number;
}

// ─── Layout engine ────────────────────────────────────────────────────────────

function computeLayout(rows: MetricRow[], rootAmountSign = 1): LayoutNode[] {
  // First pass: compute per-node widths and max width per depth column.
  const allRows = flattenRows(rows);
  const widthByDepth = new Map<number, number>();
  for (const row of allRows) {
    const w = computeNodeWidth(row, rootAmountSign);
    widthByDepth.set(row.depth, Math.max(widthByDepth.get(row.depth) ?? 0, w));
  }

  // Build cumulative column x-offsets so each column starts right after the
  // previous column's widest node plus the gap.
  const colX: number[] = [];
  const maxDepth = Math.max(...widthByDepth.keys(), 0);
  let cursor = 0;
  for (let d = 0; d <= maxDepth; d++) {
    colX[d] = cursor;
    cursor += (widthByDepth.get(d) ?? NODE_MIN_W) + COL_GAP;
  }

  const yCounter = { current: 0 };
  return assignY(rows, 0, null, yCounter, colX, widthByDepth, rootAmountSign);
}

/** Flatten a nested MetricRow tree (with depth) so we can pre-measure widths. */
function flattenRows(rows: MetricRow[], depth = 0): (MetricRow & { depth: number })[] {
  const out: (MetricRow & { depth: number })[] = [];
  for (const row of rows) {
    out.push({ ...row, depth });
    if (row.children?.length) out.push(...flattenRows(row.children, depth + 1));
  }
  return out;
}

function assignY(
  rows: MetricRow[],
  depth: number,
  parentId: string | null,
  yCounter: { current: number },
  colX: number[],
  widthByDepth: Map<number, number>,
  rootAmountSign = 1,
): LayoutNode[] {
  const result: LayoutNode[] = [];
  const x = colX[depth] ?? depth * (NODE_MIN_W + COL_GAP);

  for (const row of rows) {
    const nodeW = computeNodeWidth(row, rootAmountSign);
    if (row.children?.length) {
      const startY = yCounter.current;
      const childNodes = assignY(row.children, depth + 1, row.id, yCounter, colX, widthByDepth, rootAmountSign);
      const directChildren = childNodes.filter((n) => n.parentId === row.id);
      const firstChildY = directChildren[0]?.y ?? startY;
      const lastChildY = directChildren[directChildren.length - 1]?.y ?? startY;
      const centreY = (firstChildY + lastChildY) / 2;
      result.push({ row, x, y: centreY, depth, parentId, nodeW });
      result.push(...childNodes);
    } else {
      result.push({ row, x, y: yCounter.current, depth, parentId, nodeW });
      yCounter.current += NODE_H + ROW_GAP;
    }
  }

  return result;
}

// ─── Node component ───────────────────────────────────────────────────────────

// ─── Theme-aware color palette ────────────────────────────────────────────────

// SVG fill/stroke attributes cannot use CSS custom properties directly, so we
// map Carbon design tokens to their resolved hex values per theme here.
// Token reference (g100 dark → g10 light):
//   layer-01          #262626 → #f4f4f4
//   text-primary      #f4f4f4 → #161616
//   text-secondary    #c6c6c6 → #525252
//   interactive       #0f62fe → #0f62fe  (same both themes)
//   focus             #ffffff → #0f62fe  (dark: white ring, light: blue ring)
//   layer-hover-01    #2e2e2e → #e8e8e8
function useFlowColors(isDark: boolean) {
  return {
    // Node background — Carbon layer-01
    nodeBg: isDark ? "#262626" : "#f4f4f4",
    // Primary text — Carbon text-primary
    textPrimary: isDark ? "#f4f4f4" : "#161616",
    // Secondary text — Carbon text-secondary
    textSecondary: isDark ? "#c6c6c6" : "#525252",
    // Interactive blue — same in both themes
    interactive: "#0f62fe",
    // Selected node border highlight — Carbon focus token
    selectedBorder: isDark ? "#ffffff" : "#0f62fe",
    // Icon sits on blue block — always white (icon-on-color)
    iconOnColor: "#ffffff",
    // Root icon block bg — Carbon layer-01 (no blue fill on root)
    rootIconBg: isDark ? "#262626" : "#f4f4f4",
    // Selected node: text inverts against the selection overlay
    selectedTextPrimary: isDark ? "#161616" : "#f4f4f4",
    selectedTextSecondary: isDark ? "#525252" : "#c6c6c6",
    // Selected overlay tint
    selectedOverlay: isDark ? "rgba(141,141,141,0.24)" : "rgba(0,0,0,0.08)",
    // Hover fill for node bg — Carbon layer-hover-01
    nodeHover: isDark ? "#2e2e2e" : "#e8e8e8",
  };
}

// ─── Node component ───────────────────────────────────────────────────────────

interface FlowNodeProps {
  node: LayoutNode;
  selected: boolean;
  onSelect: (id: string) => void;
  onEdit: (id: string) => void;
  isDark: boolean;
  adjustmentLabel: string;
  rootAmountSign: number;
}

function FlowNode({ node, selected, onSelect, onEdit, isDark, adjustmentLabel, rootAmountSign }: FlowNodeProps) {
  const { row, x, y, nodeW } = node;
  const isRoot = row.depth === 0;
  const colors = useFlowColors(isDark);
  const [hovered, setHovered] = useState(false);

  const isCurrency = adjustmentLabel.includes("($M)") || adjustmentLabel.includes("($)");
  const isPercentage = adjustmentLabel.includes("(%)");
  const formattedValue = isCurrency
    ? `$${row.adjustmentUSD.toLocaleString("en-US")}`
    : isPercentage
    ? `${row.adjustmentUSD.toLocaleString("en-US")}%`
    : row.adjustmentUSD.toLocaleString("en-US");
  // Apply rootAmountSign so the displayed pct matches the sign of the adjustment total.
  // When the adjustment amount is 0 the percentage is meaningless — display 0.
  const pctValue = `(${row.adjustmentUSD === 0 ? 0 : rootAmountSign * row.propagationPct}%)`;

  // Root node is read-only — never show the edit icon or allow modal open
  const showEdit = !isRoot && (selected || hovered);

  const borderColor = selected ? colors.selectedBorder : colors.interactive;
  const iconBlockFill = isRoot ? colors.rootIconBg : colors.interactive;
  const iconBlockBorder = isRoot ? colors.interactive : "none";
  const overlayFill = selected ? colors.selectedOverlay : "none";
  const labelColor = selected ? colors.selectedTextPrimary : colors.textPrimary;
  const subtitleValueColor = selected ? colors.selectedTextPrimary : colors.textPrimary;
  const subtitlePctColor = selected ? colors.selectedTextSecondary : colors.textSecondary;
  // Edit icon on blue block is always white; $ icon on root (layer-01) uses textPrimary
  const iconColor = (isRoot && !selected) ? colors.textPrimary : colors.iconOnColor;

  // Non-root: clicking anywhere on the node opens the edit modal directly
  const handleNodeClick = () => {
    if (isRoot) return;
    onEdit(row.id);
  };

  const handleNodeKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      if (isRoot) {
        onSelect(row.id);
      } else {
        onEdit(row.id);
      }
    }
  };

  return (
    <g
      className={`flow-node${selected ? " flow-node--selected" : ""}${hovered && !selected ? " flow-node--hovered" : ""}${isRoot ? " flow-node--readonly" : ""}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      transform={`translate(${x}, ${y})`}
      onClick={handleNodeClick}
      role={isRoot ? "img" : "button"}
      tabIndex={0}
      aria-label={`${row.name}: ${formattedValue} ${pctValue}${isRoot ? "" : " — click to edit"}`}
      onKeyDown={handleNodeKeyDown}
      style={{ cursor: isRoot ? "default" : "pointer" }}
    >
      {/* Node background */}
      <rect
        x={0}
        y={0}
        width={nodeW}
        height={NODE_H}
        rx={8}
        ry={8}
        className="flow-node__bg"
        fill={colors.nodeBg}
        stroke={borderColor}
        strokeWidth={1}
      />

      {/* Selected hover overlay */}
      {selected && (
        <rect
          x={1}
          y={1}
          width={nodeW - 2}
          height={NODE_H - 2}
          rx={7}
          ry={7}
          fill={overlayFill}
          pointerEvents="none"
        />
      )}

      {/* Left icon colour-block (rounded left corners only) */}
      <rect x={0} y={0} width={ICON_W} height={NODE_H} rx={8} ry={8} fill={iconBlockFill} />
      {/* Square off the right corners */}
      <rect x={ICON_W / 2} y={0} width={ICON_W / 2} height={NODE_H} fill={iconBlockFill} />

      {/* Root node: vertical divider line */}
      {isRoot && (
        <line
          x1={ICON_W + 0.5}
          y1={0}
          x2={ICON_W + 0.5}
          y2={NODE_H}
          stroke={iconBlockBorder}
          strokeWidth={1}
        />
      )}

      {/* Icon block — CurrencyDollar always on root; Edit when hovered/selected on non-root */}
      <foreignObject x={0} y={0} width={ICON_W} height={NODE_H}>
        <div
          className="flow-node__icon-wrap"
          style={{ color: iconColor }}
        >
          {showEdit
            ? <Edit size={16} />
            : isCurrency
            ? <CurrencyDollar size={16} />
            : isPercentage
            ? <Percentage size={16} />
            : <Hashtag size={16} />}
        </div>
      </foreignObject>

      {/* Label */}
      <text
        x={ICON_W + 16}
        y={NODE_H / 2 - 2}
        className="flow-node__name"
        fill={labelColor}
        dominantBaseline="auto"
      >
        {row.name}
      </text>

      {/* Subtitle */}
      <text x={ICON_W + 16} y={NODE_H / 2 + 14} dominantBaseline="auto">
        <tspan className="flow-node__subtitle-value" fill={subtitleValueColor}>
          {formattedValue}{" "}
        </tspan>
        <tspan className="flow-node__subtitle-pct" fill={subtitlePctColor}>
          {pctValue}
        </tspan>
      </text>

      {/* Selection ring */}
      {selected && (
        <rect
          x={-2}
          y={-2}
          width={nodeW + 4}
          height={NODE_H + 4}
          rx={10}
          ry={10}
          className="flow-node__selection-ring"
          fill="none"
        />
      )}
    </g>
  );
}

// ─── Edge ─────────────────────────────────────────────────────────────────────

interface EdgeProps {
  fromX: number;
  fromY: number;
  fromNodeW: number;
  toX: number;
  toY: number;
}

function FlowEdge({ fromX, fromY, fromNodeW, toX, toY }: EdgeProps) {
  const x1 = fromX + fromNodeW;
  const y1 = fromY + NODE_H / 2;
  const x2 = toX;
  const y2 = toY + NODE_H / 2;
  const midX = (x1 + x2) / 2;
  const d = `M ${x1} ${y1} H ${midX} V ${y2} H ${x2}`;
  return <path d={d} className="flow-edge" fill="none" />;
}

// ─── Zoom controls ────────────────────────────────────────────────────────────

interface ZoomControlsProps {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFit: () => void;
  onFullscreen: () => void;
  isFullscreen: boolean;
}

function ZoomControls({ onZoomIn, onZoomOut, onFit, onFullscreen, isFullscreen }: ZoomControlsProps) {
  return (
    <div className="flow-zoom-controls">
      <button className="flow-zoom-btn" onClick={onZoomIn} aria-label="Zoom in">
        <ZoomIn size={16} />
      </button>
      <button className="flow-zoom-btn" onClick={onZoomOut} aria-label="Zoom out">
        <ZoomOut size={16} />
      </button>
      <button className="flow-zoom-btn" onClick={onFit} aria-label="Fit view">
        <ZoomFit size={16} />
      </button>
      <button
        className="flow-zoom-btn"
        onClick={onFullscreen}
        aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
      >
        {isFullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
      </button>
    </div>
  );
}

// ─── Adjust Metrics Modal ─────────────────────────────────────────────────────

interface AdjustMetricsModalProps {
  open: boolean;
  /** The id of the node the user clicked — it gets focus in the list */
  focusedId: string | null;
  /** Parent row — used as the anchor for pctToUSD/usdToPct and to derive siblings */
  parentRow: MetricRow | null;
  /** Full rows tree — needed so business-logic utils can walk siblings */
  allRows: MetricRow[];
  /** Dynamic label derived from the metric unit (e.g. "Adjustment value ($)") */
  adjustmentLabel: string;
  /** Persisted adjustIn selection — owned by MetricFlowView so it survives close/reopen */
  adjustIn: "percentage" | "amount";
  onAdjustInChange: (val: "percentage" | "amount") => void;
  /** Persisted autoBalance toggle — owned by MetricFlowView so it survives close/reopen */
  autoBalance: boolean;
  onAutoBalanceChange: (val: boolean) => void;
  onClose: () => void;
  /** Returns the fully updated rows tree */
  onApply: (updatedRows: MetricRow[]) => void;
  /**
   * Overflow error inherited from the parent table view. When the modal seeds
   * itself, this is restored so the user sees the same error they had before
   * switching to the flow/tree view.
   */
  inheritedAutoBalanceError?: {
    id: string;
    field: "propagationPct" | "adjustmentUSD";
    value: number;
  } | null;
}

function AdjustMetricsModal({
  open,
  focusedId,
  parentRow,
  allRows,
  adjustmentLabel,
  adjustIn,
  onAdjustInChange,
  autoBalance,
  onAutoBalanceChange,
  onClose,
  onApply,
  inheritedAutoBalanceError = null,
}: AdjustMetricsModalProps) {
  // Derive the unit type from the column label — mirrors MetricHierarchy.
  // "$M" or "$"  → currency  → "$1,234.56"
  // "%"          → percentage → "1,234.56%"
  // anything else → no unit  → "1,234.56"
  const isCurrency = adjustmentLabel.includes("($M)") || adjustmentLabel.includes("($)");
  const isPercentage = adjustmentLabel.includes("(%)");
  // Format a numeric amount with the correct symbol position.
  const fmtAmt = (n: number) => {
    const formatted = n.toLocaleString("en-US");
    if (isCurrency) return `$${formatted}`;
    if (isPercentage) return `${formatted}%`;
    return formatted;
  };

  /**
   * Sign derived from the root row's adjustment total.
   * -1 when the root amount is negative, +1 otherwise.
   * Used to display percentage values with the correct sign (e.g. -50 when root is negative).
   * propagationPct is always stored as a positive ratio internally.
   */
  const rootAmountSign = (allRows[0]?.adjustmentUSD ?? 0) < 0 ? -1 : 1;

  /** id of the row last edited (used for invalid highlighting when auto-balance is OFF) */
  const [lastEditedId, setLastEditedId] = useState<string | null>(null);

  /**
   * Draft values keyed by `"${rowId}-pct"` or `"${rowId}-usd"`.
   * Updated on every keystroke (onChange); committed to workingRows on cell exit (onBlur).
   * Cleared when the modal re-seeds, auto-balance is toggled, or the user cancels.
   */
  const [draftValues, setDraftValues] = useState<Map<string, number>>(new Map());
  /**
   * Ref tracking which input is currently being typed into (its draft key).
   * Updated synchronously so it is readable in the very next onChange event.
   * Carbon sets direction on EVERY onChange — stepper clicks are detected via
   * (_e as unknown as Event).type === "click" instead.
   */
  const activeInputKeyRef = useRef<string | null>(null);

  /**
   * When auto-balance is ON and the user types a value that exceeds the parent
   * total (USD) or 100 (percentage), this holds the offending row id and field.
   * null = no overflow.
   */
  const [autoBalanceError, setAutoBalanceError] = useState<{
    id: string;
    field: "propagationPct" | "adjustmentUSD";
    value: number;
  } | null>(null);

  /** Ref to the focused node's NumberInput wrapper so we can imperatively focus it */
  const focusedInputRef = useRef<HTMLDivElement>(null);

  /**
   * Working copy of the full rows tree so business-logic utils
   * (autoBalanceSiblings / updateFieldWithSync) can walk siblings & children.
   */
  const [workingRows, setWorkingRows] = useState<MetricRow[]>([]);

  /** Deep-clone the tree so workingRows is fully independent of allRows. */
  const deepCloneRows = (rows: MetricRow[]): MetricRow[] =>
    rows.map((r) => ({
      ...r,
      children: r.children ? deepCloneRows(r.children) : undefined,
    }));

  // Track whether the modal was open in the previous render so we can detect
  // the closed → open transition and always re-seed on a fresh open.
  const prevOpenRef = useRef<boolean>(false);
  // Track the previously focused node id and the allRows reference to detect
  // when either actually changes so we know when to re-seed workingRows.
  const prevFocusedIdRef = useRef<string | null>(null);
  const prevAllRowsRef = useRef<MetricRow[]>([]);

  // Re-seed workingRows when:
  //  a) the modal transitions from closed → open (fresh open, including re-open
  //     for the same node after the user cancelled without applying), OR
  //  b) the focused node changes (user opened a different node), OR
  //  c) the canonical rows reference changed while the modal was closed
  //     (e.g. table-view edits happened between two modal sessions for the
  //      same node — without this guard the modal would show stale values).
  useEffect(() => {
    if (!open || !focusedId) {
      prevOpenRef.current = open;
      return;
    }

    const freshOpen = open && !prevOpenRef.current;
    const nodeChanged = focusedId !== prevFocusedIdRef.current;
    const rowsChanged = allRows !== prevAllRowsRef.current;

    if (freshOpen || nodeChanged || rowsChanged) {
      prevOpenRef.current = open;
      prevFocusedIdRef.current = focusedId;
      prevAllRowsRef.current = allRows;
      setWorkingRows(deepCloneRows(allRows));
      setLastEditedId(null);
      setDraftValues(new Map());
      activeInputKeyRef.current = null;
      // Restore the overflow error from the table view so the user sees the
      // same notification they had before switching to the flow/tree view.
      setAutoBalanceError(inheritedAutoBalanceError ?? null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, focusedId, allRows]);

  // After the modal opens and workingRows are ready, focus the selected node's input.
  // Carbon Modal traps focus on open (moves it to the modal container/close button),
  // so autoFocus alone is overridden. We imperatively focus after a microtask tick.
  useEffect(() => {
    if (!open || !focusedId) return;
    const frame = requestAnimationFrame(() => {
      const input = focusedInputRef.current?.querySelector<HTMLInputElement>("input");
      input?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open, focusedId]);

  /** Find a single node by id anywhere in a tree */
  const findNode = (list: MetricRow[], id: string): MetricRow | null => {
    for (const r of list) {
      if (r.id === id) return r;
      if (r.children?.length) {
        const found = findNode(r.children, id);
        if (found) return found;
      }
    }
    return null;
  };

  /** Live parent row from working tree (for up-to-date adjustmentUSD anchor) */
  const liveParent = parentRow ? findNode(workingRows, parentRow.id) : null;
  const parentTotalUSD = liveParent?.adjustmentUSD ?? parentRow?.adjustmentUSD ?? 0;

  /**
   * Siblings = all children of the parent that are non-root editable nodes.
   * They are read from the working tree so values stay in sync.
   */
  const siblingRows: MetricRow[] = liveParent?.children ?? [];

  const handleValueChange = (id: string, newValue: number) => {
    const field: "propagationPct" | "adjustmentUSD" =
      adjustIn === "percentage" ? "propagationPct" : "adjustmentUSD";
    if (!autoBalance) setLastEditedId(id);

    if (autoBalance) {
      // Detect overflow: value must not exceed parent's total.
      // Only block when the new value exceeds the limit — always allow step-down
      // so the user can reduce an over-limit value back into range.
      // Use absolute-value comparison so negative amounts/percentages are caught
      // symmetrically (e.g. -105% is as invalid as +105%).
      const exceedsParent =
        field === "adjustmentUSD"
          ? Math.abs(newValue) > Math.abs(parentTotalUSD)
          : Math.abs(newValue) > 100;

      // If the previous error was for this same field and the new value is lower
      // than the erroring value, the user is reducing — allow it through even if
      // it still exceeds the parent (they may need multiple steps to get back in range).
      const isReducingFromError =
        autoBalanceError?.id === id &&
        autoBalanceError?.field === field &&
        newValue < autoBalanceError.value;

      if (exceedsParent && !isReducingFromError) {
        // Record the overflow error so the inline notification is shown,
        // but still commit the value and let auto-balance redistribute siblings.
        setAutoBalanceError({ id, field, value: newValue });
        setWorkingRows((prev) => autoBalanceSiblings(id, field, newValue, prev, null));
        return;
      }

      // Value within bounds (or user is reducing from an over-limit value) —
      // clear any previous overflow error and update rows.
      setAutoBalanceError(null);
      setWorkingRows((prev) => autoBalanceSiblings(id, field, newValue, prev, null));
      return;
    }

    // No auto-balance: sync only the edited row. Clear any leftover overflow
    // error from a prior auto-balance session so the banner dismisses.
    setAutoBalanceError(null);
    setWorkingRows((prev) => updateFieldWithSync(id, field, newValue, prev, parentTotalUSD));
  };

  const handleApply = () => {
    onApply(workingRows);
  };

  /**
   * Deviation banners — mirrors MetricHierarchy logic, but scoped to the
   * current sibling group being edited.
   */
  const diffUSD: number | null = (() => {
    if (!liveParent?.children?.length) return null;
    const childSum = liveParent.children.reduce((sum, child) => sum + child.adjustmentUSD, 0);
    const diff = childSum - liveParent.adjustmentUSD;
    return Math.abs(diff) > 0.01 ? diff : null;
  })();

  const diffPct: number | null = (() => {
    if (!liveParent?.children?.length) return null;
    // Skip % validation when the parent's amount is 0 — children are all 0 too
    // and that is a valid balanced state, not an error (same guard as the table view).
    if (liveParent.adjustmentUSD === 0) return null;
    // Children's propagationPct always represents their share of the parent's envelope
    // and must sum to 100 — not ±100. The parent's own sign is irrelevant here.
    const childSum = liveParent.children.reduce((sum, child) => sum + child.propagationPct, 0);
    const diff = childSum - 100;
    return Math.abs(diff) > 0.01 ? diff : null;
  })();

  if (!focusedId || siblingRows.length === 0) return null;

  return (
    <Modal
      open={open}
      modalHeading="Adjust Metrics Distribution"
      modalLabel={`Values are pre-distributed based on the system forecast distribution for ${adjustmentLabel.toLowerCase()}.`}
      primaryButtonText="Apply"
      secondaryButtonText="Cancel"
      onRequestClose={onClose}
      onSecondarySubmit={onClose}
      onRequestSubmit={handleApply}
      size="sm"
      className="flow-adjust-modal"
    >
      {/* ── Adjust in: label + radios ── */}
      <div className="flow-adjust-modal__adjust-in-box">
        <span className="flow-adjust-modal__adjust-in-label">Adjust in</span>
        <RadioButtonGroup
          legendText="Adjust in"
          name="flow-modal-adjust-in"
          valueSelected={adjustIn}
          onChange={(val) => onAdjustInChange(val as "percentage" | "amount")}
          orientation="horizontal"
          className="flow-adjust-modal__radio-group"
        >
          <RadioButton labelText="Percentage" value="percentage" id="flow-modal-adjust-percentage" />
          <RadioButton labelText="Amount" value="amount" id="flow-modal-adjust-amount" />
        </RadioButtonGroup>
      </div>

      {/* ── Auto-balance toggle ── */}
      <div className="flow-adjust-modal__toggle-row">
        <Toggle
          id="flow-auto-balance"
          toggled={autoBalance}
          onToggle={(checked) => {
            onAutoBalanceChange(checked);
            setDraftValues(new Map());
            activeInputKeyRef.current = null;
            if (checked) {
              setLastEditedId(null);
              // When toggling ON, check if any sibling already exceeds the parent.
              // If so, surface the overflow error immediately so the banner appears
              // without the user having to interact with a field first.
              const field: "propagationPct" | "adjustmentUSD" =
                adjustIn === "percentage" ? "propagationPct" : "adjustmentUSD";
              // Symmetric overflow check — matches the table view (MetricHierarchy).
              // A row overflows when its absolute value exceeds the parent's absolute
              // total (for USD) or 100% (for propagation %), covering negative-amount
              // and negative-percentage overflow that a one-sided check would miss.
              const offender = siblingRows.find((r) =>
                field === "adjustmentUSD"
                  ? Math.abs(r.adjustmentUSD) > Math.abs(parentTotalUSD)
                  : Math.abs(r.propagationPct) > 100
              );
              if (offender) {
                setAutoBalanceError({
                  id: offender.id,
                  field,
                  value: field === "adjustmentUSD" ? offender.adjustmentUSD : offender.propagationPct,
                });
              }
              // If no sibling is out of range, leave autoBalanceError as-is —
              // any previously set error from a prior interaction stays visible.
            }
            // Do NOT clear autoBalanceError on toggle-off — the banner must
            // remain visible so the user knows values are still out of sync.
          }}
          size="sm"
          labelText=""
          hideLabel
        />
        <span className="flow-adjust-modal__toggle-label">
          Auto-balance
        </span>
        <AutoBalanceTooltip align="right" message={AUTO_BALANCE_MESSAGE_METRIC} />
      </div>

      {/* ── Deviation banner ── */}
      {(diffUSD !== null || diffPct !== null || autoBalanceError !== null) && (() => {
        const titleParts: string[] = [];
        const subtitleParts: string[] = [];
        const levelLabel = liveParent?.name ? ` under ${liveParent.name}` : "";

        // Auto-balance overflow: autoBalanceSiblings keeps the child sum equal to
        // the parent (redistributing siblings to negative values), so diffUSD stays
        // null. Surface the overflow via autoBalanceError instead.
        if (autoBalanceError !== null && autoBalanceError.field === "adjustmentUSD") {
          const overBy = autoBalanceError.value - parentTotalUSD;
          const absOver = Math.abs(overBy);
          const rawPct = parentTotalUSD !== 0 ? (absOver / Math.abs(parentTotalUSD)) * 100 : 0;
          const pctOfRoot = rawPct === 0 ? "0" : rawPct < 0.01 ? rawPct.toPrecision(2) : rawPct.toFixed(2);
          titleParts.push(
            `Adjustment Value over by ${fmtAmt(absOver)} (${pctOfRoot}%)`
          );
          subtitleParts.push(
            `Reduce the Adjustment Value to total ${fmtAmt(parentTotalUSD)}`
          );
        } else if (autoBalanceError !== null && autoBalanceError.field === "propagationPct") {
          const overBy = autoBalanceError.value - 100;
          const absOver = Math.abs(overBy);
          titleParts.push(`Adjustment Percentage over by ${absOver.toLocaleString("en-US")}%`);
          subtitleParts.push(`Reduce the Adjustment Percentage to total 100%`);
        } else {
          if (diffUSD !== null) {
            const absUSD = Math.abs(diffUSD);
            const isOver = diffUSD > 0;
            const rawPct = parentTotalUSD !== 0 ? (absUSD / Math.abs(parentTotalUSD)) * 100 : 0;
            const pctOfRoot = rawPct === 0 ? "0" : rawPct < 0.01 ? rawPct.toPrecision(2) : rawPct.toFixed(2);
            titleParts.push(isOver
              ? `Adjustment Value over by ${fmtAmt(absUSD)} (${pctOfRoot}%)${levelLabel}`
              : `Adjustment Value under by ${fmtAmt(absUSD)} (${pctOfRoot}%)${levelLabel}`);
            subtitleParts.push(isOver
              ? `Reduce the Adjustment Value to total ${fmtAmt(parentTotalUSD)}${levelLabel}`
              : `Increase the Adjustment Value to total ${fmtAmt(parentTotalUSD)}${levelLabel}`);
          }

          if (diffPct !== null && diffUSD === null) {
            const absPct = Math.abs(diffPct);
            const isOver = diffPct > 0;
            // Children's % always sums to 100 (their share of the parent envelope),
            // so the target in the subtitle is always 100, never -100.
            titleParts.push(isOver
              ? `Adjustment Percentage over by ${absPct.toLocaleString("en-US")}%${levelLabel}`
              : `Adjustment Percentage under by ${absPct.toLocaleString("en-US")}%${levelLabel}`);
            subtitleParts.push(isOver
              ? `Reduce the Adjustment Percentage to total 100%${levelLabel}`
              : `Increase the Adjustment Percentage to total 100%${levelLabel}`);
          }
        }
        return (
          <InlineNotification
            kind="error"
            title={`${titleParts.join(" and ")}.`}
            subtitle={subtitleParts.join(" and ").concat(".")}
            lowContrast
            hideCloseButton
            className="flow-adjust-modal__error-notification"
          />
        );
      })()}

      {/* ── Sibling metric inputs — focused node first, then the rest ── */}
      <div className="flow-adjust-modal__metrics">
        {[
          // focused node first
          ...siblingRows.filter((r) => r.id === focusedId),
          // then remaining siblings
          ...siblingRows.filter((r) => r.id !== focusedId),
        ].map((sibling) => {
          const liveRow = findNode(workingRows, sibling.id) ?? sibling;
          const isFocused = liveRow.id === focusedId;
          // Use the stored adjustmentUSD directly — it is the source of truth that
          // the flow node also displays. Re-deriving from propagationPct via pctToUSD
          // introduces floating-point drift because propagationPct is stored rounded.
          const computedUSD = liveRow.adjustmentUSD;
          const sharePct =
            parentTotalUSD !== 0
              ? parseFloat(usdToPct(liveRow.adjustmentUSD, parentTotalUSD).toFixed(1))
              : 0;
          const isInvalid =
            (!autoBalance &&
              liveRow.id === lastEditedId &&
              (adjustIn === "amount" ? diffUSD !== null : diffPct !== null)) ||
            (autoBalance &&
              autoBalanceError?.id === liveRow.id &&
              autoBalanceError?.field === (adjustIn === "amount" ? "adjustmentUSD" : "propagationPct"));

          return (
            <div
              key={liveRow.id}
              className={`flow-adjust-modal__metric-row${isFocused ? " flow-adjust-modal__metric-row--focused" : ""}`}
            >
              {/* Metric name */}
              <div className="flow-adjust-modal__metric-header">
                <span className="flow-adjust-modal__metric-name">{liveRow.name}</span>
              </div>

              {/* Number input */}
              <div
                ref={isFocused ? focusedInputRef : undefined}
                onBlur={(e) => {
                  if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                  const draftKey = adjustIn === "percentage"
                    ? `${liveRow.id}-pct`
                    : `${liveRow.id}-usd`;
                  const draft = draftValues.get(draftKey);
                  activeInputKeyRef.current = null;
                  if (draft !== undefined) {
                    if (adjustIn === "percentage") {
                      // draft is in display-space (signed by rootAmountSign).
                      // Convert back: internalPct = rootAmountSign × displayValue
                      const displayClamped = Math.max(-100, Math.min(100, draft));
                      handleValueChange(liveRow.id, rootAmountSign * displayClamped);
                    } else {
                      handleValueChange(liveRow.id, draft);
                    }
                    setDraftValues((prev) => {
                      const next = new Map(prev);
                      next.delete(draftKey);
                      return next;
                    });
                  }
                }}
              >
                <NumberInput
                  id={`flow-modal-input-${liveRow.id}`}
                  value={
                    adjustIn === "percentage"
                      // Display in sign-space: show rootAmountSign × internalPct.
                      // Draft is also stored in sign-space; converted back on commit.
                      // When root amount is 0 the percentage is meaningless — display 0.
                      ? (draftValues.get(`${liveRow.id}-pct`) ?? ((allRows[0]?.adjustmentUSD ?? 0) === 0 ? 0 : rootAmountSign * liveRow.propagationPct))
                      : (draftValues.get(`${liveRow.id}-usd`) ?? liveRow.adjustmentUSD)
                  }
                  min={adjustIn === "percentage" ? -100 : undefined}
                  step={1}
                  max={adjustIn === "percentage" ? 100 : undefined}
                  label={liveRow.name}
                  hideLabel
                  invalid={isInvalid}
                  invalidText=""
                  onChange={(_e, { value }) => {
                    const val = Number(value);
                    const draftKey = adjustIn === "percentage"
                      ? `${liveRow.id}-pct`
                      : `${liveRow.id}-usd`;
                    const isStepperClick = (_e as unknown as Event).type === "click";
                    if (isStepperClick) {
                      activeInputKeyRef.current = null;
                      setDraftValues((prev) => {
                        const next = new Map(prev);
                        next.delete(draftKey);
                        return next;
                      });
                      if (adjustIn === "percentage") {
                        // val is in display-space; convert back to internal.
                        handleValueChange(liveRow.id, rootAmountSign * val);
                      } else {
                        handleValueChange(liveRow.id, val);
                      }
                    } else {
                      // Keyboard typing — buffer display-space value; convert on blur.
                      activeInputKeyRef.current = draftKey;
                      setDraftValues((prev) => new Map(prev).set(draftKey, val));
                      if (autoBalance) {
                        const field: "propagationPct" | "adjustmentUSD" =
                          adjustIn === "percentage" ? "propagationPct" : "adjustmentUSD";
                        const exceeds =
                          field === "adjustmentUSD"
                            ? Math.abs(val) > Math.abs(parentTotalUSD)
                            : Math.abs(val) > 100;
                        if (exceeds) {
                          setAutoBalanceError({ id: liveRow.id, field, value: rootAmountSign * val });
                        } else {
                          setAutoBalanceError(null);
                        }
                      }
                    }
                  }}
                  className="flow-adjust-modal__number-input"
                />
              </div>

              {/* Sub-label */}
              {adjustIn === "amount" ? (
                <p className="flow-adjust-modal__share-label">
                  <strong>{sharePct}%</strong> of parent total
                </p>
              ) : (
                <p className="flow-adjust-modal__computed-label">
                  <strong>{fmtAmt(computedUSD)}</strong>{" "}
                  Computed amount
                </p>
              )}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface MetricFlowViewProps {
  rows: MetricRow[];
  onRowsChange?: (updated: MetricRow[]) => void;
  /** Dynamic label derived from the metric unit (e.g. "Adjustment value ($)") */
  adjustmentLabel?: string;
  /** Whether this view is currently visible — used to re-fit when shown after being hidden */
  isVisible?: boolean;
  /** Shared auto-balance state from the parent (MetricHierarchy) */
  autoBalance: boolean;
  onAutoBalanceChange: (val: boolean) => void;
  /** Overflow error from the table view, forwarded into the modal so it shows the same notification */
  autoBalanceError?: {
    id: string;
    field: "propagationPct" | "adjustmentUSD";
    value: number;
  } | null;
  /** "Adjust in" selection from PeriodAndAmount — becomes the default in AdjustMetricsModal */
  adjustIn?: "percentage" | "amount";
}

const ZOOM_STEP = 0.15;
const ZOOM_MIN = 0.2;
const ZOOM_MAX = 3;
const CANVAS_PADDING = 64;

const MetricFlowView = ({
  rows: initialRows,
  onRowsChange,
  adjustmentLabel = "Adjustment Value",
  isVisible = true,
  autoBalance,
  onAutoBalanceChange,
  autoBalanceError = null,
  adjustIn: adjustInProp = "percentage",
}: MetricFlowViewProps) => {
  const themeCtx = useContext(ThemeContext);
  const isDark = (themeCtx?.theme as string) === "dark";

  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pan, setPan] = useState({ x: CANVAS_PADDING, y: CANVAS_PADDING });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  /** id of the node the user clicked — receives focus in the modal list */
  const [focusedEditId, setFocusedEditId] = useState<string | null>(null);
  /** Parent row of the clicked node — siblings are derived from its children */
  const [editParentRow, setEditParentRow] = useState<MetricRow | null>(null);
  const [rows, setRows] = useState<MetricRow[]>(initialRows);
  /** Tracks the "Adjust in" selection inside the modal — reset to PeriodAndAmount's value on every open */
  const [modalAdjustIn, setModalAdjustIn] = useState<"percentage" | "amount">(adjustInProp);
  const isDragging = useRef(false);
  const dragStart = useRef({ mx: 0, my: 0, px: 0, py: 0 });

  // Keep local rows in sync when parent re-feeds initialRows
  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);

  /** Sign of the root adjustment total — drives the display sign of propagation percentages. */
  const rootAmountSign = (rows[0]?.adjustmentUSD ?? 0) < 0 ? -1 : 1;

  const nodes = computeLayout(rows, rootAmountSign);
  const nodeMap = new Map<string, LayoutNode>(nodes.map((n) => [n.row.id, n]));

  const maxX = Math.max(...nodes.map((n) => n.x + n.nodeW)) + CANVAS_PADDING;
  const maxY = Math.max(...nodes.map((n) => n.y)) + NODE_H + CANVAS_PADDING;

  // ── Fit to view ────────────────────────────────────────────────────────────
  const fitToView = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const { width, height } = container.getBoundingClientRect();
    const scaleX = (width - CANVAS_PADDING * 2) / maxX;
    const scaleY = (height - CANVAS_PADDING * 2) / maxY;
    const newZoom = Math.min(scaleX, scaleY, 1);
    setZoom(Math.max(ZOOM_MIN, newZoom));
    setPan({
      x: (width - maxX * newZoom) / 2,
      y: (height - maxY * newZoom) / 2,
    });
  }, [maxX, maxY]);

  // Fit on initial mount (when rows are available)
  useEffect(() => {
    fitToView();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-fit whenever the view becomes visible (was hidden via display:none)
  useEffect(() => {
    if (isVisible) {
      // rAF ensures the container has non-zero dimensions after the CSS display change
      const frame = requestAnimationFrame(() => fitToView());
      return () => cancelAnimationFrame(frame);
    }
  }, [isVisible, fitToView]);

  // Re-center the tree when entering or exiting fullscreen. The container's
  // dimensions change dramatically across the transition, so the previous
  // pan/zoom would leave the tree pinned to a corner. Double-rAF waits until
  // the browser has committed the fullscreen resize before we re-measure.
  useEffect(() => {
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => fitToView());
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [isFullscreen, fitToView]);

  // ── Fullscreen state sync ──────────────────────────────────────────────────
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      containerRef.current?.requestFullscreen?.();
    }
  }, []);

  // ── Pan ────────────────────────────────────────────────────────────────────
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    // Skip pan initiation when clicking on a flow node OR inside the modal
    // (in fullscreen the modal is rendered inside this container, so its
    // clicks would otherwise be swallowed by preventDefault below and the
    // NumberInput / buttons would appear non-editable).
    if (target.closest(".flow-node") || target.closest(".cds--modal")) return;
    isDragging.current = true;
    dragStart.current = { mx: e.clientX, my: e.clientY, px: pan.x, py: pan.y };
    e.preventDefault();
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging.current) return;
    setPan({
      x: dragStart.current.px + (e.clientX - dragStart.current.mx),
      y: dragStart.current.py + (e.clientY - dragStart.current.my),
    });
  };

  const handleMouseUp = () => {
    isDragging.current = false;
  };

  // ── Node selection ─────────────────────────────────────────────────────────
  const handleNodeSelect = (id: string) => {
    setSelectedId((prev) => (prev === id ? null : id));
  };

  // ── Edit action: open modal showing the clicked node + all its siblings ───
  const handleNodeEdit = (id: string) => {
    const node = nodeMap.get(id);
    if (!node) return;
    const parentNode = node.parentId ? nodeMap.get(node.parentId) : null;
    // Only open for non-root nodes that have a parent with siblings
    if (!parentNode) return;
    setFocusedEditId(id);
    setEditParentRow(parentNode.row);
    // Always reset "Adjust in" to whatever PeriodAndAmount currently has selected.
    setModalAdjustIn(adjustInProp);
    setModalOpen(true);
  };

  // ── Apply modal updates ────────────────────────────────────────────────────
  const handleApply = (updatedRows: MetricRow[]) => {
    setRows(updatedRows);
    onRowsChange?.(updatedRows);
    setModalOpen(false);
  };

  // ── Build edges ────────────────────────────────────────────────────────────
  const edges: EdgeProps[] = [];
  for (const node of nodes) {
    if (node.parentId) {
      const parent = nodeMap.get(node.parentId);
      if (parent) {
        edges.push({ fromX: parent.x, fromY: parent.y, fromNodeW: parent.nodeW, toX: node.x, toY: node.y });
      }
    }
  }

  const modal = (
    <AdjustMetricsModal
      open={modalOpen}
      focusedId={focusedEditId}
      parentRow={editParentRow}
      allRows={rows}
      adjustmentLabel={adjustmentLabel}
      adjustIn={modalAdjustIn}
      onAdjustInChange={setModalAdjustIn}
      autoBalance={autoBalance}
      onAutoBalanceChange={onAutoBalanceChange}
      onClose={() => setModalOpen(false)}
      onApply={handleApply}
      inheritedAutoBalanceError={autoBalanceError}
    />
  );

  return (
    <>
      <div
        ref={containerRef}
        className="flow-canvas"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        style={{ cursor: isDragging.current ? "grabbing" : "grab" }}
      >
        {/* Dotted grid */}
        <svg
          className="flow-canvas__bg"
          width="100%"
          height="100%"
          style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
        >
          <defs>
            <pattern
              id="dot-pattern"
              x={pan.x % (24 * zoom)}
              y={pan.y % (24 * zoom)}
              width={24 * zoom}
              height={24 * zoom}
              patternUnits="userSpaceOnUse"
            >
              <circle cx={zoom} cy={zoom} r={Math.max(0.5, zoom)} className="flow-dot" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#dot-pattern)" />
        </svg>

        {/* Transformable layer */}
        <svg
          className="flow-canvas__svg"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: "0 0",
            overflow: "visible",
          }}
          width={maxX}
          height={maxY}
        >
          <g className="flow-edges">
            {edges.map((edge, i) => (
              <FlowEdge key={i} {...edge} />
            ))}
          </g>
          <g className="flow-nodes">
            {nodes.map((node) => (
              <FlowNode
                key={node.row.id}
                node={node}
                selected={selectedId === node.row.id}
                onSelect={handleNodeSelect}
                onEdit={handleNodeEdit}
                isDark={isDark}
                adjustmentLabel={adjustmentLabel}
                rootAmountSign={rootAmountSign}
              />
            ))}
          </g>
        </svg>

        {/* Zoom controls */}
        <ZoomControls
          onZoomIn={() => setZoom((z) => Math.min(ZOOM_MAX, z + ZOOM_STEP))}
          onZoomOut={() => setZoom((z) => Math.max(ZOOM_MIN, z - ZOOM_STEP))}
          onFit={fitToView}
          onFullscreen={toggleFullscreen}
          isFullscreen={isFullscreen}
        />

        {/* In fullscreen the modal must live inside the fullscreen element so
            the browser's fixed-positioning viewport is the fullscreen root. */}
        {isFullscreen && modal}
      </div>

      {/* In normal mode the modal is a sibling so Carbon's position:fixed
          overlay covers the full viewport without being clipped by the canvas. */}
      {!isFullscreen && modal}
    </>
  );
};

export default MetricFlowView;
