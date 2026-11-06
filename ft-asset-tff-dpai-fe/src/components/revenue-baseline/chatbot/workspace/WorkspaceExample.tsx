import React, {
  useState,
  useCallback,
  useEffect,
  useContext,
  useMemo,
  useRef,
} from "react";
import { LineChart, GroupedBarChart, ScaleTypes } from "@carbon/charts-react";
import "@carbon/charts-react/styles.css";
import { ThemeContext } from "@carbon/react";
import { PanelType } from "@carbon/ai-chat";
import type { ChatInstance } from "@carbon/ai-chat";
import WorkspaceShell, {
  WorkspaceShellHeader,
  WorkspaceShellBody,
  WorkspaceShellFooter,
} from "@carbon/ai-chat-components/es/react/workspace-shell.js";
import Toolbar from "@carbon/ai-chat-components/es/react/toolbar.js";
import { AILabel } from "@carbon/react";
import Close16 from "@carbon/icons-react/es/Close.js";
import Maximize16 from "@carbon/icons-react/es/Maximize.js";
import Minimize16 from "@carbon/icons-react/es/Minimize.js";

// ---------------------------------------------------------------------------
// Fallback answer payload — used when no additionalData is provided at runtime.
// Replace this with real backend data by passing it via additionalData.
// ---------------------------------------------------------------------------
// const FALLBACK_ANSWER = {
//   markdown:
//     "**Monthly revenue trend — FY2024–FY2025**\n\nRevenue grew at a steady ~16% year-over-year pace across the two-year period, with the usual seasonal step-up each December.\n\n{CHART_PLACEHOLDER_chart_id_1}\n\nComparing the same months year-over-year shows the growth held fairly consistently across the calendar rather than being concentrated in one quarter.\n\n{CHART_PLACEHOLDER_chart_id_2}",
//   components: {
//     charts: [
//       {
//         id: "chart_id_1",
//         type: "LineChart",
//         title: "Monthly revenue — Jan 2024 to Dec 2025",
//         data: [
//           { group: "Revenue", key: "Jan 2024", value: 2.8 },
//           { group: "Revenue", key: "Feb 2024", value: 2.78 },
//           { group: "Revenue", key: "Mar 2024", value: 3.05 },
//           { group: "Revenue", key: "Apr 2024", value: 2.92 },
//           { group: "Revenue", key: "May 2024", value: 2.97 },
//           { group: "Revenue", key: "Jun 2024", value: 3.15 },
//           { group: "Revenue", key: "Jul 2024", value: 3.02 },
//           { group: "Revenue", key: "Aug 2024", value: 3.08 },
//           { group: "Revenue", key: "Sep 2024", value: 3.35 },
//           { group: "Revenue", key: "Oct 2024", value: 3.18 },
//           { group: "Revenue", key: "Nov 2024", value: 3.27 },
//           { group: "Revenue", key: "Dec 2024", value: 3.85 },
//           { group: "Revenue", key: "Jan 2025", value: 3.25 },
//           { group: "Revenue", key: "Feb 2025", value: 3.22 },
//           { group: "Revenue", key: "Mar 2025", value: 3.54 },
//           { group: "Revenue", key: "Apr 2025", value: 3.39 },
//           { group: "Revenue", key: "May 2025", value: 3.45 },
//           { group: "Revenue", key: "Jun 2025", value: 3.65 },
//           { group: "Revenue", key: "Jul 2025", value: 3.5 },
//           { group: "Revenue", key: "Aug 2025", value: 3.57 },
//           { group: "Revenue", key: "Sep 2025", value: 3.89 },
//           { group: "Revenue", key: "Oct 2025", value: 3.69 },
//           { group: "Revenue", key: "Nov 2025", value: 3.79 },
//           { group: "Revenue", key: "Dec 2025", value: 4.47 },
//         ],
//         options: {
//           axes: {
//             bottom: { mapsTo: "key", scaleType: "labels" },
//             left: { mapsTo: "value", title: "Revenue ($M)" },
//           },
//           height: "300px",
//         },
//       },
//       {
//         id: "chart_id_2",
//         type: "GroupedBarChart",
//         title: "Revenue by month — 2024 vs 2025",
//         data: [
//           { group: "2024", key: "Jan", value: 2.8 },
//           { group: "2024", key: "Feb", value: 2.78 },
//           { group: "2024", key: "Mar", value: 3.05 },
//           { group: "2024", key: "Apr", value: 2.92 },
//           { group: "2024", key: "May", value: 2.97 },
//           { group: "2024", key: "Jun", value: 3.15 },
//           { group: "2024", key: "Jul", value: 3.02 },
//           { group: "2024", key: "Aug", value: 3.08 },
//           { group: "2024", key: "Sep", value: 3.35 },
//           { group: "2024", key: "Oct", value: 3.18 },
//           { group: "2025", key: "Oct", value: 3.69 },
//           { group: "2025", key: "Nov", value: 3.79 },
//           { group: "2025", key: "Dec", value: 4.47 },
//         ],
//         options: {
//           axes: {
//             bottom: { mapsTo: "key", scaleType: "labels" },
//             left: { mapsTo: "value", title: "Revenue ($M)" },
//           },
//           height: "300px",
//         },
//       },
//     ],
//   },
// };

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface ChartDef {
  id: string;
  type: "LineChart" | "GroupedBarChart" | string;
  title?: string;
  data: any[];
  options: any;
}

interface WorkspaceExampleProps {
  instance: ChatInstance;
  workspaceId?: string;
  additionalData?: any;
  onMaximizeToggle?: (isMaximized: boolean) => void;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Returns the writable-element <div> the chat shell uses as the workspace slot. */
function getWorkspaceHostElement(instance: ChatInstance): HTMLElement | null {
  const el = (instance as any).writeableElements?.["workspacePanelElement"];
  return el instanceof HTMLElement ? el : null;
}

/**
 * Build a chart options object merged with the current Carbon theme so every
 * chart automatically respects dark / light mode.
 */
function buildOptions(raw: any, currentTheme: string): any {
  return {
    toolbar: { enabled: false },
    ...raw,
    axes: {
      ...raw?.axes,
      bottom: {
        ...raw?.axes?.bottom,
        scaleType:
          raw?.axes?.bottom?.scaleType === "labels"
            ? ScaleTypes.LABELS
            : raw?.axes?.bottom?.scaleType,
      },
    },
    theme: currentTheme,
  };
}

/** Renders a single chart definition to a React element. */
function renderChart(chart: ChartDef, themeValue: string): React.ReactElement {
  const options = buildOptions(chart.options, themeValue);

  return (
    <div key={chart.id} className="workspace-chart-block">
      {chart.title && <p className="workspace-chart-title">{chart.title}</p>}
      {chart.type === "LineChart" ? (
        <LineChart data={chart.data} options={options} />
      ) : (
        <GroupedBarChart data={chart.data} options={options} />
      )}
    </div>
  );
}

/**
 * Split the markdown on `{CHART_PLACEHOLDER_<id>}` tokens and interleave the
 * matching chart elements between the text segments.
 */
function renderMarkdownWithCharts(
  markdown: string,
  chartMap: Map<string, ChartDef>,
  themeValue: string,
): React.ReactNode[] {
  // Regex captures the chart id from each placeholder token
  const parts = markdown.split(/(\{CHART_PLACEHOLDER_[^}]+\})/g);

  return parts.map((part, i) => {
    const match = part.match(/^\{CHART_PLACEHOLDER_([^}]+)\}$/);
    if (match) {
      const chartId = match[1];
      const chart = chartMap.get(chartId);
      if (chart) {
        return renderChart(chart, themeValue);
      }
      // Placeholder present but no matching chart — skip silently
      return null;
    }

    // Plain text segment — convert basic markdown (bold, newlines) to JSX
    if (!part) return null;

    const lines = part.split("\n");
    return (
      <React.Fragment key={i}>
        {lines.map((line, j) => {
          // Render **bold** inline
          const segments = line.split(/(\*\*[^*]+\*\*)/g);
          const rendered = segments.map((seg, k) => {
            if (seg.startsWith("**") && seg.endsWith("**")) {
              return <strong key={k}>{seg.slice(2, -2)}</strong>;
            }
            return seg;
          });
          return (
            <React.Fragment key={j}>
              {rendered}
              {j < lines.length - 1 && <br />}
            </React.Fragment>
          );
        })}
      </React.Fragment>
    );
  });
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export function WorkspaceExample({
  instance,
  workspaceId,
  additionalData,
  onMaximizeToggle,
}: WorkspaceExampleProps) {
  const themeCtx = useContext(ThemeContext);
  const themeValue: string = (themeCtx as any)?.theme ?? "g100";

  const panel = instance.customPanels?.getPanel(PanelType.WORKSPACE);
  const [isMaximized, setIsMaximized] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 672);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 672);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);
  // Captures the host element's inline cssText before maximize so that Restore
  // returns to the exact pre-maximize state (e.g. after the user has resized).
  const preMaximizeStyleRef = useRef<string>("");

  // Resolve the backend answer payload. The workspace can receive either the
  // raw rai_response payload or the flattened { markdown, components } object.
  const answer = additionalData?.rai_response ?? additionalData ?? {};
  const markdown: string = answer.markdown ?? "";
  const charts: ChartDef[] = answer.components?.charts ?? [];

  // Build a lookup map of chart id → chart definition
  const chartMap = useMemo<Map<string, ChartDef>>(() => {
    const m = new Map<string, ChartDef>();
    charts.forEach((c: ChartDef) => m.set(c.id, c));
    return m;
  }, [charts]);

  // Derive a title from the first bold text in the markdown, or fall back to a generic string
  const panelTitle = useMemo(() => {
    const boldMatch = markdown.match(/\*\*([^*]+)\*\*/);
    return boldMatch ? boldMatch[1] : "Analysis";
  }, [markdown]);

  // On mobile, add a body class as soon as the workspace panel mounts so CSS
  // can hide the chat shell (history toggle, close button, input bar) behind it.
  useEffect(() => {
    if (isMobile) {
      document.body.classList.add("workspace-mobile-active");
    } else {
      document.body.classList.remove("workspace-mobile-active");
    }
  }, [isMobile]);

  // Clean up host element styles on unmount — restore pre-maximize style if needed
  useEffect(() => {
    return () => {
      const host = getWorkspaceHostElement(instance);
      if (host) {
        host.removeAttribute("data-workspace-maximized");
        host.style.cssText = preMaximizeStyleRef.current;
        preMaximizeStyleRef.current = "";
      }
      document.body.classList.remove("workspace-overlay-active");
      document.body.classList.remove("workspace-mobile-active");
    };
  }, [instance]);

  const handleClose = useCallback(() => {
    const host = getWorkspaceHostElement(instance);
    if (host) {
      host.removeAttribute("data-workspace-maximized");
      // Restore the pre-maximize style so the slot returns to its previous size
      host.style.cssText = preMaximizeStyleRef.current;
      preMaximizeStyleRef.current = "";
    }
    // Remove body classes
    document.body.classList.remove("workspace-overlay-active");
    document.body.classList.remove("workspace-mobile-active");
    // Tell the parent the maximized state is gone so it can re-enable the resize handle
    if (isMaximized) {
      onMaximizeToggle?.(false);
    }
    setIsMaximized(false);
    panel?.close();
  }, [instance, panel, isMaximized, onMaximizeToggle]);

  const handleMaximize = useCallback(() => {
    const host = getWorkspaceHostElement(instance);
    if (!host) {
      console.warn(
        "[WorkspaceExample] hostElement not found — cannot maximize",
      );
      return;
    }

    const next = !isMaximized;
    setIsMaximized(next);

    if (next) {
      // Save current inline style so Restore returns to the exact pre-maximize state
      preMaximizeStyleRef.current = host.style.cssText;
      // Overlay the entire application (below the 48px header) using fixed positioning
      host.setAttribute("data-workspace-maximized", "");
      host.style.cssText = "";
      host.style.position = "fixed";
      host.style.top = "48px";
      // Start after the 48px side nav rail so the workspace never hides under it
      host.style.left = "48px";
      host.style.right = "0";
      host.style.bottom = "0";
      host.style.zIndex = "9000";
      host.style.width = "calc(100vw - 48px)";
      host.style.height = "calc(100vh - 48px)";
      // Push all other page content behind the overlay
      document.body.classList.add("workspace-overlay-active");
    } else {
      // Restore to the style captured before maximize
      host.removeAttribute("data-workspace-maximized");
      host.style.cssText = preMaximizeStyleRef.current;
      preMaximizeStyleRef.current = "";
      document.body.classList.remove("workspace-overlay-active");
    }

    onMaximizeToggle?.(next);
  }, [instance, isMaximized, onMaximizeToggle]);

  const toolbarActions = [
    ...(!isMobile
      ? [
          {
            id: "maximize",
            text: isMaximized ? "Restore" : "Maximize",
            icon: isMaximized ? Minimize16 : Maximize16,
            onClick: handleMaximize,
          },
        ]
      : []),
    {
      id: "close",
      text: "Close",
      fixed: true,
      icon: Close16,
      onClick: handleClose,
    },
  ];

  const footerActions = [
    {
      id: "cancel",
      label: "Close",
      kind: "ghost",
      payload: {},
    },
  ];

  const handleWorkspaceFooterClick = (event: any) => {
    const { id } = event.detail;
    if (id === "cancel") {
      handleClose();
    }
  };

  return (
    <WorkspaceShell autoCollapsibleHeader>
      <Toolbar slot="toolbar" actions={toolbarActions} overflow>
        {/* <div slot="title" data-fixed>
          {panelTitle}
        </div> */}
        <AILabel size="2xs" autoAlign={false} align="bottom">
          <h4 style={{ marginBottom: "0.5rem" }}>
            Powered by IBM Touchless Forecasting for Finance
          </h4>
          <div>
            IBM Touchless Forecasting for Finance is powered by the latest AI
            models to intelligently process conversations and provide help
            whenever and wherever you may need it.
          </div>
        </AILabel>
      </Toolbar>

      <WorkspaceShellHeader titleText={panelTitle} subTitleText="" />

      <WorkspaceShellBody>
        <div className="workspace-answer-body">
          {renderMarkdownWithCharts(markdown, chartMap, themeValue)}
        </div>
      </WorkspaceShellBody>

      <WorkspaceShellFooter
        onFooterClicked={handleWorkspaceFooterClick}
        actions={footerActions}
      />
    </WorkspaceShell>
  );
}

// Made with Bob
