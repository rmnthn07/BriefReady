export type NavId = "overview" | "listings" | "analytics" | "properties" | "clients" | "calendar" | "rentals";

export const PAGE_META: Record<NavId, { title: string; sub: string }> = {
  overview: { title: "Hello, John!", sub: "Explore information and activity about your property" },
  listings: { title: "Listings", sub: "448 homes on the market right now" },
  analytics: { title: "Analytics", sub: "Revenue, deals and costs across the whole portfolio" },
  properties: { title: "Properties", sub: "1,520 properties in 8 neighbourhoods" },
  clients: { title: "Clients", sub: "People you work with" },
  calendar: { title: "Calendar", sub: "Viewings, handovers and inspections" },
  rentals: { title: "Rentals", sub: "Keys, leases and renewals" },
};

export const WEEK = [
  { day: "Mon", v: 7480.2 },
  { day: "Tue", v: 13540.9 },
  { day: "Wed", v: 13810.4 },
  { day: "Thu", v: 8230.7 },
  { day: "Fri", v: 11840.3 },
  { day: "Sat", v: 15619.58 },
  { day: "Sun", v: 8420.1 },
];

export const COST = [
  { label: "Maintenance", pct: 0.5, color: "#7db3db" },
  { label: "Repair", pct: 0.1, color: "#e8d6a0" },
  { label: "Taxes", pct: 0.2, color: "#bccddb" },
  { label: "Saving", pct: 0.2, color: "#a9a3d8" },
];

export const TRANSACTIONS = [
  { name: "Harbor Way, #12", date: "Today, 09:41", amount: "+$2,950", up: true },
  { name: "Aspen Court deposit", date: "Yesterday", amount: "+$8,050", up: true },
  { name: "Roof repair — Willow", date: "5 Dec", amount: "−$1,240", up: false },
];

export const MAINTENANCE = [
  { name: "Boiler service", place: "Cedar Grove · 4B", status: "In progress" },
  { name: "Leaking tap", place: "Willow Park · 12", status: "Scheduled" },
  { name: "Lift inspection", place: "Harbor Point", status: "Done" },
];

export type Kind = "tower" | "house" | "factory" | "modern" | "town";
export interface Listing {
  id: number;
  tag: "For rent" | "For sale";
  price: string;
  unit?: string;
  address: string;
  hood: string;
  type: string;
  beds: string;
  baths: string;
  area: string;
  kind: Kind;
  bg: [string, string];
  agent: { i: string; c: string };
  starred?: boolean;
}

export const LISTINGS: Listing[] = [
  { id: 1, tag: "For rent", price: "$1,400", unit: "/mo", address: "1195 Harbor Way", hood: "Maple Heights", type: "Apartment", beds: "3", baths: "3", area: "1,750 ft²", kind: "tower", bg: ["#e6dff3", "#f4e9ee"], agent: { i: "D", c: "#24527a" }, starred: true },
  { id: 2, tag: "For rent", price: "$2,950", unit: "/mo", address: "638 Harbor Way", hood: "Maple Heights", type: "House", beds: "2", baths: "2", area: "2,090 ft²", kind: "house", bg: ["#dbe4f2", "#e9ecf5"], agent: { i: "M", c: "#b4623e" } },
  { id: 3, tag: "For sale", price: "$350,000", address: "1021 Garden Street", hood: "Willow Park", type: "Apartment", beds: "1", baths: "1", area: "2,960 ft²", kind: "tower", bg: ["#f6dfdc", "#f7e8df"], agent: { i: "A", c: "#6a4a3a" } },
  { id: 4, tag: "For sale", price: "$290,000", address: "1923 Aspen Court", hood: "Cedar Grove", type: "Studio", beds: "—", baths: "1", area: "570 ft²", kind: "factory", bg: ["#f3dcdc", "#f6e6dc"], agent: { i: "S", c: "#7a8a6a" } },
  { id: 5, tag: "For rent", price: "$8,050", unit: "/mo", address: "980 Lakeview Terrace", hood: "Willow Park", type: "Villa", beds: "5", baths: "3", area: "4,760 ft²", kind: "modern", bg: ["#f6e0dc", "#f7ebe0"], agent: { i: "L", c: "#3a3a3a" } },
  { id: 6, tag: "For rent", price: "$1,575", unit: "/mo", address: "44 Orchard Lane", hood: "Riverside", type: "Apartment", beds: "2", baths: "1", area: "1,120 ft²", kind: "tower", bg: ["#dfe8f3", "#ece8f4"], agent: { i: "K", c: "#24527a" } },
  { id: 7, tag: "For sale", price: "$371,000", address: "12 Birch Row", hood: "Oakridge", type: "Apartment", beds: "3", baths: "2", area: "1,980 ft²", kind: "tower", bg: ["#f5e0dc", "#f4e6e6"], agent: { i: "R", c: "#b4623e" } },
  { id: 8, tag: "For sale", price: "$612,000", address: "7 Cypress Mews", hood: "Springfield", type: "Townhouse", beds: "4", baths: "3", area: "2,640 ft²", kind: "tower", bg: ["#f3e3dd", "#f6ece1"], agent: { i: "T", c: "#6a4a3a" } },
  { id: 9, tag: "For rent", price: "$3,200", unit: "/mo", address: "310 Pine Crest", hood: "Lakeside", type: "House", beds: "3", baths: "2", area: "2,210 ft²", kind: "modern", bg: ["#f5dedd", "#f7e9df"], agent: { i: "J", c: "#7a8a6a" } },
  { id: 10, tag: "For rent", price: "$2,480", unit: "/mo", address: "58 Elm Terrace", hood: "Harbor Point", type: "Townhouse", beds: "3", baths: "2", area: "1,860 ft²", kind: "town", bg: ["#f6e2dc", "#f4eadf"], agent: { i: "N", c: "#3a3a3a" } },
];

export const STATUS = [
  { label: "For sale", n: 230, color: "#7db3db" },
  { label: "For rent", n: 218, color: "#b1add8" },
  { label: "Sold", n: 219, color: "#bfcbd1" },
  { label: "Rented", n: 653, color: "#24527a" },
  { label: "Off market", n: 200, color: "#e6d6a3" },
];

export const HOODS = [
  { name: "Cedar Grove", homes: 214, price: "$609k", let: 73 },
  { name: "Willow Park", homes: 198, price: "$707k", let: 74 },
  { name: "Maple Heights", homes: 193, price: "$656k", let: 78 },
  { name: "Springfield", homes: 191, price: "$612k", let: 79 },
  { name: "Riverside", homes: 187, price: "$671k", let: 77 },
  { name: "Oakridge", homes: 182, price: "$599k", let: 74 },
  { name: "Lakeside", homes: 181, price: "$644k", let: 69 },
  { name: "Harbor Point", homes: 174, price: "$763k", let: 73 },
];

export const TABLE = [
  { name: "1195 Harbor Way", sub: "Maple Heights · P-2331", type: "Apartment", status: "For rent", price: "$1,400", unit: "/mo", size: "1,750 ft²", agent: "Darlene", added: "4 Dec 2026" },
  { name: "638 Harbor Way", sub: "Maple Heights · P-2330", type: "House", status: "For rent", price: "$2,950", unit: "/mo", size: "2,090 ft²", agent: "Marcus", added: "3 Dec 2026" },
  { name: "1021 Garden Street", sub: "Willow Park · P-2329", type: "Apartment", status: "For sale", price: "$350,000", unit: "", size: "2,960 ft²", agent: "Amara", added: "2 Dec 2026" },
  { name: "1923 Aspen Court", sub: "Cedar Grove · P-2328", type: "Studio", status: "For sale", price: "$290,000", unit: "", size: "570 ft²", agent: "Sam", added: "30 Nov 2026" },
];

export const MONTHS = ["Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
export const REVENUE = [210, 238, 226, 262, 290, 274, 318, 346, 332, 372, 398, 425];
export const COSTS = [120, 128, 124, 136, 142, 138, 150, 158, 154, 164, 170, 176];
