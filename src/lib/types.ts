export type Truck = {
  id: string;
  plate_number: string;
  make: string | null;
  model: string | null;
  year: number | null;
  capacity_tonnes: number | null;
  status: "active" | "maintenance" | "inactive";
  notes: string | null;
};

export type Driver = {
  id: string;
  full_name: string;
  phone: string | null;
  license_number: string | null;
  license_expiry: string | null;
  status: "active" | "on_leave" | "inactive";
};

export type Trip = {
  id: string;
  truck_id: string | null;
  driver_id: string | null;
  client_name: string | null;
  cargo: string | null;
  origin: string;
  destination: string;
  distance_km: number | null;
  start_date: string;
  end_date: string | null;
  status: "planned" | "in_transit" | "delivered" | "cancelled";
  revenue: number;
  notes: string | null;
};

export type Expense = {
  id: string;
  truck_id: string | null;
  trip_id: string | null;
  category: "fuel" | "tolls" | "repairs" | "salary" | "permits" | "other";
  amount: number;
  litres: number | null;
  expense_date: string;
  notes: string | null;
};

export const TRUCK_STATUSES = ["active", "maintenance", "inactive"] as const;
export const DRIVER_STATUSES = ["active", "on_leave", "inactive"] as const;
export const TRIP_STATUSES = ["planned", "in_transit", "delivered", "cancelled"] as const;
export const EXPENSE_CATEGORIES = ["fuel", "tolls", "repairs", "salary", "permits", "other"] as const;
