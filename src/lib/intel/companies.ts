/**
 * Global industry leaders: short, stable profiles (who they are, where they
 * are based, what they do, official website). No financial results or
 * statistics are stored here; "latest developments" come from dated news
 * items with their publisher and link.
 */

export type Company = {
  slug: string;
  name: string;
  hq: string;
  what: string;
  activities: string[];
  website: string | null;
  /** Words that identify the company in headlines (cached news filter). */
  match: string[];
  /** GDELT phrase for its own news lookup. */
  query: string;
  group: "Global" | "Africa";
};

export const COMPANIES: Company[] = [
  {
    slug: "dhl",
    name: "DHL Group",
    hq: "Bonn, Germany",
    what: "Express delivery, freight forwarding and contract logistics worldwide.",
    activities: ["Express parcels and documents", "Air, ocean and road freight forwarding", "Warehousing and contract logistics (DHL Supply Chain)", "E-commerce delivery"],
    website: "https://group.dhl.com",
    match: ["dhl"],
    query: '"DHL"',
    group: "Global",
  },
  {
    slug: "maersk",
    name: "A.P. Moller – Maersk",
    hq: "Copenhagen, Denmark",
    what: "Container shipping line that has grown into an end-to-end logistics company.",
    activities: ["Ocean container shipping", "Port terminals (APM Terminals)", "Inland transport, warehousing and customs services"],
    website: "https://www.maersk.com",
    match: ["maersk", "apm terminals"],
    query: '"Maersk"',
    group: "Global",
  },
  {
    slug: "dp-world",
    name: "DP World",
    hq: "Dubai, United Arab Emirates",
    what: "Port and terminal operator with logistics, economic zones and marine services.",
    activities: ["Container and cargo terminals", "Logistics and freight forwarding", "Economic zones and industrial parks", "Marine services"],
    website: "https://www.dpworld.com",
    match: ["dp world"],
    query: '"DP World"',
    group: "Global",
  },
  {
    slug: "msc",
    name: "MSC Mediterranean Shipping Company",
    hq: "Geneva, Switzerland",
    what: "Privately owned container shipping line, also active in terminals and inland logistics, including in Africa.",
    activities: ["Ocean container shipping", "Port terminals", "Inland and African logistics (through its logistics businesses)"],
    website: "https://www.msc.com",
    match: ["msc", "mediterranean shipping"],
    query: '"Mediterranean Shipping Company"',
    group: "Global",
  },
  {
    slug: "cma-cgm",
    name: "CMA CGM",
    hq: "Marseille, France",
    what: "Container shipping group with logistics (CEVA Logistics) and terminals.",
    activities: ["Ocean container shipping", "Freight forwarding and contract logistics (CEVA Logistics)", "Port terminals"],
    website: "https://www.cma-cgm.com",
    match: ["cma cgm", "ceva logistics"],
    query: '"CMA CGM"',
    group: "Global",
  },
  {
    slug: "kuehne-nagel",
    name: "Kuehne+Nagel",
    hq: "Schindellegi, Switzerland",
    what: "One of the largest freight forwarders: sea, air and road logistics and contract logistics.",
    activities: ["Sea and air freight forwarding", "Road logistics", "Contract logistics and warehousing"],
    website: "https://www.kuehne-nagel.com",
    match: ["kuehne+nagel", "kuehne + nagel", "kuehne nagel"],
    query: '"Kuehne Nagel"',
    group: "Global",
  },
  {
    slug: "dsv",
    name: "DSV",
    hq: "Hedehusene, Denmark",
    what: "Freight forwarder and logistics provider: air, sea and road transport and contract logistics.",
    activities: ["Air and sea freight forwarding", "Road transport", "Contract logistics"],
    website: "https://www.dsv.com",
    match: ["dsv"],
    query: '"DSV"',
    group: "Global",
  },
  {
    slug: "fedex",
    name: "FedEx",
    hq: "Memphis, Tennessee, USA",
    what: "Express and ground parcel delivery and freight transport.",
    activities: ["Express parcels", "Ground delivery", "Less-than-truckload freight", "Air cargo network"],
    website: "https://www.fedex.com",
    match: ["fedex"],
    query: '"FedEx"',
    group: "Global",
  },
  {
    slug: "ups",
    name: "UPS",
    hq: "Atlanta, Georgia, USA",
    what: "Parcel delivery and supply chain services.",
    activities: ["Parcel delivery", "Air cargo", "Supply chain and healthcare logistics"],
    website: "https://www.ups.com",
    match: ["ups"],
    query: '"UPS" (parcel OR delivery OR logistics)',
    group: "Global",
  },
  {
    slug: "amazon",
    name: "Amazon (logistics)",
    hq: "Seattle, Washington, USA",
    what: "Runs its own delivery, air and freight network for its marketplace and for other shippers.",
    activities: ["Last-mile delivery network", "Air cargo (Amazon Air)", "Freight and fulfilment services"],
    website: "https://www.aboutamazon.com",
    match: ["amazon"],
    query: '"Amazon" (logistics OR delivery OR freight)',
    group: "Global",
  },
  {
    slug: "uber-freight",
    name: "Uber Freight",
    hq: "Chicago, Illinois, USA",
    what: "Digital freight brokerage and transport management software matching shippers with carriers.",
    activities: ["Digital freight brokerage", "Transport management software", "Managed transportation"],
    website: "https://www.uberfreight.com",
    match: ["uber freight"],
    query: '"Uber Freight"',
    group: "Global",
  },
  {
    slug: "tpa",
    name: "Tanzania Ports Authority (TPA)",
    hq: "Dar es Salaam, Tanzania",
    what: "Government authority that manages Tanzania's sea and lake ports.",
    activities: ["Sea ports including Dar es Salaam, Tanga and Mtwara", "Lake ports", "Port development and concessions"],
    website: "https://www.ports.go.tz",
    match: ["tanzania ports authority", "tpa", "port of dar es salaam", "dar es salaam port"],
    query: '"Tanzania Ports Authority"',
    group: "Africa",
  },
  {
    slug: "kpa",
    name: "Kenya Ports Authority (KPA)",
    hq: "Mombasa, Kenya",
    what: "Government authority that manages Kenya's sea ports, the start of the Northern Corridor.",
    activities: ["Port of Mombasa", "Port of Lamu", "Inland container depots"],
    website: "https://www.kpa.co.ke",
    match: ["kenya ports authority", "kpa", "port of mombasa", "mombasa port"],
    query: '"Kenya Ports Authority"',
    group: "Africa",
  },
  {
    slug: "transnet",
    name: "Transnet",
    hq: "Johannesburg, South Africa",
    what: "South Africa's state-owned freight rail, port and pipeline company.",
    activities: ["Freight rail", "Ports and port terminals", "Fuel pipelines"],
    website: "https://www.transnet.net",
    match: ["transnet"],
    query: '"Transnet"',
    group: "Africa",
  },
  {
    slug: "tazara",
    name: "TAZARA (Tanzania–Zambia Railway Authority)",
    hq: "Dar es Salaam, Tanzania",
    what: "Railway linking Dar es Salaam with Zambia, jointly owned by the two governments.",
    activities: ["Freight and passenger rail between Dar es Salaam and Kapiri Mposhi, Zambia"],
    website: null,
    match: ["tazara"],
    query: '"TAZARA"',
    group: "Africa",
  },
];

export const companyBySlug = (slug: string) => COMPANIES.find((c) => c.slug === slug) ?? null;

/** Does this headline/summary mention the company? Whole words only ("ups" must not match "startups"). */
export function mentions(c: Company, text: string) {
  return c.match.some((w) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`, "i").test(text));
}
