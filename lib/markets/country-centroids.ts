/**
 * Visual centroids for sovereign nations in the 2000×986 Miller cylindrical projection.
 * Derived from Natural Earth 1:110m polygon centroids and projected microstate anchors.
 * Used for proportional symbol bubble mapping (IMF DataMapper style) and geographic telemetry.
 */

export interface CountryCentroid {
  x: number;
  y: number;
  name: string;
}

export const COUNTRY_CENTROIDS: Record<string, CountryCentroid> = {
  "USA": {
    "x": 490,
    "y": 412,
    "name": "United States"
  },
  "CAN": {
    "x": 460,
    "y": 290,
    "name": "Canada"
  },
  "MEX": {
    "x": 427,
    "y": 501,
    "name": "Mexico"
  },
  "BLZ": {
    "x": 508,
    "y": 540,
    "name": "Belize"
  },
  "CRI": {
    "x": 532,
    "y": 582,
    "name": "Costa Rica"
  },
  "SLV": {
    "x": 506,
    "y": 560,
    "name": "El Salvador"
  },
  "GTM": {
    "x": 499,
    "y": 550,
    "name": "Guatemala"
  },
  "HND": {
    "x": 521,
    "y": 555,
    "name": "Honduras"
  },
  "NIC": {
    "x": 528,
    "y": 564,
    "name": "Nicaragua"
  },
  "PAN": {
    "x": 554,
    "y": 590,
    "name": "Panama"
  },
  "BHS": {
    "x": 567,
    "y": 498,
    "name": "Bahamas"
  },
  "BRB": {
    "x": 669,
    "y": 563,
    "name": "Barbados"
  },
  "CUB": {
    "x": 557,
    "y": 515,
    "name": "Cuba"
  },
  "DOM": {
    "x": 608,
    "y": 532,
    "name": "Dominican Republic"
  },
  "HTI": {
    "x": 596,
    "y": 531,
    "name": "Haiti"
  },
  "JAM": {
    "x": 570,
    "y": 535,
    "name": "Jamaica"
  },
  "TTO": {
    "x": 659,
    "y": 579,
    "name": "Trinidad and Tobago"
  },
  "PRI": {
    "x": 631,
    "y": 534,
    "name": "Puerto Rico"
  },
  "ARG": {
    "x": 638,
    "y": 855,
    "name": "Argentina"
  },
  "BOL": {
    "x": 644,
    "y": 729,
    "name": "Bolivia"
  },
  "BRA": {
    "x": 684,
    "y": 692,
    "name": "Brazil"
  },
  "CHL": {
    "x": 603,
    "y": 862,
    "name": "Chile"
  },
  "COL": {
    "x": 596,
    "y": 612,
    "name": "Colombia"
  },
  "ECU": {
    "x": 563,
    "y": 646,
    "name": "Ecuador"
  },
  "GUY": {
    "x": 673,
    "y": 612,
    "name": "Guyana"
  },
  "PRY": {
    "x": 680,
    "y": 769,
    "name": "Paraguay"
  },
  "PER": {
    "x": 588,
    "y": 680,
    "name": "Peru"
  },
  "SUR": {
    "x": 690,
    "y": 617,
    "name": "Suriname"
  },
  "URY": {
    "x": 688,
    "y": 825,
    "name": "Uruguay"
  },
  "VEN": {
    "x": 629,
    "y": 597,
    "name": "Venezuela"
  },
  "DEU": {
    "x": 1059,
    "y": 326,
    "name": "Germany"
  },
  "FRA": {
    "x": 1025,
    "y": 355,
    "name": "France"
  },
  "GBR": {
    "x": 986,
    "y": 305,
    "name": "United Kingdom"
  },
  "ITA": {
    "x": 1070,
    "y": 382,
    "name": "Italy"
  },
  "ESP": {
    "x": 975,
    "y": 401,
    "name": "Spain"
  },
  "NLD": {
    "x": 1031,
    "y": 318,
    "name": "Netherlands"
  },
  "CHE": {
    "x": 1046,
    "y": 356,
    "name": "Switzerland"
  },
  "BEL": {
    "x": 1025,
    "y": 329,
    "name": "Belgium"
  },
  "AUT": {
    "x": 1075,
    "y": 350,
    "name": "Austria"
  },
  "IRL": {
    "x": 957,
    "y": 307,
    "name": "Ireland"
  },
  "PRT": {
    "x": 955,
    "y": 404,
    "name": "Portugal"
  },
  "LUX": {
    "x": 1033,
    "y": 335,
    "name": "Luxembourg"
  },
  "SWE": {
    "x": 1092,
    "y": 232,
    "name": "Sweden"
  },
  "NOR": {
    "x": 1048,
    "y": 240,
    "name": "Norway"
  },
  "DNK": {
    "x": 1054,
    "y": 286,
    "name": "Denmark"
  },
  "FIN": {
    "x": 1143,
    "y": 208,
    "name": "Finland"
  },
  "ISL": {
    "x": 893,
    "y": 210,
    "name": "Iceland"
  },
  "POL": {
    "x": 1108,
    "y": 321,
    "name": "Poland"
  },
  "CZE": {
    "x": 1088,
    "y": 335,
    "name": "Czech Republic"
  },
  "HUN": {
    "x": 1107,
    "y": 352,
    "name": "Hungary"
  },
  "ROU": {
    "x": 1140,
    "y": 363,
    "name": "Romania"
  },
  "BGR": {
    "x": 1137,
    "y": 383,
    "name": "Bulgaria"
  },
  "SVK": {
    "x": 1107,
    "y": 342,
    "name": "Slovakia"
  },
  "SVN": {
    "x": 1083,
    "y": 361,
    "name": "Slovenia"
  },
  "HRV": {
    "x": 1091,
    "y": 369,
    "name": "Croatia"
  },
  "GRC": {
    "x": 1129,
    "y": 404,
    "name": "Greece"
  },
  "CYP": {
    "x": 1184,
    "y": 434,
    "name": "Cyprus"
  },
  "EST": {
    "x": 1144,
    "y": 268,
    "name": "Estonia"
  },
  "LVA": {
    "x": 1139,
    "y": 282,
    "name": "Latvia"
  },
  "LTU": {
    "x": 1133,
    "y": 295,
    "name": "Lithuania"
  },
  "UKR": {
    "x": 1169,
    "y": 343,
    "name": "Ukraine"
  },
  "BLR": {
    "x": 1157,
    "y": 309,
    "name": "Belarus"
  },
  "MDA": {
    "x": 1158,
    "y": 354,
    "name": "Moldova"
  },
  "SRB": {
    "x": 1116,
    "y": 377,
    "name": "Serbia"
  },
  "BIH": {
    "x": 1099,
    "y": 375,
    "name": "Bosnia and Herzegovina"
  },
  "ALB": {
    "x": 1112,
    "y": 394,
    "name": "Albania"
  },
  "MKD": {
    "x": 1120,
    "y": 391,
    "name": "North Macedonia"
  },
  "MNE": {
    "x": 1108,
    "y": 384,
    "name": "Montenegro"
  },
  "RUS": {
    "x": 1420,
    "y": 260,
    "name": "Russia"
  },
  "CHN": {
    "x": 1587,
    "y": 418,
    "name": "China"
  },
  "JPN": {
    "x": 1755,
    "y": 430,
    "name": "Japan"
  },
  "KOR": {
    "x": 1708,
    "y": 423,
    "name": "South Korea"
  },
  "TWN": {
    "x": 1673,
    "y": 502,
    "name": "Taiwan"
  },
  "HKG": {
    "x": 1634,
    "y": 511,
    "name": "Hong Kong"
  },
  "MNG": {
    "x": 1581,
    "y": 353,
    "name": "Mongolia"
  },
  "PRK": {
    "x": 1707,
    "y": 403,
    "name": "North Korea"
  },
  "SGP": {
    "x": 1577,
    "y": 630,
    "name": "Singapore"
  },
  "IDN": {
    "x": 1650,
    "y": 645,
    "name": "Indonesia"
  },
  "MYS": {
    "x": 1580,
    "y": 600,
    "name": "Malaysia"
  },
  "THA": {
    "x": 1559,
    "y": 563,
    "name": "Thailand"
  },
  "VNM": {
    "x": 1589,
    "y": 543,
    "name": "Vietnam"
  },
  "PHL": {
    "x": 1677,
    "y": 551,
    "name": "Philippines"
  },
  "BRN": {
    "x": 1639,
    "y": 611,
    "name": "Brunei"
  },
  "KHM": {
    "x": 1583,
    "y": 567,
    "name": "Cambodia"
  },
  "LAO": {
    "x": 1576,
    "y": 534,
    "name": "Laos"
  },
  "MMR": {
    "x": 1540,
    "y": 524,
    "name": "Myanmar"
  },
  "TLS": {
    "x": 1699,
    "y": 686,
    "name": "Timor-Leste"
  },
  "IND": {
    "x": 1464,
    "y": 501,
    "name": "India"
  },
  "PAK": {
    "x": 1386,
    "y": 460,
    "name": "Pakistan"
  },
  "BGD": {
    "x": 1503,
    "y": 505,
    "name": "Bangladesh"
  },
  "LKA": {
    "x": 1449,
    "y": 595,
    "name": "Sri Lanka"
  },
  "NPL": {
    "x": 1470,
    "y": 476,
    "name": "Nepal"
  },
  "BTN": {
    "x": 1503,
    "y": 481,
    "name": "Bhutan"
  },
  "MDV": {
    "x": 1407,
    "y": 619,
    "name": "Maldives"
  },
  "AFG": {
    "x": 1377,
    "y": 435,
    "name": "Afghanistan"
  },
  "AUS": {
    "x": 1740,
    "y": 773,
    "name": "Australia"
  },
  "NZL": {
    "x": 1912,
    "y": 855,
    "name": "New Zealand"
  },
  "PNG": {
    "x": 1812,
    "y": 680,
    "name": "Papua New Guinea"
  },
  "FJI": {
    "x": 1997,
    "y": 730,
    "name": "Fiji"
  },
  "SLB": {
    "x": 1884,
    "y": 681,
    "name": "Solomon Islands"
  },
  "VUT": {
    "x": 1927,
    "y": 723,
    "name": "Vanuatu"
  },
  "WSM": {
    "x": 44,
    "y": 714,
    "name": "Samoa"
  },
  "SAU": {
    "x": 1242,
    "y": 501,
    "name": "Saudi Arabia"
  },
  "ARE": {
    "x": 1301,
    "y": 500,
    "name": "United Arab Emirates"
  },
  "QAT": {
    "x": 1284,
    "y": 494,
    "name": "Qatar"
  },
  "KWT": {
    "x": 1265,
    "y": 469,
    "name": "Kuwait"
  },
  "BHR": {
    "x": 1281,
    "y": 489,
    "name": "Bahrain"
  },
  "OMN": {
    "x": 1314,
    "y": 520,
    "name": "Oman"
  },
  "ISR": {
    "x": 1195,
    "y": 453,
    "name": "Israel"
  },
  "TUR": {
    "x": 1204,
    "y": 413,
    "name": "Turkey"
  },
  "IRN": {
    "x": 1296,
    "y": 445,
    "name": "Iran"
  },
  "IRQ": {
    "x": 1247,
    "y": 444,
    "name": "Iraq"
  },
  "JOR": {
    "x": 1204,
    "y": 458,
    "name": "Jordan"
  },
  "LBN": {
    "x": 1199,
    "y": 442,
    "name": "Lebanon"
  },
  "KAZ": {
    "x": 1362,
    "y": 352,
    "name": "Kazakhstan"
  },
  "UZB": {
    "x": 1363,
    "y": 395,
    "name": "Uzbekistan"
  },
  "AZE": {
    "x": 1263,
    "y": 400,
    "name": "Azerbaijan"
  },
  "GEO": {
    "x": 1241,
    "y": 387,
    "name": "Georgia"
  },
  "ARM": {
    "x": 1252,
    "y": 403,
    "name": "Armenia"
  },
  "TKM": {
    "x": 1325,
    "y": 407,
    "name": "Turkmenistan"
  },
  "KGZ": {
    "x": 1411,
    "y": 393,
    "name": "Kyrgyzstan"
  },
  "TJK": {
    "x": 1393,
    "y": 412,
    "name": "Tajikistan"
  },
  "ZAF": {
    "x": 1138,
    "y": 800,
    "name": "South Africa"
  },
  "EGY": {
    "x": 1176,
    "y": 477,
    "name": "Egypt"
  },
  "NGA": {
    "x": 1046,
    "y": 583,
    "name": "Nigeria"
  },
  "KEN": {
    "x": 1210,
    "y": 631,
    "name": "Kenya"
  },
  "MAR": {
    "x": 948,
    "y": 472,
    "name": "Morocco"
  },
  "DZA": {
    "x": 1018,
    "y": 467,
    "name": "Algeria"
  },
  "TUN": {
    "x": 1055,
    "y": 441,
    "name": "Tunisia"
  },
  "ETH": {
    "x": 1218,
    "y": 587,
    "name": "Ethiopia"
  },
  "GHA": {
    "x": 995,
    "y": 591,
    "name": "Ghana"
  },
  "CIV": {
    "x": 965,
    "y": 592,
    "name": "Côte d'Ivoire"
  },
  "AGO": {
    "x": 1097,
    "y": 698,
    "name": "Angola"
  },
  "TZA": {
    "x": 1191,
    "y": 673,
    "name": "Tanzania"
  },
  "UGA": {
    "x": 1178,
    "y": 630,
    "name": "Uganda"
  },
  "ZMB": {
    "x": 1156,
    "y": 708,
    "name": "Zambia"
  },
  "ZWE": {
    "x": 1165,
    "y": 743,
    "name": "Zimbabwe"
  },
  "BWA": {
    "x": 1136,
    "y": 764,
    "name": "Botswana"
  },
  "NAM": {
    "x": 1099,
    "y": 760,
    "name": "Namibia"
  },
  "MOZ": {
    "x": 1194,
    "y": 738,
    "name": "Mozambique"
  },
  "COD": {
    "x": 1128,
    "y": 659,
    "name": "DR Congo"
  },
  "CMR": {
    "x": 1073,
    "y": 599,
    "name": "Cameroon"
  },
  "SEN": {
    "x": 919,
    "y": 559,
    "name": "Senegal"
  },
  "RWA": {
    "x": 1166,
    "y": 648,
    "name": "Rwanda"
  },
  "MDG": {
    "x": 1261,
    "y": 738,
    "name": "Madagascar"
  },
  "MUS": {
    "x": 1320,
    "y": 752,
    "name": "Mauritius"
  },
  "LBY": {
    "x": 1092,
    "y": 474,
    "name": "Libya"
  },
  "SDN": {
    "x": 1163,
    "y": 565,
    "name": "Sudan"
  },
  "SSD": {
    "x": 1167,
    "y": 592,
    "name": "South Sudan"
  },
  "SOM": {
    "x": 1260,
    "y": 601,
    "name": "Somalia"
  },
  "BDI": {
    "x": 1167,
    "y": 655,
    "name": "Burundi"
  },
  "BEN": {
    "x": 1013,
    "y": 582,
    "name": "Benin"
  },
  "BFA": {
    "x": 989,
    "y": 570,
    "name": "Burkina Faso"
  },
  "CAF": {
    "x": 1115,
    "y": 602,
    "name": "Central African Republic"
  },
  "COG": {
    "x": 1083,
    "y": 642,
    "name": "Republic of the Congo"
  },
  "DJI": {
    "x": 1236,
    "y": 571,
    "name": "Djibouti"
  },
  "ERI": {
    "x": 1220,
    "y": 555,
    "name": "Eritrea"
  },
  "GAB": {
    "x": 1066,
    "y": 639,
    "name": "Gabon"
  },
  "GIN": {
    "x": 939,
    "y": 579,
    "name": "Guinea"
  },
  "GMB": {
    "x": 915,
    "y": 562,
    "name": "The Gambia"
  },
  "GNB": {
    "x": 915,
    "y": 570,
    "name": "Guinea-Bissau"
  },
  "GNQ": {
    "x": 1056,
    "y": 628,
    "name": "Equatorial Guinea"
  },
  "LBR": {
    "x": 949,
    "y": 599,
    "name": "Liberia"
  },
  "LSO": {
    "x": 1158,
    "y": 806,
    "name": "Lesotho"
  },
  "MLI": {
    "x": 968,
    "y": 558,
    "name": "Mali"
  },
  "MRT": {
    "x": 930,
    "y": 531,
    "name": "Mauritania"
  },
  "MWI": {
    "x": 1189,
    "y": 709,
    "name": "Malawi"
  },
  "NER": {
    "x": 1049,
    "y": 550,
    "name": "Niger"
  },
  "SLE": {
    "x": 935,
    "y": 589,
    "name": "Sierra Leone"
  },
  "SWZ": {
    "x": 1175,
    "y": 787,
    "name": "Eswatini"
  },
  "TCD": {
    "x": 1100,
    "y": 564,
    "name": "Chad"
  },
  "TGO": {
    "x": 1005,
    "y": 588,
    "name": "Togo"
  },
  "SYR": {
    "x": 1211,
    "y": 433,
    "name": "Syria"
  },
  "YEM": {
    "x": 1258,
    "y": 550,
    "name": "Yemen"
  },
  "PSE": {
    "x": 1196,
    "y": 454,
    "name": "Palestine"
  },
  "KOS": {
    "x": 1116,
    "y": 386,
    "name": "Kosovo"
  },
  "GRL": {
    "x": 772,
    "y": 117,
    "name": "Greenland"
  },
  "ATF": {
    "x": 1386,
    "y": 934,
    "name": "French Southern and Antarctic Lands"
  },
  "CYN": {
    "x": 1186,
    "y": 433,
    "name": "Northern Cyprus"
  },
  "ESH": {
    "x": 933,
    "y": 497,
    "name": "Western Sahara"
  },
  "FLK": {
    "x": 669,
    "y": 954,
    "name": "Falkland Islands / Malvinas"
  },
  "NCL": {
    "x": 1919,
    "y": 756,
    "name": "New Caledonia"
  },
  "SOL": {
    "x": 1256,
    "y": 579,
    "name": "Somaliland"
  }
};

export function getCountryCentroid(iso3: string): CountryCentroid | null {
  return COUNTRY_CENTROIDS[iso3] || null;
}
