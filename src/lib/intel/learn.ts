/**
 * Logistics learning centre: plain-language lessons for truck owners and
 * their teams. General education, not legal, tax or customs advice; numbers in
 * examples are made up for teaching and are labelled as such.
 */

export type Level = "Beginner" | "Intermediate" | "Advanced";
export type Block = { p: string } | { list: string[] } | { example: string } | { inApp: string };
export type Lesson = { slug: string; title: string; level: Level; minutes: number; summary: string; body: Block[]; ask: string[] };

export const LESSONS: Lesson[] = [
  {
    slug: "how-a-truck-makes-money",
    title: "How a truck makes money",
    level: "Beginner",
    minutes: 4,
    summary: "Revenue, trip costs, monthly costs, and the two things that decide profit: how often the truck is loaded, and how far it drives empty.",
    body: [
      { p: "A truck earns only when it carries paying cargo. Every trip has a price (revenue) and costs that happen because of the trip: fuel, the driver's allowance, tolls and road fees, loading and offloading, permits." },
      { p: "Other costs come every month whether the truck moves or not: driver salary, insurance, road licence, loan or lease payments, parking and security, and the slow wear of tyres and parts." },
      { list: ["Profit per trip = price − the costs linked to that trip.", "Profit per truck = all its trips' revenue − all its costs in the period, monthly costs included.", "A trip can look profitable while the truck loses money over the month, if it waits too long between loads."] },
      { p: "The two biggest levers are utilisation (days a truck is loaded and moving) and empty running (driving back with no load). A week parked still pays insurance and salary; an empty return trip burns almost as much fuel as the loaded one." },
      { example: "A trip priced at TZS 6,000,000 with fuel TZS 2,600,000, driver allowance TZS 300,000 and tolls TZS 150,000 leaves TZS 2,950,000 towards the month's fixed costs. If the truck comes back empty, the return fuel comes out of that same amount." },
      { inApp: "Executive Overview shows profit by truck and by route for any period. Link fuel and other costs to trips to see each trip's real profit." },
    ],
    ask: ["What is empty running?", "How do I find a backload?"],
  },
  {
    slug: "cost-per-km",
    title: "Cost per kilometre, and pricing a trip",
    level: "Beginner",
    minutes: 5,
    summary: "The one number that tells you whether a price will make money, and how to work it out from your own records.",
    body: [
      { p: "Cost per km = everything the truck costs in a period ÷ kilometres it drove in that period. Split it in two: fixed cost per km (monthly costs ÷ km) and variable cost per km (fuel, tyres, maintenance, allowances ÷ km)." },
      { list: ["Count all kilometres, including empty ones, or the number will look better than it is.", "Fixed cost per km falls when the truck drives more: utilisation matters.", "Use at least a month of records; one trip is not enough."] },
      { p: "To price a trip, estimate the kilometres there and back (if the return is likely empty), multiply by your cost per km, add tolls, permits and waiting days, then add your margin." },
      { example: "Fixed costs TZS 4,500,000 a month over 9,000 km = TZS 500 per km. Fuel at 2.5 km per litre and TZS 3,000 per litre = TZS 1,200 per km, plus TZS 300 per km for tyres and maintenance. Total ≈ TZS 2,000 per km before profit." },
      { inApp: "The overview shows revenue, cost and profit per km for trips that have a distance. Drivers' odometer readings keep the kilometres accurate." },
    ],
    ask: ["How do I include waiting days in a price?", "What margin should a transporter aim for?"],
  },
  {
    slug: "fuel-management",
    title: "Fuel: the biggest cost you can control",
    level: "Beginner",
    minutes: 4,
    summary: "Measure km per litre per truck, spot problems early, and close the gaps where fuel goes missing.",
    body: [
      { p: "Fuel is usually the largest variable cost of a truck. The key number is kilometres per litre: kilometres driven between two fills ÷ litres put in at the second fill." },
      { list: ["Record litres, amount, station and odometer at every fill.", "Compare each truck with itself on the same route, not with other trucks on different roads.", "A sudden drop can mean a leak, theft, a fuel-system fault, low tyre pressure, overloading or harsh driving.", "Agree approved stations and keep receipts; pay by fuel card or mobile money where possible.", "Long idling at borders and loading points burns fuel without moving."] },
      { inApp: "Drivers send fuel with a photo of the receipt and the odometer from the driver app. You approve it before it counts." },
    ],
    ask: ["How do fuel cards work?", "What is a normal km per litre for a loaded truck?"],
  },
  {
    slug: "preventive-maintenance",
    title: "Preventive maintenance",
    level: "Beginner",
    minutes: 4,
    summary: "Planned services cost less than breakdowns on the road, in money and in lost trips.",
    body: [
      { p: "A breakdown costs the repair, the recovery, the days the truck can't work, and sometimes the customer. Planned servicing costs less and can be done between trips." },
      { list: ["Service by kilometres and by time, whichever comes first.", "Daily checks before departure: tyres, oil, coolant, lights, brakes, leaks.", "Keep tyres at the right pressure and rotate them; tyres are one of the largest running costs.", "Record every repair against the truck, with cost and odometer, so patterns show up.", "Plan services into the schedule so a truck isn't booked when it is due."] },
      { inApp: "Maintenance & Repairs records services with next-service date and km; reminders appear in the daily briefing." },
    ],
    ask: ["How often should a truck be serviced?", "When is it better to replace a truck than repair it?"],
  },
  {
    slug: "who-does-what",
    title: "Who does what in a shipment",
    level: "Beginner",
    minutes: 3,
    summary: "Shipper, consignee, transporter, freight forwarder, clearing agent: the roles you meet on every job.",
    body: [
      { list: [
        "Shipper (consignor): the business sending the goods.",
        "Consignee: the business receiving them.",
        "Transporter (carrier): moves the goods; for a trucking company, this is you.",
        "Freight forwarder: organises the whole movement for the shipper, booking carriers such as shipping lines and transporters.",
        "Clearing agent (customs broker): prepares and lodges customs declarations and pays duties on the client's behalf.",
        "Shipping line: carries containers by sea; owns or leases the containers.",
        "Port or terminal operator: loads and unloads ships and stores containers.",
        "Inland container depot (ICD): a dry port where containers are stored or cleared away from the seaport.",
      ] },
      { p: "Knowing who your client is in each job tells you who pays you, who gives instructions, and who to call when something goes wrong." },
    ],
    ask: ["What does a freight forwarder charge for?", "What documents does a transporter need for transit cargo?"],
  },
  {
    slug: "incoterms",
    title: "Incoterms in plain language",
    level: "Intermediate",
    minutes: 5,
    summary: "The trade terms (Incoterms® 2020) that decide who arranges and pays for transport, and where the risk passes.",
    body: [
      { p: "Incoterms are rules published by the International Chamber of Commerce. Buyers and sellers write one into their contract, followed by a place, for example \"FOB Dar es Salaam\"." },
      { list: [
        "EXW (Ex Works): the buyer collects from the seller's premises and arranges everything after that.",
        "FCA (Free Carrier): the seller hands the goods, cleared for export, to the carrier the buyer named.",
        "FOB (Free On Board, sea only): risk passes when the goods are on board the ship at the port of loading.",
        "CFR (Cost and Freight, sea only): the seller pays sea freight to the destination port, but risk passes on board at origin.",
        "CIF (Cost, Insurance and Freight, sea only): like CFR, and the seller also buys insurance for the buyer.",
        "DAP (Delivered at Place): the seller delivers to the named place, ready for unloading; the buyer handles import clearance and duties.",
        "DPU (Delivered at Place Unloaded): like DAP, but the seller also unloads.",
        "DDP (Delivered Duty Paid): the seller delivers and also pays import duties and clearance.",
      ] },
      { p: "For a transporter, the term tells you which side books and pays the inland trip: under EXW or FCA usually the buyer; under DAP or DDP usually the seller." },
    ],
    ask: ["What is the difference between CIF and DAP for a truck delivery?", "Who pays demurrage under FOB?"],
  },
  {
    slug: "transit-east-africa",
    title: "Transit cargo and corridors in East Africa",
    level: "Intermediate",
    minutes: 6,
    summary: "How goods for landlocked neighbours move from Dar es Salaam and Mombasa, and what that means for a transporter.",
    body: [
      { p: "Landlocked countries in the region, such as Rwanda, Burundi, Uganda, Zambia, Malawi, South Sudan and eastern DR Congo, bring much of their imports through the seaports of Dar es Salaam and Mombasa." },
      { list: [
        "Central Corridor: from Dar es Salaam port westwards through Tanzania towards Rwanda, Burundi, Uganda and eastern DR Congo, by road and rail.",
        "Northern Corridor: from Mombasa through Kenya to Uganda, Rwanda and beyond.",
        "Dar es Salaam to Tunduma and onwards: the road link to Zambia, Malawi and southern DR Congo, alongside the TAZARA railway.",
      ] },
      { p: "Transit goods travel under customs control: a transit declaration, a bond or guarantee covering the duties, sealed containers or trucks, and a set route and time. Weighbridges along the corridors enforce axle-load limits, and overloading is fined." },
      { p: "Rules, fees and procedures change. Confirm current requirements with your clearing agent and the revenue authorities before quoting a new route." },
      { inApp: "Trips record origin, destination, cargo and weight; dispatch checks a truck's capacity against the cargo before suggesting it." },
    ],
    ask: ["What is a customs transit bond?", "How do axle-load limits work?"],
  },
  {
    slug: "containers",
    title: "Containers, demurrage and detention",
    level: "Beginner",
    minutes: 4,
    summary: "Container sizes, and the charges that pile up when a box stays too long.",
    body: [
      { list: [
        "TEU: twenty-foot equivalent unit. A 20-foot container is 1 TEU; a 40-foot container is 2 TEU.",
        "High cube: a taller 40-foot container (9 ft 6 in instead of 8 ft 6 in).",
        "Reefer: a refrigerated container that needs power.",
        "Flat rack and open top: for cargo that doesn't fit in a closed box.",
      ] },
      { p: "Demurrage is charged when a full container stays at the port or terminal beyond the free days. Detention is charged when the container is kept outside the port (at the customer's or on a truck) beyond the free days, until the empty is returned to the depot the shipping line named." },
      { p: "For transporters this means: collect promptly, deliver promptly, and return empties on time and to the right depot. Agree in writing who pays if delays are the customer's." },
    ],
    ask: ["Who pays detention if the customer offloads late?", "What is a container interchange receipt?"],
  },
  {
    slug: "transport-contracts",
    title: "What to agree in a transport contract",
    level: "Intermediate",
    minutes: 5,
    summary: "The terms that prevent most disputes with customers. General guidance, not legal advice.",
    body: [
      { list: [
        "Scope: route, cargo, weights, loading and delivery places, and who loads and offloads.",
        "Price: per trip, per tonne or per km; what is included (fuel, tolls, permits); whether there is a fuel price adjustment.",
        "Waiting time: free hours at loading and offloading, and the daily charge after that.",
        "Payment terms: days to pay, currency and exchange rate, and late-payment terms.",
        "Proof of delivery: what document or photo counts, and who must sign.",
        "Liability and insurance: goods-in-transit cover, limits, and how and when claims for damage or shortage must be made.",
        "Documents and weights: who is responsible for correct paperwork and for not overloading.",
        "Ending the contract: notice periods and what happens to trips in progress.",
      ] },
      { p: "Have a lawyer review your standard contract once; then reuse it." },
      { inApp: "Customers hold payment terms; invoices track what is owed and overdue. Drivers' delivery photos and receiver names are your proof of delivery." },
    ],
    ask: ["What is goods-in-transit insurance?", "How do I charge for waiting time?"],
  },
  {
    slug: "ai-in-transport",
    title: "AI in transport: what it can and can't do",
    level: "Beginner",
    minutes: 3,
    summary: "Where AI saves real time for a trucking business, and where you still decide.",
    body: [
      { list: [
        "Answering questions about your own records in plain words (profit, costs, delays).",
        "Turning a spoken or typed message into a record, such as a fuel expense or a delivery update.",
        "Reading documents and receipts.",
        "Spotting unusual numbers, such as a fuel bill far above a truck's normal.",
        "Suggesting plans, such as which truck fits a load.",
      ] },
      { p: "AI is only as good as the records behind it, and it can be wrong. Good systems show where each answer came from and ask before they change anything. Predictions need enough history and should come with their uncertainty." },
      { inApp: "Horrick AI reads your real data, prepares changes and saves nothing until you confirm. Every change it prepares is logged." },
    ],
    ask: ["How does Horrick AI keep my data private?", "What is predictive maintenance?"],
  },
  {
    slug: "growing-a-fleet",
    title: "Growing your fleet without running out of cash",
    level: "Advanced",
    minutes: 6,
    summary: "When to add a truck, how to pay for it, and the numbers to watch while you grow.",
    body: [
      { list: [
        "Add a truck when your current trucks are busy most working days and customers are turning to others, not after one good month.",
        "Compare buying, leasing and subcontracting: subcontracting peaks keeps fixed costs low; owning pays when demand is steady.",
        "Watch cash: fuel and allowances are paid before the trip, customers often pay 30 or more days after. Growth can empty your account even while you are profitable.",
        "Standardise truck models where you can: spare parts, tyres and driver training get simpler.",
        "Hire and train drivers early; an idle new truck costs the same every month.",
      ] },
      { p: "Numbers to watch every month: profit per truck, cost per km, utilisation, on-time delivery, and how many days customers take to pay." },
      { inApp: "Executive Overview tracks profit, utilisation and on-time %; Invoices shows outstanding and overdue amounts." },
    ],
    ask: ["Should I lease or buy my next truck?", "How do I calculate how many days customers take to pay?"],
  },
];

export const lessonBySlug = (slug: string) => LESSONS.find((l) => l.slug === slug) ?? null;
