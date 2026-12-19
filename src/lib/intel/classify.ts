/**
 * Region, topics and relevance for a news item, by transparent keyword rules
 * (so it works without AI and anyone can see why an item was tagged).
 * Relevance is "relevance to a road-freight business in East Africa", not a
 * judgement of how important the news is in general.
 */

export const REGIONS = ["Tanzania", "East Africa", "Africa", "Global"] as const;
export type Region = (typeof REGIONS)[number];

export const TOPICS = ["Shipping & ports", "Road transport", "Rail", "Air cargo", "Technology & AI", "Electric & alternative fuels", "Regulations & customs", "Business opportunities", "Fleet management", "Trade"] as const;
export type Topic = (typeof TOPICS)[number];

export type Relevance = "high" | "medium" | "low";

const words = (list: string) => list.split("|").map((w) => w.trim()).filter(Boolean);
const has = (text: string, list: string[]) => list.find((w) => new RegExp(`(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`, "i").test(text));

const REGION_WORDS: [Region, string[]][] = [
  ["Tanzania", words("tanzania|tanzanian|dar es salaam|dodoma|mwanza|arusha|zanzibar|tanga|mtwara|mbeya|tunduma|kigoma|morogoro|tazara|tanzania ports authority|central corridor")],
  ["East Africa", words("east africa|east african|eac|kenya|kenyan|mombasa|nairobi|uganda|ugandan|kampala|rwanda|kigali|burundi|bujumbura|south sudan|ethiopia|djibouti|somalia|lamu|northern corridor|lake victoria")],
  ["Africa", words("africa|african|nigeria|lagos|ghana|tema|south africa|durban|cape town|transnet|egypt|morocco|tanger|zambia|lusaka|copperbelt|congo|drc|lubumbashi|mozambique|beira|maputo|nacala|namibia|walvis bay|angola|lobito|malawi|zimbabwe|botswana|senegal|dakar|cameroon|ivory coast|abidjan|afcfta")],
];

const TOPIC_WORDS: [Topic, string[]][] = [
  ["Shipping & ports", words("shipping|container|containers|vessel|vessels|ship|ships|port|ports|terminal|carrier|carriers|maritime|liner|teu|boxship|tanker|bulker|freight rates|ocean freight|red sea|suez|panama canal|berth|transshipment")],
  ["Road transport", words("truck|trucks|trucking|trucker|truckers|lorry|lorries|haulage|haulier|road freight|highway|highways|road|roads|weighbridge|axle|border crossing|border post|drivers")],
  ["Rail", words("rail|railway|railways|railroad|sgr|standard gauge|tazara|train|trains|intermodal|freight train")],
  ["Air cargo", words("air cargo|airfreight|air freight|freighter|freighters|airport cargo")],
  ["Technology & AI", words("ai|artificial intelligence|automation|automated|autonomous|digital|digitalisation|digitalization|software|technology|tech|robot|robots|robotics|platform|startup|telematics")],
  ["Electric & alternative fuels", words("electric|ev|evs|battery|batteries|hydrogen|lng|biofuel|methanol|ammonia|emissions|decarbonisation|decarbonization|net zero|zero-emission|charging")],
  ["Regulations & customs", words("regulation|regulations|regulator|customs|tariff|tariffs|ban|bans|law|policy|rules|sanctions|levy|duty|duties|tax|compliance|permit|permits|licence|license")],
  ["Business opportunities", words("investment|invest|invests|tender|tenders|contract|contracts|concession|acquisition|acquires|acquire|merger|deal|expansion|expands|partnership|partners|project|projects|funding|loan|launches|opens")],
  ["Fleet management", words("fleet|fleets|maintenance|diesel|fuel price|fuel prices|tyre|tyres|tire|tires|fuel")],
  ["Trade", words("trade|exports|export|imports|import|trade deal|trade war|afcfta|wto")],
];

const ALERT_WORDS = words("strike|strikes|closure|closed|closes|shutdown|ban|congestion|disruption|disrupted|delay|delays|flood|floods|flooding|attack|attacks|suspend|suspended|shortage|price rise|price hike|hike|protest|blockade|collapse|accident");

export function classify(text: string, defaultRegion: Region = "Global"): { region: Region; topics: Topic[]; relevance: Relevance } {
  const region = REGION_WORDS.find(([, w]) => has(text, w))?.[0] ?? defaultRegion;
  const topics = TOPIC_WORDS.filter(([, w]) => has(text, w)).map(([t]) => t);
  const near = region === "Tanzania" || region === "East Africa";
  const operational = topics.some((t) => t === "Road transport" || t === "Rail" || t === "Shipping & ports" || t === "Regulations & customs" || t === "Fleet management");
  const alert = !!has(text, ALERT_WORDS);
  const relevance: Relevance = near && (operational || alert) ? "high" : near || (region === "Africa" && operational) || (alert && operational) ? "medium" : "low";
  return { region, topics, relevance };
}
