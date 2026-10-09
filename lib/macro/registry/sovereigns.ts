import type { EconomicRegion } from "../types.ts";
import { WORLD_COUNTRIES } from "../../markets/world-map.ts";

export interface SovereignEntity {
  iso3: string;               // ISO 3166-1 alpha-3 (e.g. "USA", "CHN", "DEU")
  iso2: string;               // ISO 3166-1 alpha-2 (e.g. "US", "CN", "DE")
  name: string;               // Official / display sovereign name
  flag: string;               // Emoji flag
  region: EconomicRegion;     // Macroeconomic grouping
  subregion: string;          // Geographic / economic subregion
  currency: string;           // ISO 4217 Currency Code
  centralBankId?: string;     // Linked identifier in central-banks.ts if present
  hasSvgPath: boolean;        // Whether country boundary exists in Natural Earth 1:110m world map
  mapCoordinates?: [number, number]; // Projected [x, y] coordinates for microstate radar hubs
}

// Set of SVG path IDs from Natural Earth 1:110m in world-map.ts
const SVG_COUNTRY_IDS = new Set(WORLD_COUNTRIES.map((c) => c.id));

export const SOVEREIGN_REGISTRY: SovereignEntity[] = [
  // ── North America & Central America ──
  { iso3: "USA", iso2: "US", name: "United States", flag: "🇺🇸", region: "Americas", subregion: "North America", currency: "USD", centralBankId: "fed", hasSvgPath: SVG_COUNTRY_IDS.has("USA") },
  { iso3: "CAN", iso2: "CA", name: "Canada", flag: "🇨🇦", region: "Americas", subregion: "North America", currency: "CAD", centralBankId: "boc", hasSvgPath: SVG_COUNTRY_IDS.has("CAN") },
  { iso3: "MEX", iso2: "MX", name: "Mexico", flag: "🇲🇽", region: "Americas", subregion: "North America", currency: "MXN", centralBankId: "banxico", hasSvgPath: SVG_COUNTRY_IDS.has("MEX") },
  { iso3: "BLZ", iso2: "BZ", name: "Belize", flag: "🇧🇿", region: "Americas", subregion: "Central America", currency: "BZD", hasSvgPath: SVG_COUNTRY_IDS.has("BLZ") },
  { iso3: "CRI", iso2: "CR", name: "Costa Rica", flag: "🇨🇷", region: "Americas", subregion: "Central America", currency: "CRC", hasSvgPath: SVG_COUNTRY_IDS.has("CRI") },
  { iso3: "SLV", iso2: "SV", name: "El Salvador", flag: "🇸🇻", region: "Americas", subregion: "Central America", currency: "USD", hasSvgPath: SVG_COUNTRY_IDS.has("SLV") },
  { iso3: "GTM", iso2: "GT", name: "Guatemala", flag: "🇬🇹", region: "Americas", subregion: "Central America", currency: "GTQ", hasSvgPath: SVG_COUNTRY_IDS.has("GTM") },
  { iso3: "HND", iso2: "HN", name: "Honduras", flag: "🇭🇳", region: "Americas", subregion: "Central America", currency: "HNL", hasSvgPath: SVG_COUNTRY_IDS.has("HND") },
  { iso3: "NIC", iso2: "NI", name: "Nicaragua", flag: "🇳🇮", region: "Americas", subregion: "Central America", currency: "NIO", hasSvgPath: SVG_COUNTRY_IDS.has("NIC") },
  { iso3: "PAN", iso2: "PA", name: "Panama", flag: "🇵🇦", region: "Americas", subregion: "Central America", currency: "USD", hasSvgPath: SVG_COUNTRY_IDS.has("PAN") },

  // ── Caribbean ──
  { iso3: "BHS", iso2: "BS", name: "Bahamas", flag: "🇧🇸", region: "Americas", subregion: "Caribbean", currency: "BSD", hasSvgPath: SVG_COUNTRY_IDS.has("BHS") },
  { iso3: "BRB", iso2: "BB", name: "Barbados", flag: "🇧🇧", region: "Americas", subregion: "Caribbean", currency: "BBD", hasSvgPath: SVG_COUNTRY_IDS.has("BRB") },
  { iso3: "CUB", iso2: "CU", name: "Cuba", flag: "🇨🇺", region: "Americas", subregion: "Caribbean", currency: "CUP", hasSvgPath: SVG_COUNTRY_IDS.has("CUB") },
  { iso3: "DOM", iso2: "DO", name: "Dominican Republic", flag: "🇩🇴", region: "Americas", subregion: "Caribbean", currency: "DOP", hasSvgPath: SVG_COUNTRY_IDS.has("DOM") },
  { iso3: "HTI", iso2: "HT", name: "Haiti", flag: "🇭🇹", region: "Americas", subregion: "Caribbean", currency: "HTG", hasSvgPath: SVG_COUNTRY_IDS.has("HTI") },
  { iso3: "JAM", iso2: "JM", name: "Jamaica", flag: "🇯🇲", region: "Americas", subregion: "Caribbean", currency: "JMD", hasSvgPath: SVG_COUNTRY_IDS.has("JAM") },
  { iso3: "TTO", iso2: "TT", name: "Trinidad and Tobago", flag: "🇹🇹", region: "Americas", subregion: "Caribbean", currency: "TTD", hasSvgPath: SVG_COUNTRY_IDS.has("TTO") },
  { iso3: "PRI", iso2: "PR", name: "Puerto Rico", flag: "🇵🇷", region: "Americas", subregion: "Caribbean", currency: "USD", hasSvgPath: SVG_COUNTRY_IDS.has("PRI") },

  // ── South America ──
  { iso3: "ARG", iso2: "AR", name: "Argentina", flag: "🇦🇷", region: "Americas", subregion: "South America", currency: "ARS", centralBankId: "bcra", hasSvgPath: SVG_COUNTRY_IDS.has("ARG") },
  { iso3: "BOL", iso2: "BO", name: "Bolivia", flag: "🇧🇴", region: "Americas", subregion: "South America", currency: "BOB", hasSvgPath: SVG_COUNTRY_IDS.has("BOL") },
  { iso3: "BRA", iso2: "BR", name: "Brazil", flag: "🇧🇷", region: "Americas", subregion: "South America", currency: "BRL", centralBankId: "bcb", hasSvgPath: SVG_COUNTRY_IDS.has("BRA") },
  { iso3: "CHL", iso2: "CL", name: "Chile", flag: "🇨🇱", region: "Americas", subregion: "South America", currency: "CLP", centralBankId: "bcch", hasSvgPath: SVG_COUNTRY_IDS.has("CHL") },
  { iso3: "COL", iso2: "CO", name: "Colombia", flag: "🇨🇴", region: "Americas", subregion: "South America", currency: "COP", centralBankId: "banrep", hasSvgPath: SVG_COUNTRY_IDS.has("COL") },
  { iso3: "ECU", iso2: "EC", name: "Ecuador", flag: "🇪🇨", region: "Americas", subregion: "South America", currency: "USD", hasSvgPath: SVG_COUNTRY_IDS.has("ECU") },
  { iso3: "GUY", iso2: "GY", name: "Guyana", flag: "🇬🇾", region: "Americas", subregion: "South America", currency: "GYD", hasSvgPath: SVG_COUNTRY_IDS.has("GUY") },
  { iso3: "PRY", iso2: "PY", name: "Paraguay", flag: "🇵🇾", region: "Americas", subregion: "South America", currency: "PYG", hasSvgPath: SVG_COUNTRY_IDS.has("PRY") },
  { iso3: "PER", iso2: "PE", name: "Peru", flag: "🇵🇪", region: "Americas", subregion: "South America", currency: "PEN", centralBankId: "bcrp", hasSvgPath: SVG_COUNTRY_IDS.has("PER") },
  { iso3: "SUR", iso2: "SR", name: "Suriname", flag: "🇸🇷", region: "Americas", subregion: "South America", currency: "SRD", hasSvgPath: SVG_COUNTRY_IDS.has("SUR") },
  { iso3: "URY", iso2: "UY", name: "Uruguay", flag: "🇺🇾", region: "Americas", subregion: "South America", currency: "UYU", hasSvgPath: SVG_COUNTRY_IDS.has("URY") },
  { iso3: "VEN", iso2: "VE", name: "Venezuela", flag: "🇻🇪", region: "Americas", subregion: "South America", currency: "VES", hasSvgPath: SVG_COUNTRY_IDS.has("VEN") },

  // ── Western & Central Europe ──
  { iso3: "DEU", iso2: "DE", name: "Germany", flag: "🇩🇪", region: "Europe", subregion: "Western Europe", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("DEU") },
  { iso3: "FRA", iso2: "FR", name: "France", flag: "🇫🇷", region: "Europe", subregion: "Western Europe", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("FRA") },
  { iso3: "GBR", iso2: "GB", name: "United Kingdom", flag: "🇬🇧", region: "Europe", subregion: "Western Europe", currency: "GBP", centralBankId: "boe", hasSvgPath: SVG_COUNTRY_IDS.has("GBR") },
  { iso3: "ITA", iso2: "IT", name: "Italy", flag: "🇮🇹", region: "Europe", subregion: "Southern Europe", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("ITA") },
  { iso3: "ESP", iso2: "ES", name: "Spain", flag: "🇪🇸", region: "Europe", subregion: "Southern Europe", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("ESP") },
  { iso3: "NLD", iso2: "NL", name: "Netherlands", flag: "🇳🇱", region: "Europe", subregion: "Western Europe", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("NLD") },
  { iso3: "CHE", iso2: "CH", name: "Switzerland", flag: "🇨🇭", region: "Europe", subregion: "Western Europe", currency: "CHF", centralBankId: "snb", hasSvgPath: SVG_COUNTRY_IDS.has("CHE") },
  { iso3: "BEL", iso2: "BE", name: "Belgium", flag: "🇧🇪", region: "Europe", subregion: "Western Europe", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("BEL") },
  { iso3: "AUT", iso2: "AT", name: "Austria", flag: "🇦🇹", region: "Europe", subregion: "Western Europe", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("AUT") },
  { iso3: "IRL", iso2: "IE", name: "Ireland", flag: "🇮🇪", region: "Europe", subregion: "Western Europe", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("IRL") },
  { iso3: "PRT", iso2: "PT", name: "Portugal", flag: "🇵🇹", region: "Europe", subregion: "Southern Europe", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("PRT") },
  { iso3: "LUX", iso2: "LU", name: "Luxembourg", flag: "🇱🇺", region: "Europe", subregion: "Western Europe", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("LUX") },

  // ── Northern & Nordic Europe ──
  { iso3: "SWE", iso2: "SE", name: "Sweden", flag: "🇸🇪", region: "Europe", subregion: "Nordic", currency: "SEK", centralBankId: "riksbank", hasSvgPath: SVG_COUNTRY_IDS.has("SWE") },
  { iso3: "NOR", iso2: "NO", name: "Norway", flag: "🇳🇴", region: "Europe", subregion: "Nordic", currency: "NOK", centralBankId: "norges", hasSvgPath: SVG_COUNTRY_IDS.has("NOR") },
  { iso3: "DNK", iso2: "DK", name: "Denmark", flag: "🇩🇰", region: "Europe", subregion: "Nordic", currency: "DKK", hasSvgPath: SVG_COUNTRY_IDS.has("DNK") },
  { iso3: "FIN", iso2: "FI", name: "Finland", flag: "🇫🇮", region: "Europe", subregion: "Nordic", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("FIN") },
  { iso3: "ISL", iso2: "IS", name: "Iceland", flag: "🇮🇸", region: "Europe", subregion: "Nordic", currency: "ISK", hasSvgPath: SVG_COUNTRY_IDS.has("ISL") },

  // ── Eastern & Baltic Europe ──
  { iso3: "POL", iso2: "PL", name: "Poland", flag: "🇵🇱", region: "Europe", subregion: "Eastern Europe", currency: "PLN", centralBankId: "nbp", hasSvgPath: SVG_COUNTRY_IDS.has("POL") },
  { iso3: "CZE", iso2: "CZ", name: "Czech Republic", flag: "🇨🇿", region: "Europe", subregion: "Eastern Europe", currency: "CZK", centralBankId: "cnb", hasSvgPath: SVG_COUNTRY_IDS.has("CZE") },
  { iso3: "HUN", iso2: "HU", name: "Hungary", flag: "🇭🇺", region: "Europe", subregion: "Eastern Europe", currency: "HUF", centralBankId: "mnb", hasSvgPath: SVG_COUNTRY_IDS.has("HUN") },
  { iso3: "ROU", iso2: "RO", name: "Romania", flag: "🇷🇴", region: "Europe", subregion: "Eastern Europe", currency: "RON", hasSvgPath: SVG_COUNTRY_IDS.has("ROU") },
  { iso3: "BGR", iso2: "BG", name: "Bulgaria", flag: "🇧🇬", region: "Europe", subregion: "Eastern Europe", currency: "BGN", hasSvgPath: SVG_COUNTRY_IDS.has("BGR") },
  { iso3: "SVK", iso2: "SK", name: "Slovakia", flag: "🇸🇰", region: "Europe", subregion: "Eastern Europe", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("SVK") },
  { iso3: "SVN", iso2: "SI", name: "Slovenia", flag: "🇸🇮", region: "Europe", subregion: "Eastern Europe", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("SVN") },
  { iso3: "HRV", iso2: "HR", name: "Croatia", flag: "🇭🇷", region: "Europe", subregion: "Southern Europe", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("HRV") },
  { iso3: "GRC", iso2: "GR", name: "Greece", flag: "🇬🇷", region: "Europe", subregion: "Southern Europe", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("GRC") },
  { iso3: "CYP", iso2: "CY", name: "Cyprus", flag: "🇨🇾", region: "Europe", subregion: "Southern Europe", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("CYP") },
  { iso3: "EST", iso2: "EE", name: "Estonia", flag: "🇪🇪", region: "Europe", subregion: "Baltics", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("EST") },
  { iso3: "LVA", iso2: "LV", name: "Latvia", flag: "🇱🇻", region: "Europe", subregion: "Baltics", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("LVA") },
  { iso3: "LTU", iso2: "LT", name: "Lithuania", flag: "🇱🇹", region: "Europe", subregion: "Baltics", currency: "EUR", centralBankId: "ecb", hasSvgPath: SVG_COUNTRY_IDS.has("LTU") },
  { iso3: "UKR", iso2: "UA", name: "Ukraine", flag: "🇺🇦", region: "Europe", subregion: "Eastern Europe", currency: "UAH", hasSvgPath: SVG_COUNTRY_IDS.has("UKR") },
  { iso3: "BLR", iso2: "BY", name: "Belarus", flag: "🇧🇾", region: "Europe", subregion: "Eastern Europe", currency: "BYN", hasSvgPath: SVG_COUNTRY_IDS.has("BLR") },
  { iso3: "MDA", iso2: "MD", name: "Moldova", flag: "🇲🇩", region: "Europe", subregion: "Eastern Europe", currency: "MDL", hasSvgPath: SVG_COUNTRY_IDS.has("MDA") },
  { iso3: "SRB", iso2: "RS", name: "Serbia", flag: "🇷🇸", region: "Europe", subregion: "Balkans", currency: "RSD", hasSvgPath: SVG_COUNTRY_IDS.has("SRB") },
  { iso3: "BIH", iso2: "BA", name: "Bosnia and Herzegovina", flag: "🇧🇦", region: "Europe", subregion: "Balkans", currency: "BAM", hasSvgPath: SVG_COUNTRY_IDS.has("BIH") },
  { iso3: "ALB", iso2: "AL", name: "Albania", flag: "🇦🇱", region: "Europe", subregion: "Balkans", currency: "ALL", hasSvgPath: SVG_COUNTRY_IDS.has("ALB") },
  { iso3: "MKD", iso2: "MK", name: "North Macedonia", flag: "🇲🇰", region: "Europe", subregion: "Balkans", currency: "MKD", hasSvgPath: SVG_COUNTRY_IDS.has("MKD") },
  { iso3: "MNE", iso2: "ME", name: "Montenegro", flag: "🇲🇪", region: "Europe", subregion: "Balkans", currency: "EUR", hasSvgPath: SVG_COUNTRY_IDS.has("MNE") },
  { iso3: "RUS", iso2: "RU", name: "Russia", flag: "🇷🇺", region: "Europe", subregion: "Eurasia", currency: "RUB", centralBankId: "cbr", hasSvgPath: SVG_COUNTRY_IDS.has("RUS") },

  // ── East Asia & Pacific ──
  { iso3: "CHN", iso2: "CN", name: "China", flag: "🇨🇳", region: "Asia-Pacific", subregion: "East Asia", currency: "CNY", centralBankId: "pboc", hasSvgPath: SVG_COUNTRY_IDS.has("CHN") },
  { iso3: "JPN", iso2: "JP", name: "Japan", flag: "🇯🇵", region: "Asia-Pacific", subregion: "East Asia", currency: "JPY", centralBankId: "boj", hasSvgPath: SVG_COUNTRY_IDS.has("JPN") },
  { iso3: "KOR", iso2: "KR", name: "South Korea", flag: "🇰🇷", region: "Asia-Pacific", subregion: "East Asia", currency: "KRW", centralBankId: "bok", hasSvgPath: SVG_COUNTRY_IDS.has("KOR") },
  { iso3: "TWN", iso2: "TW", name: "Taiwan", flag: "🇹🇼", region: "Asia-Pacific", subregion: "East Asia", currency: "TWD", centralBankId: "cbc", hasSvgPath: SVG_COUNTRY_IDS.has("TWN") },
  { iso3: "HKG", iso2: "HK", name: "Hong Kong", flag: "🇭🇰", region: "Asia-Pacific", subregion: "East Asia", currency: "HKD", centralBankId: "hkma", hasSvgPath: false, mapCoordinates: [1634, 511] },
  { iso3: "MNG", iso2: "MN", name: "Mongolia", flag: "🇲🇳", region: "Asia-Pacific", subregion: "East Asia", currency: "MNT", hasSvgPath: SVG_COUNTRY_IDS.has("MNG") },
  { iso3: "PRK", iso2: "KP", name: "North Korea", flag: "🇰🇵", region: "Asia-Pacific", subregion: "East Asia", currency: "KPW", hasSvgPath: SVG_COUNTRY_IDS.has("PRK") },

  // ── Southeast Asia ──
  { iso3: "SGP", iso2: "SG", name: "Singapore", flag: "🇸🇬", region: "Asia-Pacific", subregion: "Southeast Asia", currency: "SGD", centralBankId: "mas", hasSvgPath: false, mapCoordinates: [1577, 630] },
  { iso3: "IDN", iso2: "ID", name: "Indonesia", flag: "🇮🇩", region: "Asia-Pacific", subregion: "Southeast Asia", currency: "IDR", centralBankId: "bi", hasSvgPath: SVG_COUNTRY_IDS.has("IDN") },
  { iso3: "MYS", iso2: "MY", name: "Malaysia", flag: "🇲🇾", region: "Asia-Pacific", subregion: "Southeast Asia", currency: "MYR", centralBankId: "bnm", hasSvgPath: SVG_COUNTRY_IDS.has("MYS") },
  { iso3: "THA", iso2: "TH", name: "Thailand", flag: "🇹🇭", region: "Asia-Pacific", subregion: "Southeast Asia", currency: "THB", centralBankId: "bot", hasSvgPath: SVG_COUNTRY_IDS.has("THA") },
  { iso3: "VNM", iso2: "VN", name: "Vietnam", flag: "🇻🇳", region: "Asia-Pacific", subregion: "Southeast Asia", currency: "VND", centralBankId: "sbv", hasSvgPath: SVG_COUNTRY_IDS.has("VNM") },
  { iso3: "PHL", iso2: "PH", name: "Philippines", flag: "🇵🇭", region: "Asia-Pacific", subregion: "Southeast Asia", currency: "PHP", centralBankId: "bsp", hasSvgPath: SVG_COUNTRY_IDS.has("PHL") },
  { iso3: "BRN", iso2: "BN", name: "Brunei", flag: "🇧🇳", region: "Asia-Pacific", subregion: "Southeast Asia", currency: "BND", hasSvgPath: SVG_COUNTRY_IDS.has("BRN") },
  { iso3: "KHM", iso2: "KH", name: "Cambodia", flag: "🇰🇭", region: "Asia-Pacific", subregion: "Southeast Asia", currency: "KHR", hasSvgPath: SVG_COUNTRY_IDS.has("KHM") },
  { iso3: "LAO", iso2: "LA", name: "Laos", flag: "🇱🇦", region: "Asia-Pacific", subregion: "Southeast Asia", currency: "LAK", hasSvgPath: SVG_COUNTRY_IDS.has("LAO") },
  { iso3: "MMR", iso2: "MM", name: "Myanmar", flag: "🇲🇲", region: "Asia-Pacific", subregion: "Southeast Asia", currency: "MMK", hasSvgPath: SVG_COUNTRY_IDS.has("MMR") },
  { iso3: "TLS", iso2: "TL", name: "Timor-Leste", flag: "🇹🇱", region: "Asia-Pacific", subregion: "Southeast Asia", currency: "USD", hasSvgPath: SVG_COUNTRY_IDS.has("TLS") },

  // ── South Asia ──
  { iso3: "IND", iso2: "IN", name: "India", flag: "🇮🇳", region: "Asia-Pacific", subregion: "South Asia", currency: "INR", centralBankId: "rbi", hasSvgPath: SVG_COUNTRY_IDS.has("IND") },
  { iso3: "PAK", iso2: "PK", name: "Pakistan", flag: "🇵🇰", region: "Asia-Pacific", subregion: "South Asia", currency: "PKR", centralBankId: "sbp", hasSvgPath: SVG_COUNTRY_IDS.has("PAK") },
  { iso3: "BGD", iso2: "BD", name: "Bangladesh", flag: "🇧🇩", region: "Asia-Pacific", subregion: "South Asia", currency: "BDT", hasSvgPath: SVG_COUNTRY_IDS.has("BGD") },
  { iso3: "LKA", iso2: "LK", name: "Sri Lanka", flag: "🇱🇰", region: "Asia-Pacific", subregion: "South Asia", currency: "LKR", hasSvgPath: SVG_COUNTRY_IDS.has("LKA") },
  { iso3: "NPL", iso2: "NP", name: "Nepal", flag: "🇳🇵", region: "Asia-Pacific", subregion: "South Asia", currency: "NPR", hasSvgPath: SVG_COUNTRY_IDS.has("NPL") },
  { iso3: "BTN", iso2: "BT", name: "Bhutan", flag: "🇧🇹", region: "Asia-Pacific", subregion: "South Asia", currency: "BTN", hasSvgPath: SVG_COUNTRY_IDS.has("BTN") },
  { iso3: "MDV", iso2: "MV", name: "Maldives", flag: "🇲🇻", region: "Asia-Pacific", subregion: "South Asia", currency: "MVR", hasSvgPath: SVG_COUNTRY_IDS.has("MDV") },
  { iso3: "AFG", iso2: "AF", name: "Afghanistan", flag: "🇦🇫", region: "Asia-Pacific", subregion: "South Asia", currency: "AFN", hasSvgPath: SVG_COUNTRY_IDS.has("AFG") },

  // ── Australasia & Oceania ──
  { iso3: "AUS", iso2: "AU", name: "Australia", flag: "🇦🇺", region: "Asia-Pacific", subregion: "Oceania", currency: "AUD", centralBankId: "rba", hasSvgPath: SVG_COUNTRY_IDS.has("AUS") },
  { iso3: "NZL", iso2: "NZ", name: "New Zealand", flag: "🇳🇿", region: "Asia-Pacific", subregion: "Oceania", currency: "NZD", centralBankId: "rbnz", hasSvgPath: SVG_COUNTRY_IDS.has("NZL") },
  { iso3: "PNG", iso2: "PG", name: "Papua New Guinea", flag: "🇵🇬", region: "Asia-Pacific", subregion: "Oceania", currency: "PGK", hasSvgPath: SVG_COUNTRY_IDS.has("PNG") },
  { iso3: "FJI", iso2: "FJ", name: "Fiji", flag: "🇫🇯", region: "Asia-Pacific", subregion: "Oceania", currency: "FJD", hasSvgPath: SVG_COUNTRY_IDS.has("FJI") },
  { iso3: "SLB", iso2: "SB", name: "Solomon Islands", flag: "🇸🇧", region: "Asia-Pacific", subregion: "Oceania", currency: "SBD", hasSvgPath: SVG_COUNTRY_IDS.has("SLB") },
  { iso3: "VUT", iso2: "VU", name: "Vanuatu", flag: "🇻🇺", region: "Asia-Pacific", subregion: "Oceania", currency: "VUV", hasSvgPath: SVG_COUNTRY_IDS.has("VUT") },
  { iso3: "WSM", iso2: "WS", name: "Samoa", flag: "🇼🇸", region: "Asia-Pacific", subregion: "Oceania", currency: "WST", hasSvgPath: SVG_COUNTRY_IDS.has("WSM") },

  // ── Middle East & Central Asia ──
  { iso3: "SAU", iso2: "SA", name: "Saudi Arabia", flag: "🇸🇦", region: "Middle East", subregion: "Gulf", currency: "SAR", centralBankId: "sama", hasSvgPath: SVG_COUNTRY_IDS.has("SAU") },
  { iso3: "ARE", iso2: "AE", name: "United Arab Emirates", flag: "🇦🇪", region: "Middle East", subregion: "Gulf", currency: "AED", centralBankId: "cbuae", hasSvgPath: SVG_COUNTRY_IDS.has("ARE") },
  { iso3: "QAT", iso2: "QA", name: "Qatar", flag: "🇶🇦", region: "Middle East", subregion: "Gulf", currency: "QAR", centralBankId: "qcb", hasSvgPath: SVG_COUNTRY_IDS.has("QAT") },
  { iso3: "KWT", iso2: "KW", name: "Kuwait", flag: "🇰🇼", region: "Middle East", subregion: "Gulf", currency: "KWD", hasSvgPath: SVG_COUNTRY_IDS.has("KWT") },
  { iso3: "BHR", iso2: "BH", name: "Bahrain", flag: "🇧🇭", region: "Middle East", subregion: "Gulf", currency: "BHD", hasSvgPath: SVG_COUNTRY_IDS.has("BHR") },
  { iso3: "OMN", iso2: "OM", name: "Oman", flag: "🇴🇲", region: "Middle East", subregion: "Gulf", currency: "OMR", hasSvgPath: SVG_COUNTRY_IDS.has("OMN") },
  { iso3: "ISR", iso2: "IL", name: "Israel", flag: "🇮🇱", region: "Middle East", subregion: "Levant", currency: "ILS", centralBankId: "boi", hasSvgPath: SVG_COUNTRY_IDS.has("ISR") },
  { iso3: "TUR", iso2: "TR", name: "Turkey", flag: "🇹🇷", region: "Middle East", subregion: "Eurasia", currency: "TRY", centralBankId: "cbrt", hasSvgPath: SVG_COUNTRY_IDS.has("TUR") },
  { iso3: "IRN", iso2: "IR", name: "Iran", flag: "🇮🇷", region: "Middle East", subregion: "West Asia", currency: "IRR", hasSvgPath: SVG_COUNTRY_IDS.has("IRN") },
  { iso3: "IRQ", iso2: "IQ", name: "Iraq", flag: "🇮🇶", region: "Middle East", subregion: "West Asia", currency: "IQD", hasSvgPath: SVG_COUNTRY_IDS.has("IRQ") },
  { iso3: "JOR", iso2: "JO", name: "Jordan", flag: "🇯🇴", region: "Middle East", subregion: "Levant", currency: "JOD", hasSvgPath: SVG_COUNTRY_IDS.has("JOR") },
  { iso3: "LBN", iso2: "LB", name: "Lebanon", flag: "🇱🇧", region: "Middle East", subregion: "Levant", currency: "LBP", hasSvgPath: SVG_COUNTRY_IDS.has("LBN") },
  { iso3: "KAZ", iso2: "KZ", name: "Kazakhstan", flag: "🇰🇿", region: "Asia-Pacific", subregion: "Central Asia", currency: "KZT", hasSvgPath: SVG_COUNTRY_IDS.has("KAZ") },
  { iso3: "UZB", iso2: "UZ", name: "Uzbekistan", flag: "🇺🇿", region: "Asia-Pacific", subregion: "Central Asia", currency: "UZS", hasSvgPath: SVG_COUNTRY_IDS.has("UZB") },
  { iso3: "AZE", iso2: "AZ", name: "Azerbaijan", flag: "🇦🇿", region: "Middle East", subregion: "Caucasus", currency: "AZN", hasSvgPath: SVG_COUNTRY_IDS.has("AZE") },
  { iso3: "GEO", iso2: "GE", name: "Georgia", flag: "🇬🇪", region: "Europe", subregion: "Caucasus", currency: "GEL", hasSvgPath: SVG_COUNTRY_IDS.has("GEO") },
  { iso3: "ARM", iso2: "AM", name: "Armenia", flag: "🇦🇲", region: "Middle East", subregion: "Caucasus", currency: "AMD", hasSvgPath: SVG_COUNTRY_IDS.has("ARM") },
  { iso3: "TKM", iso2: "TM", name: "Turkmenistan", flag: "🇹🇲", region: "Asia-Pacific", subregion: "Central Asia", currency: "TMT", hasSvgPath: SVG_COUNTRY_IDS.has("TKM") },
  { iso3: "KGZ", iso2: "KG", name: "Kyrgyzstan", flag: "🇰🇬", region: "Asia-Pacific", subregion: "Central Asia", currency: "KGS", hasSvgPath: SVG_COUNTRY_IDS.has("KGZ") },
  { iso3: "TJK", iso2: "TJ", name: "Tajikistan", flag: "🇹🇯", region: "Asia-Pacific", subregion: "Central Asia", currency: "TJS", hasSvgPath: SVG_COUNTRY_IDS.has("TJK") },

  // ── Africa (North, West, Central, East, Southern) ──
  { iso3: "ZAF", iso2: "ZA", name: "South Africa", flag: "🇿🇦", region: "Africa", subregion: "Southern Africa", currency: "ZAR", centralBankId: "sarb", hasSvgPath: SVG_COUNTRY_IDS.has("ZAF") },
  { iso3: "EGY", iso2: "EG", name: "Egypt", flag: "🇪🇬", region: "Africa", subregion: "North Africa", currency: "EGP", centralBankId: "cbe", hasSvgPath: SVG_COUNTRY_IDS.has("EGY") },
  { iso3: "NGA", iso2: "NG", name: "Nigeria", flag: "🇳🇬", region: "Africa", subregion: "West Africa", currency: "NGN", centralBankId: "cbn", hasSvgPath: SVG_COUNTRY_IDS.has("NGA") },
  { iso3: "KEN", iso2: "KE", name: "Kenya", flag: "🇰🇪", region: "Africa", subregion: "East Africa", currency: "KES", centralBankId: "cbk", hasSvgPath: SVG_COUNTRY_IDS.has("KEN") },
  { iso3: "MAR", iso2: "MA", name: "Morocco", flag: "🇲🇦", region: "Africa", subregion: "North Africa", currency: "MAD", hasSvgPath: SVG_COUNTRY_IDS.has("MAR") },
  { iso3: "DZA", iso2: "DZ", name: "Algeria", flag: "🇩🇿", region: "Africa", subregion: "North Africa", currency: "DZD", hasSvgPath: SVG_COUNTRY_IDS.has("DZA") },
  { iso3: "TUN", iso2: "TN", name: "Tunisia", flag: "🇹🇳", region: "Africa", subregion: "North Africa", currency: "TND", hasSvgPath: SVG_COUNTRY_IDS.has("TUN") },
  { iso3: "ETH", iso2: "ET", name: "Ethiopia", flag: "🇪🇹", region: "Africa", subregion: "East Africa", currency: "ETB", hasSvgPath: SVG_COUNTRY_IDS.has("ETH") },
  { iso3: "GHA", iso2: "GH", name: "Ghana", flag: "🇬🇭", region: "Africa", subregion: "West Africa", currency: "GHS", hasSvgPath: SVG_COUNTRY_IDS.has("GHA") },
  { iso3: "CIV", iso2: "CI", name: "Côte d'Ivoire", flag: "🇨🇮", region: "Africa", subregion: "West Africa", currency: "XOF", hasSvgPath: SVG_COUNTRY_IDS.has("CIV") },
  { iso3: "AGO", iso2: "AO", name: "Angola", flag: "🇦🇴", region: "Africa", subregion: "Central Africa", currency: "AOA", hasSvgPath: SVG_COUNTRY_IDS.has("AGO") },
  { iso3: "TZA", iso2: "TZ", name: "Tanzania", flag: "🇹🇿", region: "Africa", subregion: "East Africa", currency: "TZS", hasSvgPath: SVG_COUNTRY_IDS.has("TZA") },
  { iso3: "UGA", iso2: "UG", name: "Uganda", flag: "🇺🇬", region: "Africa", subregion: "East Africa", currency: "UGX", hasSvgPath: SVG_COUNTRY_IDS.has("UGA") },
  { iso3: "ZMB", iso2: "ZM", name: "Zambia", flag: "🇿🇲", region: "Africa", subregion: "Southern Africa", currency: "ZMW", hasSvgPath: SVG_COUNTRY_IDS.has("ZMB") },
  { iso3: "ZWE", iso2: "ZW", name: "Zimbabwe", flag: "🇿🇼", region: "Africa", subregion: "Southern Africa", currency: "ZWG", hasSvgPath: SVG_COUNTRY_IDS.has("ZWE") },
  { iso3: "BWA", iso2: "BW", name: "Botswana", flag: "🇧🇼", region: "Africa", subregion: "Southern Africa", currency: "BWP", hasSvgPath: SVG_COUNTRY_IDS.has("BWA") },
  { iso3: "NAM", iso2: "NA", name: "Namibia", flag: "🇳🇦", region: "Africa", subregion: "Southern Africa", currency: "NAD", hasSvgPath: SVG_COUNTRY_IDS.has("NAM") },
  { iso3: "MOZ", iso2: "MZ", name: "Mozambique", flag: "🇲🇿", region: "Africa", subregion: "East Africa", currency: "MZN", hasSvgPath: SVG_COUNTRY_IDS.has("MOZ") },
  { iso3: "COD", iso2: "CD", name: "DR Congo", flag: "🇨🇩", region: "Africa", subregion: "Central Africa", currency: "CDF", hasSvgPath: SVG_COUNTRY_IDS.has("COD") },
  { iso3: "CMR", iso2: "CM", name: "Cameroon", flag: "🇨🇲", region: "Africa", subregion: "Central Africa", currency: "XAF", hasSvgPath: SVG_COUNTRY_IDS.has("CMR") },
  { iso3: "SEN", iso2: "SN", name: "Senegal", flag: "🇸🇳", region: "Africa", subregion: "West Africa", currency: "XOF", hasSvgPath: SVG_COUNTRY_IDS.has("SEN") },
  { iso3: "RWA", iso2: "RW", name: "Rwanda", flag: "🇷🇼", region: "Africa", subregion: "East Africa", currency: "RWF", hasSvgPath: SVG_COUNTRY_IDS.has("RWA") },
  { iso3: "MDG", iso2: "MG", name: "Madagascar", flag: "🇲🇬", region: "Africa", subregion: "East Africa", currency: "MGA", hasSvgPath: SVG_COUNTRY_IDS.has("MDG") },
  { iso3: "MUS", iso2: "MU", name: "Mauritius", flag: "🇲🇺", region: "Africa", subregion: "East Africa", currency: "MUR", hasSvgPath: SVG_COUNTRY_IDS.has("MUS") },
  { iso3: "LBY", iso2: "LY", name: "Libya", flag: "🇱🇾", region: "Africa", subregion: "North Africa", currency: "LYD", hasSvgPath: SVG_COUNTRY_IDS.has("LBY") },
  { iso3: "SDN", iso2: "SD", name: "Sudan", flag: "🇸🇩", region: "Africa", subregion: "North Africa", currency: "SDG", hasSvgPath: SVG_COUNTRY_IDS.has("SDN") },
  { iso3: "SSD", iso2: "SS", name: "South Sudan", flag: "🇸🇸", region: "Africa", subregion: "East Africa", currency: "SSP", hasSvgPath: SVG_COUNTRY_IDS.has("SSD") },
  { iso3: "SOM", iso2: "SO", name: "Somalia", flag: "🇸🇴", region: "Africa", subregion: "East Africa", currency: "SOS", hasSvgPath: SVG_COUNTRY_IDS.has("SOM") },
  { iso3: "BDI", iso2: "BI", name: "Burundi", flag: "🇧🇮", region: "Africa", subregion: "East Africa", currency: "BIF", hasSvgPath: SVG_COUNTRY_IDS.has("BDI") },
  { iso3: "BEN", iso2: "BJ", name: "Benin", flag: "🇧🇯", region: "Africa", subregion: "West Africa", currency: "XOF", hasSvgPath: SVG_COUNTRY_IDS.has("BEN") },
  { iso3: "BFA", iso2: "BF", name: "Burkina Faso", flag: "🇧🇫", region: "Africa", subregion: "West Africa", currency: "XOF", hasSvgPath: SVG_COUNTRY_IDS.has("BFA") },
  { iso3: "CAF", iso2: "CF", name: "Central African Republic", flag: "🇨🇫", region: "Africa", subregion: "Central Africa", currency: "XAF", hasSvgPath: SVG_COUNTRY_IDS.has("CAF") },
  { iso3: "COG", iso2: "CG", name: "Republic of the Congo", flag: "🇨🇬", region: "Africa", subregion: "Central Africa", currency: "XAF", hasSvgPath: SVG_COUNTRY_IDS.has("COG") },
  { iso3: "DJI", iso2: "DJ", name: "Djibouti", flag: "🇩🇯", region: "Africa", subregion: "East Africa", currency: "DJF", hasSvgPath: SVG_COUNTRY_IDS.has("DJI") },
  { iso3: "ERI", iso2: "ER", name: "Eritrea", flag: "🇪🇷", region: "Africa", subregion: "East Africa", currency: "ERN", hasSvgPath: SVG_COUNTRY_IDS.has("ERI") },
  { iso3: "GAB", iso2: "GA", name: "Gabon", flag: "🇬🇦", region: "Africa", subregion: "Central Africa", currency: "XAF", hasSvgPath: SVG_COUNTRY_IDS.has("GAB") },
  { iso3: "GIN", iso2: "GN", name: "Guinea", flag: "🇬🇳", region: "Africa", subregion: "West Africa", currency: "GNF", hasSvgPath: SVG_COUNTRY_IDS.has("GIN") },
  { iso3: "GMB", iso2: "GM", name: "The Gambia", flag: "🇬🇲", region: "Africa", subregion: "West Africa", currency: "GMD", hasSvgPath: SVG_COUNTRY_IDS.has("GMB") },
  { iso3: "GNB", iso2: "GW", name: "Guinea-Bissau", flag: "🇬🇼", region: "Africa", subregion: "West Africa", currency: "XOF", hasSvgPath: SVG_COUNTRY_IDS.has("GNB") },
  { iso3: "GNQ", iso2: "GQ", name: "Equatorial Guinea", flag: "🇬🇶", region: "Africa", subregion: "Central Africa", currency: "XAF", hasSvgPath: SVG_COUNTRY_IDS.has("GNQ") },
  { iso3: "LBR", iso2: "LR", name: "Liberia", flag: "🇱🇷", region: "Africa", subregion: "West Africa", currency: "LRD", hasSvgPath: SVG_COUNTRY_IDS.has("LBR") },
  { iso3: "LSO", iso2: "LS", name: "Lesotho", flag: "🇱🇸", region: "Africa", subregion: "Southern Africa", currency: "LSL", hasSvgPath: SVG_COUNTRY_IDS.has("LSO") },
  { iso3: "MLI", iso2: "ML", name: "Mali", flag: "🇲🇱", region: "Africa", subregion: "West Africa", currency: "XOF", hasSvgPath: SVG_COUNTRY_IDS.has("MLI") },
  { iso3: "MRT", iso2: "MR", name: "Mauritania", flag: "🇲🇷", region: "Africa", subregion: "West Africa", currency: "MRU", hasSvgPath: SVG_COUNTRY_IDS.has("MRT") },
  { iso3: "MWI", iso2: "MW", name: "Malawi", flag: "🇲🇼", region: "Africa", subregion: "East Africa", currency: "MWK", hasSvgPath: SVG_COUNTRY_IDS.has("MWI") },
  { iso3: "NER", iso2: "NE", name: "Niger", flag: "🇳🇪", region: "Africa", subregion: "West Africa", currency: "XOF", hasSvgPath: SVG_COUNTRY_IDS.has("NER") },
  { iso3: "SLE", iso2: "SL", name: "Sierra Leone", flag: "🇸🇱", region: "Africa", subregion: "West Africa", currency: "SLE", hasSvgPath: SVG_COUNTRY_IDS.has("SLE") },
  { iso3: "SWZ", iso2: "SZ", name: "Eswatini", flag: "🇸🇿", region: "Africa", subregion: "Southern Africa", currency: "SZL", hasSvgPath: SVG_COUNTRY_IDS.has("SWZ") },
  { iso3: "TCD", iso2: "TD", name: "Chad", flag: "🇹🇩", region: "Africa", subregion: "Central Africa", currency: "XAF", hasSvgPath: SVG_COUNTRY_IDS.has("TCD") },
  { iso3: "TGO", iso2: "TG", name: "Togo", flag: "🇹🇬", region: "Africa", subregion: "West Africa", currency: "XOF", hasSvgPath: SVG_COUNTRY_IDS.has("TGO") },
  { iso3: "SYR", iso2: "SY", name: "Syria", flag: "🇸🇾", region: "Middle East", subregion: "Levant", currency: "SYP", hasSvgPath: SVG_COUNTRY_IDS.has("SYR") },
  { iso3: "YEM", iso2: "YE", name: "Yemen", flag: "🇾🇪", region: "Middle East", subregion: "Arabian Peninsula", currency: "YER", hasSvgPath: SVG_COUNTRY_IDS.has("YEM") },
  { iso3: "PSE", iso2: "PS", name: "Palestine", flag: "🇵🇸", region: "Middle East", subregion: "Levant", currency: "ILS", hasSvgPath: SVG_COUNTRY_IDS.has("PSE") },
  { iso3: "KOS", iso2: "XK", name: "Kosovo", flag: "🇽🇰", region: "Europe", subregion: "Balkans", currency: "EUR", hasSvgPath: SVG_COUNTRY_IDS.has("KOS") },
  { iso3: "GRL", iso2: "GL", name: "Greenland", flag: "🇬🇱", region: "Americas", subregion: "North America", currency: "DKK", hasSvgPath: SVG_COUNTRY_IDS.has("GRL") },
];

// O(1) Index maps for performance
const SOVEREIGN_MAP = new Map<string, SovereignEntity>();
for (const sovereign of SOVEREIGN_REGISTRY) {
  SOVEREIGN_MAP.set(sovereign.iso3, sovereign);
  SOVEREIGN_MAP.set(sovereign.iso2, sovereign);
}

/**
 * Get sovereign entity by either ISO-3 (e.g. "USA") or ISO-2 (e.g. "US").
 */
export function getSovereign(code: string): SovereignEntity | undefined {
  return SOVEREIGN_MAP.get(code.toUpperCase());
}

/**
 * Return all registered sovereigns.
 */
export function getAllSovereigns(): readonly SovereignEntity[] {
  return SOVEREIGN_REGISTRY;
}

/**
 * Filter sovereigns by economic region.
 */
export function getSovereignsByRegion(region: EconomicRegion): SovereignEntity[] {
  return SOVEREIGN_REGISTRY.filter((s) => s.region === region);
}

/**
 * Total count of registered sovereign entities.
 */
export function getSovereignUniverseCount(): number {
  return SOVEREIGN_REGISTRY.length;
}
