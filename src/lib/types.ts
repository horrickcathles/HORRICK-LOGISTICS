export type Truck = {
  id: string;
  plate_number: string;
  make: string | null;
  model: string | null;
  year: number | null;
  capacity_tonnes: number | null;
  status: "active" | "maintenance" | "inactive";
  notes: string | null;
  vehicle_type: string | null;
  vin: string | null;
  engine: string | null;
  acquisition_date: string | null;
  acquisition_cost: number | null;
  ownership: "owned" | "leased" | "financed" | "hired" | null;
  odometer_km: number | null;
  insurance_expiry: string | null;
  road_licence_expiry: string | null;
  inspection_expiry: string | null;
  service_interval_km: number | null;
  archived_at: string | null;
};

export type Driver = {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  license_number: string | null;
  license_expiry: string | null;
  status: "active" | "on_leave" | "inactive";
  archived_at: string | null;
  /** The driver's login, once they use the driver app (migration 003) */
  user_id?: string | null;
};

export type Trip = {
  id: string;
  reference: string | null;
  truck_id: string | null;
  driver_id: string | null;
  customer_id: string | null;
  client_name: string | null;
  cargo: string | null;
  cargo_weight_tonnes: number | null;
  origin: string;
  destination: string;
  distance_km: number | null;
  start_date: string;
  expected_arrival: string | null;
  actual_departure: string | null;
  end_date: string | null;
  status: TripStatus;
  revenue: number;
  notes: string | null;
  /** From migration 003 */
  driver_instructions?: string | null;
  tracking_token?: string | null;
};

export type Expense = {
  id: string;
  truck_id: string | null;
  trip_id: string | null;
  category: (typeof EXPENSE_CATEGORIES)[number];
  amount: number;
  litres: number | null;
  vendor: string | null;
  expense_date: string;
  notes: string | null;
};

export const TRUCK_STATUSES = ["active", "maintenance", "inactive"] as const;
export const DRIVER_STATUSES = ["active", "on_leave", "inactive"] as const;
export const TRIP_STATUSES = ["draft", "planned", "assigned", "ready", "in_transit", "delayed", "delivered", "cancelled"] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number];
/** Display names: the database keeps v1's values ("planned", "delivered") so old data needs no rewrite. */
export const TRIP_STATUS_LABELS: Record<TripStatus, string> = {
  draft: "Draft",
  planned: "Scheduled",
  assigned: "Assigned",
  ready: "Ready to depart",
  in_transit: "In transit",
  delayed: "Delayed",
  delivered: "Completed",
  cancelled: "Cancelled",
};
/** Trips that are on the road right now. */
export const MOVING_STATUSES: readonly string[] = ["in_transit", "delayed"];
/** Trips not started yet. */
export const UPCOMING_STATUSES: readonly string[] = ["draft", "planned", "assigned", "ready"];

export const EXPENSE_CATEGORIES = [
  "fuel", "allowances", "repairs", "tyres", "insurance", "licences", "tolls", "parking", "loading", "salary", "permits", "admin", "other",
] as const;

export const MAINTENANCE_KINDS = ["service", "repair", "breakdown", "tyres", "inspection"] as const;
export const OWNERSHIP = ["owned", "leased", "financed", "hired"] as const;
export const PAYMENT_METHODS = ["bank", "mobile_money", "cash", "cheque", "other"] as const;
export const CURRENCIES = ["TZS", "USD", "KES", "UGX", "RWF", "ZMW", "AED", "EUR", "GBP"] as const;

export const ROLES = ["owner", "admin", "finance", "operations", "driver", "viewer"] as const;
export type Role = (typeof ROLES)[number] | "manager";
export const ROLE_INFO: Record<(typeof ROLES)[number], string> = {
  owner: "Everything, including billing and owners",
  admin: "Everything except managing owners",
  finance: "Expenses, customers, invoices and payments",
  operations: "Fleet, drivers, trips, maintenance and expenses",
  driver: "Read-only for now (driver app coming)",
  viewer: "Read-only",
};
