// Material-Katalog. Preise in CHF.
const MATERIALS = [
  {
    group: "GK / Graukarton (80 × 55 cm)",
    items: [
      { id: "gk-80x55-1.0", label: "1 mm",   price: 1.50 },
      { id: "gk-80x55-1.5", label: "1.5 mm", price: 1.80 },
      { id: "gk-80x55-2.0", label: "2 mm",   price: 2.20 },
      { id: "gk-80x55-2.5", label: "2.5 mm", price: 2.90 },
      { id: "gk-80x55-3.0", label: "3 mm",   price: 3.10 },
    ],
  },
  {
    group: "GK / Graukarton (80 × 110 cm)",
    items: [
      { id: "gk-80x110-1.0", label: "1 mm",   price: 2.75 },
      { id: "gk-80x110-1.5", label: "1.5 mm", price: 3.20 },
      { id: "gk-80x110-2.0", label: "2 mm",   price: 3.80 },
      { id: "gk-80x110-2.5", label: "2.5 mm", price: 5.10 },
      { id: "gk-80x110-3.0", label: "3 mm",   price: 5.35 },
    ],
  },
  {
    group: "HK / Holzkarton (90 × 60 cm)",
    items: [
      { id: "hk-90x60-1.0", label: "1 mm",   price: 2.70 },
      { id: "hk-90x60-1.5", label: "1.5 mm", price: 4.55 },
      { id: "hk-90x60-2.0", label: "2 mm",   price: 4.85 },
      { id: "hk-90x60-2.5", label: "2.5 mm", price: 7.15 },
    ],
  },
];

const MATERIAL_INDEX = (() => {
  const idx = {};
  for (const g of MATERIALS) {
    for (const it of g.items) {
      idx[it.id] = { ...it, group: g.group };
    }
  }
  return idx;
})();

// MDF: Preis nach Fläche. Massgebend ist der Preis einer Platte 90 × 60 cm (0.54 m²);
// daraus ergibt sich der m²-Preis (auf ganze Franken gerundet). Preise setzt der Admin
// (data/prices.json → mdf). Stärken ohne Preis sind nicht wählbar.
const MDF_REF_AREA = 0.9 * 0.6;
const MDF_DEFAULT_THICKNESSES = [3, 4, 6, 8, 10, 12, 16, 19, 22, 25];
let MDF_PRICES = Object.fromEntries(MDF_DEFAULT_THICKNESSES.map(t => [String(t), null])); // { "10": preis90x60 }

function mdfM2Price(p90x60) {
  return Math.round(Number(p90x60) / MDF_REF_AREA);
}
function mdfThicknesses() {
  return Object.keys(MDF_PRICES).map(Number).sort((a, b) => a - b);
}
function mdfPiecePrice(thickness, lengthCm, widthCm) {
  const p = MDF_PRICES[String(thickness)];
  if (p == null || !(lengthCm > 0) || !(widthCm > 0)) return null;
  const area = (lengthCm / 100) * (widthCm / 100);
  const m2 = mdfM2Price(p);
  return { area, m2Price: m2, price: Math.round(area * m2 * 20) / 20 }; // auf 5 Rappen
}

function formatCHF(n) {
  return new Intl.NumberFormat("de-CH", { style: "currency", currency: "CHF" }).format(n);
}
