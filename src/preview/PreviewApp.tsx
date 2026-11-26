import controls from "./previewControls.module.css";
import { useCssVariables } from "../hooks/useCssVariables";
import { DevicesIcon, SearchIcon, SunIcon, MoonIcon, ListIcon, RefreshIcon } from "../assets/icons";
import { useThemeStore } from "../infrastructure/store/themeStore";
import viewStyles from "./PreviewApp.presentation.module.css";
import React, { useState, useEffect, useMemo, useRef } from "react";
import { GenericWidgetRenderer } from "../presentation/widgets/components";
import { applyReQueryResult } from "../utils/mcp";
import { useCartStore } from "../infrastructure/store/cartStore";
import { useAuthStore } from "../infrastructure/store/authStore";
import {
  useMcpWidgetStore,
} from "../infrastructure/store/mcpWidgetStore";
import { PREVIEW_FIXTURES } from "./mocks";
import { createDocumentPreviewSession, DOCUMENT_PREVIEW_TOOLS } from "./mocks/documents";
import { createTicketPreviewSession, TICKET_PREVIEW_TOOLS } from "./mocks/tickets";
import { baseCar } from "./mocks/detail";
import { productDetailPayload } from "./mocks/productDetail";
import type {
  WidgetAudience,
  McpToolResultPayload,
} from "../domain/entities/GenericWidget";

export interface PreviewCompany {
  slug: string;
  name: string;
  themeColor: string;
  shopCatalogUrl: string;
}

export const PREVIEW_COMPANIES: PreviewCompany[] = [
  {
    slug: "apex_rentals",
    name: "Apex Car Rentals",
    themeColor: "#3b82f6",
    shopCatalogUrl: "https://apexrentals.com/catalog",
  },
  {
    slug: "nordic_stays",
    name: "Nordic Luxury Stays",
    themeColor: "#10b981",
    shopCatalogUrl: "https://nordicstays.com/catalog",
  },
  {
    slug: "lumina_tech",
    name: "Lumina Tech Store",
    themeColor: "#8b5cf6",
    shopCatalogUrl: "https://luminatech.com/shop",
  },
];

type ViewportMode = "desktop" | "mobile" | "mobile-plus";

const VIEWPORT_CONFIG: Record<
  ViewportMode,
  { label: string; width: string; height: string; icon: string }
> = {
  desktop: {
    label: "Desktop",
    width: "100%",
    height: "auto",
    icon: "💻",
  },
  mobile: {
    label: "Mobile (iPhone 390px)",
    width: "390px",
    height: "812px",
    icon: "📱",
  },
  "mobile-plus": {
    label: "Mobile Max (430px)",
    width: "430px",
    height: "880px",
    icon: "📱",
  },
};

export interface PreviewAppProps {
  embedded?: boolean;
  initialViewport?: ViewportMode;
  initialFixtureIndex?: number;
}

export const PreviewApp: React.FC<PreviewAppProps> = ({
  embedded = false,
  initialViewport = "desktop",
  initialFixtureIndex = 1,
}) => {
  const { user } = useAuthStore();
  const { isDark, toggleTheme } = useThemeStore();
  const [fixtureIndex, setFixtureIndex] = useState(initialFixtureIndex);
  const [audience, setAudience] = useState<WidgetAudience>("customer");
  const [viewport, setViewport] = useState<ViewportMode>(initialViewport);
  const [showStateInspector, setShowStateInspector] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [refreshCounter, setRefreshCounter] = useState(0);
  const [ticketResetVersion, setTicketResetVersion] = useState(0);
  const ticketSession = useRef<ReturnType<typeof createTicketPreviewSession> | null>(null);
  const documentSession = useRef<ReturnType<typeof createDocumentPreviewSession> | null>(null);
  const ticketContext = useRef<McpToolResultPayload["structuredContent"] | null>(null);
  const [activeTestHint, setActiveTestHint] = useState<string | null>(
    "Tap '📱 Test Mobile Map Fullscreen' or '📱 Test Mobile Catalog' below to quickly verify your changes.",
  );

  const subViewHistory = useMcpWidgetStore((state) => state.subViewHistory);
  const popSubView = useMcpWidgetStore((state) => state.popSubView);

  // Dynamically include the user's active company in the switcher list
  const companiesList = useMemo(() => {
    const list = [...PREVIEW_COMPANIES];
    if (user?.id) {
      const userSlug = (user as any).mcpSlug || user.id || "my_tenant";
      if (!list.some((c) => c.slug === userSlug)) {
        list.unshift({
          slug: userSlug,
          name: user.name ? `${user.name} (Active Tenant)` : "Your Company (Active)",
          themeColor: (user as any)?.uiPreference?.themeColor || "#6366f1",
          shopCatalogUrl: "",
        });
      }
    }
    return list;
  }, [user]);

  const [company, setCompany] = useState<PreviewCompany>(companiesList[0]);
  const companySelectRef = useCssVariables<HTMLSelectElement>({ "--preview-company-accent": company.themeColor });

  const addLog = (msg: string) => {
    setLogs((prev) => [
      `[${new Date().toLocaleTimeString()}] ${msg}`,
      ...prev.slice(0, 19),
    ]);
  };

  // 1. Initialize Mock openai host environment for previewing
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!(window as any).openai) {
      (window as any).openai = {};
    }

    const host = (window as any).openai;

    host.callTool = async (toolName: string, args: any) => {
      addLog(`Tool call dispatched: "${toolName}" with ${JSON.stringify(args)}`);
      const currentTicketSession = ticketSession.current;
      const currentDocumentSession = documentSession.current;
      const currentTicketContext = ticketContext.current;
      // Simulate network response latency
      await new Promise((r) => setTimeout(r, 120));

      if (Object.values(DOCUMENT_PREVIEW_TOOLS).includes(toolName as typeof DOCUMENT_PREVIEW_TOOLS[keyof typeof DOCUMENT_PREVIEW_TOOLS])) {
        if (!currentDocumentSession || currentDocumentSession !== documentSession.current) throw new Error("The local document fixture changed.");
        const result = currentDocumentSession.call(toolName, args);
        return result;
      }

      if (Object.values(TICKET_PREVIEW_TOOLS).includes(toolName as typeof TICKET_PREVIEW_TOOLS[keyof typeof TICKET_PREVIEW_TOOLS])) {
        if (!currentTicketSession || currentTicketSession !== ticketSession.current) throw new Error("The ticket preview changed before this local action completed.");
        const result = currentTicketSession.call(toolName, args);
        if (!result) throw new Error("Select a ticket-management fixture before using its local tools.");
        const context = currentTicketContext;
        result.structuredContent = {
          ...result.structuredContent,
          audience: context?.audience,
          metadata: { ...context?.metadata, ...result.structuredContent.metadata },
          ...(context && (context as any).authStrategy ? { authStrategy: (context as any).authStrategy } : {}),
        };
        if (toolName === TICKET_PREVIEW_TOOLS.list || toolName === TICKET_PREVIEW_TOOLS.delete) applyReQueryResult(result);
        addLog(`Local ticket preview updated. No network request was made.`);
        return result;
      }

      if (toolName === "get_car" || /car|vehicle/i.test(toolName)) {
        return {
          structuredContent: {
            data: {
              ...baseCar,
              id: args?.id || args?.carId || "car-1",
              name: `Enriched ${args?.id || "Vehicle"}`,
              isEnriched: true,
            },
          },
        };
      }

      if (toolName === "get_product" || /product|item/i.test(toolName)) {
        const productData = (productDetailPayload.structuredContent as any).data[0];
        return {
          structuredContent: {
            data: {
              ...productData,
              id: args?.id || args?.productId || 1,
              title: `Enriched Product #${args?.id || 1}`,
              isEnriched: true,
            },
          },
        };
      }

      if (/availab|calendar/i.test(toolName)) {
        return {
          data: {
            availableDates: ["2026-10-20", "2026-10-21", "2026-10-22", "2026-10-25"],
            conflictingBookings: [
              { pickupDate: "2026-10-23", dropoffDate: "2026-10-24", status: "CONFIRMED" },
            ],
          },
        };
      }

      return { success: true };
    };

    host.setWidgetState = (nextState: any) => {
      host.widgetState = nextState;
      setRefreshCounter((c) => c + 1);
    };

    host.requestDisplayMode = async ({ mode }: any) => {
      addLog(`Display mode requested: "${mode}"`);
      return { mode };
    };

    host.sendFollowUpMessage = ({ prompt }: any) => {
      addLog(`[sendFollowUpMessage triggered]: ${prompt}`);
    };
  }, []);

  // 2. Synchronize viewport attribute on documentElement
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (viewport === "desktop") {
      document.documentElement.dataset.previewViewport = "desktop";
    } else {
      document.documentElement.dataset.previewViewport = "mobile";
    }
  }, [viewport]);

  // 3. Prepare payload with Company & Audience stamped
  const fixture = useMemo(() => PREVIEW_FIXTURES[fixtureIndex], [fixtureIndex]);

  const preparedPayload = useMemo(() => {
    const clone = structuredClone(fixture.payload);
    clone.structuredContent.audience = audience;

    const meta = (clone.structuredContent.metadata || {}) as Record<string, any>;
    meta.companySlug = company.slug;
    meta.companyName = company.name;
    meta.themeColor = company.themeColor;
    meta.shopCatalogUrl = company.shopCatalogUrl;
    clone.structuredContent.metadata = meta;

    const auth = ((clone.structuredContent as any).authStrategy || {}) as Record<string, any>;
    auth.companySlug = company.slug;
    auth.companyName = company.name;
    auth.themeColor = company.themeColor;
    (clone.structuredContent as any).authStrategy = auth;

    return clone;
  }, [fixture, audience, company]);

  // 4. Apply result whenever fixture or company changes
  useEffect(() => {
    const cart = useCartStore.getState();
    cart.clearCart();

    addLog(`Loading fixture: "${fixture.label}" for company: "${company.name}"`);
    documentSession.current = fixture.kind === "documents" ? createDocumentPreviewSession() : null;
    ticketSession.current = fixture.kind === "tickets" ? createTicketPreviewSession(fixture.ticketScenario) : null;
    ticketContext.current = fixture.kind === "tickets" ? preparedPayload.structuredContent : null;
    applyReQueryResult(preparedPayload);

    if (fixture.kind === "cart" && fixture.cartItems) {
      fixture.cartItems.forEach(({ quantity, ...rest }) => {
        cart.addItem(rest, quantity);
      });
      const t = setTimeout(() => {
        useCartStore.getState().setViewFullCart(true);
      }, 80);
      return () => clearTimeout(t);
    }
  }, [preparedPayload, fixture.kind, fixture.ticketScenario, fixture.cartItems, company.name, fixture.label]);

  // Track subview transitions
  useEffect(() => {
    if (subViewHistory.length > 0) {
      const top = subViewHistory[subViewHistory.length - 1];
      addLog(`SubView pushed: "${top.title}" (${top.blockType || "generic"})`);
    } else {
      addLog(`SubView history root`);
    }
  }, [subViewHistory.length]);

  // Read current company state for State Inspector
  const currentStateSnapshot = useMemo(() => {
    if (typeof window === "undefined") return { openaiState: {}, localStorageState: {} };
    const openaiState = (window as any).openai?.widgetState || {};
    const localEntries: Record<string, any> = {};

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith("mcp_") || k === "last_mcp_widget_result")) {
          try {
            localEntries[k] = JSON.parse(localStorage.getItem(k) || "");
          } catch {
            localEntries[k] = localStorage.getItem(k);
          }
        }
      }
    } catch {}

    return { openaiState, localStorageState: localEntries };
  }, [refreshCounter, company, showStateInspector]);

  const activeVarName = `company_${company.slug}`;
  const activeStorageKey = `mcp_widget_result_${company.slug}`;

  const resetTicketPreview = () => {
    if (!ticketSession.current || !ticketContext.current) return;
    const session = createTicketPreviewSession(fixture.ticketScenario);
    ticketSession.current = session;
    setTicketResetVersion((version) => version + 1);
    const result = session.snapshot();
    result.structuredContent.audience = ticketContext.current.audience;
    result.structuredContent.metadata = { ...ticketContext.current.metadata, ...result.structuredContent.metadata };
    useMcpWidgetStore.getState().clearSubViews();
    applyReQueryResult(result);
    addLog("Ticket preview reset to its synthetic starting records.");
  };

  // Quick verification presets for user convenience
  const handleRunPreset = (presetId: string) => {
    popSubView();
    if (presetId === "tickets") {
      const index = PREVIEW_FIXTURES.findIndex((entry) => entry.kind === "tickets" && entry.ticketScenario === "list");
      if (index >= 0) setFixtureIndex(index);
      setAudience("admin");
      setActiveTestHint("Ticket management uses synthetic data only. Click Edit beside a ticket for status, assignee and description. Use Table view for search, create and delete. Reset tickets restores the starting samples. Use the fixture selector for nested detail and empty results.");
      addLog("Preset activated: Ticket management with local mock actions");
    } else if (presetId === "mobile_map") {
      setViewport("mobile");
      // Find "Map catalog (cars)" fixture
      const idx = PREVIEW_FIXTURES.findIndex((f) => /map catalog/i.test(f.label));
      setFixtureIndex(idx >= 0 ? idx : 1);
      setActiveTestHint(
        "🎯 Test 1 (Map on Mobile): Click any car card in the carousel or tap a marker. The Single Item View will open full screen (covering the whole layout, NO desktop sidebar dock). Click '← Back' inside the card to return to the map.",
      );
      addLog("Preset activated: Mobile Map Fullscreen Drilldown");
    } else if (presetId === "mobile_catalog") {
      setViewport("mobile");
      // Find "Catalog (products)" fixture
      const idx = PREVIEW_FIXTURES.findIndex((f) => /catalog \(products\)/i.test(f.label));
      setFixtureIndex(idx >= 0 ? idx : 0);
      setActiveTestHint(
        "🎯 Test 2 (Catalog on Mobile): Tap any product card below. The Single Item View will open immediately with full specs, price, and actions (no blank screen). Click '← Back' to return to products.",
      );
      addLog("Preset activated: Mobile Product Catalog Drilldown");
    } else if (presetId === "company_isolation") {
      setShowStateInspector(true);
      setActiveTestHint(
        "🎯 Test 3 (Multi-Company State Isolation): Switch companies above (Apex, Nordic, Lumina). Notice each company writes to its own isolated variable `company_<slug>` in window.openai.widgetState and localStorage. Zero UI collision or GPT hallucination!",
      );
      addLog("Preset activated: Multi-Company State Isolation Check");
    } else if (presetId === "desktop_map") {
      setViewport("desktop");
      const idx = PREVIEW_FIXTURES.findIndex((f) => /map catalog/i.test(f.label));
      setFixtureIndex(idx >= 0 ? idx : 1);
      setActiveTestHint(
        "🎯 Desktop Mode: On desktop screens (>768px), clicking a car docks the detail panel on the side while keeping the map interactively visible.",
      );
      addLog("Preset activated: Desktop Map View with Docked Sidebar");
    }
  };

  return (
    <div
      className={[viewStyles.layout7, (embedded ? viewStyles.element1 : viewStyles.element2), (embedded ? viewStyles.element3 : viewStyles.element4), (embedded ? viewStyles.element5 : viewStyles.element6)].filter(Boolean).join(" ")}
    >
      {/* Top Testing Header Bar */}
      <header
        className={viewStyles.layout8}
      >
        <div className={viewStyles.layout9} >
          <div
            className={viewStyles.surface10}
          />
          <span className={viewStyles.text11} >
            Widget Preview Harness
          </span>
          {embedded && (
            <span
              className={viewStyles.text12}
            >
              EMBEDDED
            </span>
          )}
        </div>

        {/* Layout Selector */}
        <div className={viewStyles.layout13} >
          <label
            htmlFor="fixture-select"
            className={viewStyles.text14}
          >
            Fixture:
          </label>
          <select
            id="fixture-select"
            value={fixtureIndex}
            onChange={(e) => {
              popSubView();
              setFixtureIndex(Number(e.target.value));
            }}
            className={viewStyles.text15}
          >
            {PREVIEW_FIXTURES.map((f, i) => (
              <option key={f.label} value={i}>
                {f.label}
              </option>
            ))}
          </select>
        </div>

        {/* Viewport Switcher */}
        <div className={viewStyles.layout16} >
          <span className={viewStyles.text17} >
            Viewport:
          </span>
          <div
            className={viewStyles.layout18}
          >
            {(["desktop", "mobile", "mobile-plus"] as ViewportMode[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setViewport(v)}
                className={[viewStyles.button23, (viewport === v ? viewStyles.button19 : viewStyles.button20), (viewport === v ? viewStyles.button21 : viewStyles.button22)].filter(Boolean).join(" ")}
              >
                <DevicesIcon size={16} />
                <span>
                  {v === "desktop"
                    ? "Desktop"
                    : v === "mobile"
                      ? "Mobile (390px)"
                      : "Max (430px)"}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Company Switcher */}
        <div className={viewStyles.layout24} >
          <span className={viewStyles.text25} >
            Company:
          </span>
          <select
            value={company.slug}
            onChange={(e) => {
              const selected = companiesList.find((c) => c.slug === e.target.value);
              if (selected) {
                popSubView();
                setCompany(selected);
              }
            }}
            className={`${viewStyles.text26} ${controls.companySelect}`} ref={companySelectRef}
          >
            {companiesList.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name} ({c.slug})
              </option>
            ))}
          </select>
        </div>

        {/* Audience */}
        <div className={viewStyles.layout27} >
          <button
            type="button"
            onClick={() => setAudience("customer")}
            className={[viewStyles.button32, controls.audience, (audience === "customer" ? viewStyles.button28 : viewStyles.button29), (audience === "customer" ? viewStyles.button30 : viewStyles.button31)].filter(Boolean).join(" ")} aria-pressed={audience === "customer"}
          >
            Customer
          </button>
          <button
            type="button"
            onClick={() => setAudience("admin")}
            className={[viewStyles.button37, controls.audience, (audience === "admin" ? viewStyles.button33 : viewStyles.button34), (audience === "admin" ? viewStyles.button35 : viewStyles.button36)].filter(Boolean).join(" ")} aria-pressed={audience === "admin"}
          >
            Admin
          </button>
        </div>

        <button type="button" className={controls.themeButton} onClick={toggleTheme} aria-label={isDark ? "Switch preview to light theme" : "Switch preview to dark theme"}>
          {isDark ? <SunIcon size={16} /> : <MoonIcon size={16} />}
        </button>

        {/* State Inspector Toggle */}
        <button
          type="button"
          onClick={() => setShowStateInspector(!showStateInspector)}
          className={[viewStyles.button40, (showStateInspector ? viewStyles.button38 : viewStyles.button39)].filter(Boolean).join(" ")}
        >
          <SearchIcon size={16} />
          <span>{showStateInspector ? "Hide State Inspector" : "Inspect State Variables"}</span>
        </button>

        {/* Fullscreen external opener for embedded mode */}
        {embedded && (
          <a
            href="/preview"
            target="_blank"
            rel="noopener noreferrer"
            className={viewStyles.layout41}
          >
            <span>Open Studio</span>
            <span>↗</span>
          </a>
        )}
      </header>

      {/* Quick Test Presets Navigation Bar */}
      <div
        className={viewStyles.layout42}
      >
        <span className={viewStyles.text43} >
          ⚡ 1-Click Verification Tests:
        </span>
        <button type="button" className={controls.ticketButton} onClick={() => handleRunPreset("tickets")}><ListIcon size={16} />Ticket management</button>
        {fixture.kind === "tickets" && <button type="button" className={controls.ticketButton} onClick={resetTicketPreview}><RefreshIcon size={16} />Reset tickets</button>}
        <button
          type="button"
          onClick={() => handleRunPreset("mobile_map")}
          className={[viewStyles.button46, (viewport === "mobile" && /map/i.test(fixture.label) ? viewStyles.button44 : viewStyles.button45)].filter(Boolean).join(" ")}
        >
          <span>📱</span>
          <span>Test Mobile Map Drilldown</span>
        </button>
        <button
          type="button"
          onClick={() => handleRunPreset("mobile_catalog")}
          className={[viewStyles.button49, (viewport === "mobile" && /catalog \(products\)/i.test(fixture.label) ? viewStyles.button47 : viewStyles.button48)].filter(Boolean).join(" ")}
        >
          <span>📱</span>
          <span>Test Mobile Catalog Drilldown</span>
        </button>
        <button
          type="button"
          onClick={() => handleRunPreset("company_isolation")}
          className={[viewStyles.button52, (showStateInspector ? viewStyles.button50 : viewStyles.button51)].filter(Boolean).join(" ")}
        >
          <span>🏢</span>
          <span>Test Company State Separation</span>
        </button>
        <button
          type="button"
          onClick={() => handleRunPreset("desktop_map")}
          className={[viewStyles.button55, (viewport === "desktop" && /map/i.test(fixture.label) ? viewStyles.button53 : viewStyles.button54)].filter(Boolean).join(" ")}
        >
          <span>💻</span>
          <span>Test Desktop Map Dock</span>
        </button>
      </div>

      {fixture.kind === "tickets" && <p className={controls.ticketNotice} role="note">Ticket preview only: all records and tool responses are dummy data. Create, update and delete stay in memory; changing fixture, company or audience resets them. Use Admin and the inline Edit button for supported fields; use the table for create and delete.</p>}

      {/* Guided Test Hint Callout Banner */}
      {activeTestHint && (
        <div
          className={viewStyles.layout56}
        >
          <div className={viewStyles.layout57} >
            <span>💡</span>
            <span>{activeTestHint}</span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTestHint(null)}
            className={viewStyles.button58}
          >
            ✕
          </button>
        </div>
      )}

      {/* Real-time Status Banner */}
      <div
        className={viewStyles.layout59}
      >
        <div className={viewStyles.layout60} >
          <span className={viewStyles.text61} >Active Company:</span>
          <span className={viewStyles.text62} >{company.name}</span>
          <span
            className={viewStyles.text63}
          >
            slug: {company.slug}
          </span>
        </div>

        <div className={viewStyles.layout64} >
          <span className={viewStyles.text65} >State Variable:</span>
          <code className={viewStyles.text66} >
            openai.widgetState.{activeVarName}
          </code>
        </div>

        <div className={viewStyles.layout67} >
          <span className={viewStyles.text68} >Storage Key:</span>
          <code className={viewStyles.text69} >
            {activeStorageKey}
          </code>
        </div>

        {subViewHistory.length > 0 && (
          <div className={viewStyles.layout70} >
            <span
              className={viewStyles.text71}
            >
              Full-Screen SubView: {subViewHistory[subViewHistory.length - 1].title}
            </span>
            <button
              type="button"
              onClick={() => popSubView()}
              className={viewStyles.button72}
            >
              ← Pop to Root
            </button>
          </div>
        )}
      </div>

      {/* Main Preview Container */}
      <main
        className={[viewStyles.layout77, controls.stage, (viewport === "desktop" ? viewStyles.element73 : viewStyles.element74), (viewport === "desktop" ? viewStyles.surface75 : viewStyles.surface76)].filter(Boolean).join(" ")} data-mobile={viewport !== "desktop"} data-embedded={embedded}
      >
        {viewport === "desktop" ? (
          /* Desktop Mode: Full width widget rendering */
          <div className={[viewStyles.element80, (embedded ? viewStyles.element78 : viewStyles.element79)].filter(Boolean).join(" ")} >
            <GenericWidgetRenderer key={`${company.slug}:${fixtureIndex}:${audience}:${ticketResetVersion}`} />
          </div>
        ) : (
          /* Mobile Mode: Realistic Phone Device Mockup */
          <div
            className={[viewStyles.layout83, controls.frame, (embedded ? viewStyles.element81 : viewStyles.element82)].filter(Boolean).join(" ")} data-viewport={viewport} data-embedded={embedded}
          >
            {/* Phone Top Notch / Dynamic Island */}
            <div
              className={viewStyles.layout84}
            >
              <div
                className={viewStyles.surface85}
              />
              <div
                className={viewStyles.surface86}
              />
            </div>

            {/* Mobile Status Bar */}
            <div
              className={viewStyles.layout87}
            >
              <span>9:41</span>
              <div className={viewStyles.layout88} >
                <span>5G</span>
                <span>📶</span>
                <span>🔋 100%</span>
              </div>
            </div>

            {/* Mobile Sub-view back bar indicator */}
            {subViewHistory.length > 0 && (
              <div
                className={viewStyles.layout89}
              >
                <button
                  type="button"
                  onClick={() => popSubView()}
                  className={viewStyles.button90}
                >
                  &larr; Back to {/map/i.test(fixture.label) ? "Map" : "Catalog"}
                </button>
                <span className={viewStyles.text91} >
                  Full Screen Drilldown Active
                </span>
              </div>
            )}

            {/* Scrollable Widget Content inside Phone Container */}
            <div
              className={viewStyles.element92}
            >
              <GenericWidgetRenderer key={`${company.slug}:${fixtureIndex}:${audience}:${ticketResetVersion}`} />
            </div>

            {/* Bottom Home Indicator Bar */}
            <div
              className={viewStyles.layout93}
            >
              <div
                className={viewStyles.surface94}
              />
            </div>
          </div>
        )}
      </main>

      {/* State Inspector Drawer */}
      {showStateInspector && (
        <aside
          className={viewStyles.layout95}
        >
          <div
            className={viewStyles.layout96}
          >
            <div className={viewStyles.layout97} >
              <span className={viewStyles.element98} >🔍</span>
              <h3 className={viewStyles.heading99} >
                MCP Company State Inspector
              </h3>
              <span
                className={viewStyles.text100}
              >
                ✓ Isolated per company
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowStateInspector(false)}
              className={viewStyles.button101}
            >
              ✕
            </button>
          </div>

          <div
            className={viewStyles.layout102}
          >
            {/* Quick Test Instructions */}
            <div
              className={viewStyles.text103}
            >
              <strong>State Isolation Verification:</strong> When you switch companies above, this
              company&apos;s state is stored in its own dedicated variable <code>{activeVarName}</code>{" "}
              inside <code>openai.widgetState</code> and in <code>localStorage</code> under{" "}
              <code>{activeStorageKey}</code>. Neither state will ever overwrite other companies!
            </div>

            {/* Active Company Dedicated Variable */}
            <div>
              <div
                className={viewStyles.text104}
              >
                1. window.openai.widgetState.{activeVarName}
              </div>
              <pre
                className={viewStyles.text105}
              >
                {JSON.stringify(
                  currentStateSnapshot.openaiState[activeVarName] || {
                    status: "Empty (switch company to seed)",
                  },
                  null,
                  2,
                )}
              </pre>
            </div>

            {/* All Isolated Companies in State */}
            <div>
              <div
                className={viewStyles.text106}
              >
                2. window.openai.widgetState.companies (All Registered Companies)
              </div>
              <pre
                className={viewStyles.text107}
              >
                {JSON.stringify(currentStateSnapshot.openaiState.companies || {}, null, 2)}
              </pre>
            </div>

            {/* LocalStorage Keys */}
            <div>
              <div
                className={viewStyles.text108}
              >
                3. Isolated LocalStorage Entries
              </div>
              <pre
                className={viewStyles.text109}
              >
                {JSON.stringify(currentStateSnapshot.localStorageState, null, 2)}
              </pre>
            </div>

            {/* Recent Event Logs */}
            <div>
              <div
                className={viewStyles.text110}
              >
                4. Live Activity Stream
              </div>
              <div
                className={viewStyles.text111}
              >
                {logs.length === 0 ? (
                  <div>No activity recorded yet</div>
                ) : (
                  logs.map((log, idx) => (
                    <div
                      key={idx}
                      className={viewStyles.element112}
                    >
                      {log}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
};
