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
  { key: "dispatch", label: "Dispatch & Operations", group: "Operations", icon: "ClipboardList", href: "/dispatch", status: "live" },
  { key: "cargo", label: "Tanker Checks", group: "Operations", icon: "Droplets", href: "/cargo", status: "live" },
  { key: "tracking", label: "Live Tracking", group: "Operations", icon: "MapPin", status: "needs_integration", note: "Needs a GPS / telematics data source" },

  { key: "drivers", label: "Drivers & Staff", group: "People & customers", icon: "Users", href: "/drivers", status: "live" },
  { key: "driver_performance", label: "Driver Performance", group: "People & customers", icon: "Award", href: "/drivers/performance", status: "live" },
  { key: "customers", label: "Customers & Contracts", group: "People & customers", icon: "Building2", href: "/customers", status: "live" },

  { key: "finance", label: "Money Reports", group: "Money", icon: "LineChart", href: "/finance", status: "live" },
  { key: "fuel", label: "Fuel & Expenses", group: "Money", icon: "Wallet", href: "/expenses", status: "live" },
  { key: "fuel_intel", label: "Fuel Intelligence", group: "Money", icon: "Fuel", href: "/fuel", status: "live" },
  { key: "invoices", label: "Invoices & Payments", group: "Money", icon: "Receipt", href: "/invoices", status: "live" },

  { key: "maintenance", label: "Maintenance & Repairs", group: "Assets & compliance", icon: "Wrench", href: "/maintenance", status: "live" },
  { key: "documents", label: "Documents & Compliance", group: "Assets & compliance", icon: "FileCheck2", href: "/documents", status: "live" },

  { key: "intelligence", label: "Global Intelligence", group: "Intelligence", icon: "Globe2", href: "/intelligence", status: "live" },
  { key: "ai", label: "Horrick AI", group: "Intelligence", icon: "Sparkles", status: "live", note: "Speak or type: it prepares the change, you confirm" },
  { key: "reports", label: "Reports Centre", group: "Intelligence", icon: "BarChart3", href: "/reports", status: "live" },

  { key: "notifications", label: "Notifications", group: "Workspace", icon: "Bell", href: "/notifications", status: "live" },
  { key: "integrations", label: "Integrations", group: "Workspace", icon: "Plug", status: "soon", note: "Nothing connected yet" },
  { key: "settings", label: "Administration & Settings", group: "Workspace", icon: "Settings", href: "/settings", status: "live" },
];

export const MODULE_GROUPS = [...new Set(MODULES.map((m) => m.group))];
