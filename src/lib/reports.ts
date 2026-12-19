/** The downloadable reports, shown on the Reports page and served by /reports/<key>. */
export const REPORTS = [
  { key: "money", title: "Money report", what: "Profit & loss, cash flow, profit by truck and customer, who owes you, trips not invoiced.", group: "Money", href: "/finance/export", page: "/finance" },
  { key: "invoices", title: "Invoices", what: "Every invoice issued in the period, with customer, total, paid, balance and state.", group: "Money", page: "/invoices" },
  { key: "payments", title: "Payments received", what: "Every payment in the period, with invoice, customer, amount and method.", group: "Money", page: "/invoices" },
  { key: "expenses", title: "Expenses", what: "Every expense in the period: category, amount, station, litres, odometer, truck and trip.", group: "Money", page: "/expenses" },
  { key: "trips", title: "Trips", what: "Every trip that started in the period: route, dates, distance, cargo, revenue, customer, truck and driver.", group: "Operations", page: "/trips" },
  { key: "cargo", title: "Tanker checks", what: "Every tanker load: litres loaded and delivered, at 15 °C where known, shortage, beyond allowance, seals and result.", group: "Operations", page: "/cargo" },
  { key: "fuel", title: "Fuel log", what: "Every fill with km since the last fill, km per litre against the truck's usual, price per litre and any warning.", group: "Operations", page: "/fuel" },
  { key: "drivers", title: "Driver scorecards", what: "On time, fuel score, proof of delivery, road updates, incidents and licence for every driver.", group: "People", page: "/drivers/performance" },
  { key: "documents", title: "Compliance register", what: "Every paper for every truck, driver and the company, with expiry date and state. Always as of today.", group: "People", page: "/documents" },
] as const;

export type ReportKey = (typeof REPORTS)[number]["key"];
export const CSV_REPORTS = REPORTS.filter((r) => r.key !== "money").map((r) => r.key);
