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

// MDF: Preis nach Fläche. Hinterlegt ist der m²-Preis pro Stärke (ganze Franken, Admin kann ihn
// anpassen: data/prices.json → mdfM2). Stückpreis = Fläche × m²-Preis, auf ganze Franken aufgerundet.
// Damit ergibt eine Platte 90 × 60 cm genau den Preis der Preisliste (z.B. 10 mm: 0.54 × 16 = 8.64 → 9.–).
const MDF_REF_AREA = 0.9 * 0.6;
let MDF_PRICES = { "3": 6, "4": 8, "5": 10, "6": 10, "8": 14, "10": 16, "12": 18, "16": 20, "19": 22, "22": 24 }; // CHF / m²

function mdfCeil(x) { return Math.ceil(x - 1e-9); }
function mdf90x60(m2Price) { return mdfCeil(MDF_REF_AREA * Number(m2Price)); }
function mdfThicknesses() {
  return Object.keys(MDF_PRICES).map(Number).sort((a, b) => a - b);
}
function mdfPiecePrice(thickness, lengthCm, widthCm) {
  const m2 = MDF_PRICES[String(thickness)];
  if (m2 == null || !(lengthCm > 0) || !(widthCm > 0)) return null;
  const area = (lengthCm / 100) * (widthCm / 100);
  return { area, m2Price: m2, price: mdfCeil(area * m2) };
}

function formatCHF(n) {
  return new Intl.NumberFormat("de-CH", { style: "currency", currency: "CHF" }).format(n);
}
