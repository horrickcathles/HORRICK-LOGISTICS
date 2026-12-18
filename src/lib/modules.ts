/**
 * The product's module map: one source of truth for the sidebar, the command
 * palette and the roadmap. A module only gets an `href` once its page really
 * works; until then it is listed with `status: "soon"` and cannot be opened.
 */

export type ModuleStatus = "live" | "soon" | "needs_integration";

export type AppModule = {
  key: string;
  label: string;
  group: "Overview" | "Operations" | "People & customers" | "Money" | "Assets & compliance" | "Intelligence" | "Workspace";
  icon: string; // lucide icon name, resolved in the client component
  href?: string;
  status: ModuleStatus;
  /** Shown on hover for modules that are not live yet. */
  note?: string;
};

export const MODULES: AppModule[] = [
  { key: "overview", label: "Executive Overview", group: "Overview", icon: "Gauge", href: "/dashboard", status: "live" },

  { key: "fleet", label: "Fleet Management", group: "Operations", icon: "Truck", href: "/trucks", status: "live" },
  { key: "trips", label: "Trip Management", group: "Operations", icon: "Route", href: "/trips", status: "live" },
  { key: "dispatch", label: "Dispatch & Operations", group: "Operations", icon: "ClipboardList", status: "soon", note: "Phase 3: dispatch board and trip workflow" },
  { key: "tracking", label: "Live Tracking", group: "Operations", icon: "MapPin", status: "needs_integration", note: "Needs a GPS / telematics data source" },

  { key: "drivers", label: "Drivers & Staff", group: "People & customers", icon: "Users", href: "/drivers", status: "live" },
  { key: "customers", label: "Customers & Contracts", group: "People & customers", icon: "Building2", status: "soon", note: "Phase 2: customer records and contracts" },

  { key: "finance", label: "Financial Intelligence", group: "Money", icon: "LineChart", status: "soon", note: "Phase 2: P&L, cash flow and per-route profitability" },
  { key: "fuel", label: "Fuel & Expenses", group: "Money", icon: "Fuel", href: "/expenses", status: "live" },
  { key: "invoices", label: "Invoices & Payments", group: "Money", icon: "Receipt", status: "soon", note: "Phase 2: invoices, payments and balances" },

  { key: "maintenance", label: "Maintenance & Repairs", group: "Assets & compliance", icon: "Wrench", status: "soon", note: "Phase 2: service history and reminders" },
  { key: "documents", label: "Documents & Compliance", group: "Assets & compliance", icon: "FileCheck2", status: "soon", note: "Phase 3: insurance, licences and expiry tracking" },

  { key: "ai", label: "AI Intelligence", group: "Intelligence", icon: "Sparkles", status: "needs_integration", note: "Phase 4: needs an AI API key on the server" },
  { key: "reports", label: "Reports & Analytics", group: "Intelligence", icon: "BarChart3", status: "soon", note: "Phase 3: CSV, PDF and printable reports" },

  { key: "notifications", label: "Notifications", group: "Workspace", icon: "Bell", status: "soon", note: "Phase 3: in-app alerts, then email / SMS / WhatsApp" },
  { key: "integrations", label: "Integrations", group: "Workspace", icon: "Plug", status: "soon", note: "Nothing connected yet" },
  { key: "settings", label: "Administration & Settings", group: "Workspace", icon: "Settings", status: "soon", note: "Phase 2: company profile, team and roles" },
];

export const MODULE_GROUPS = [...new Set(MODULES.map((m) => m.group))];
