/** The sample shop the Database blueprint runs against. Small enough to read, big enough to ask real questions. */
export const SHOP_SCHEMA = `CREATE TABLE customers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  joined_on TEXT NOT NULL
);
CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price REAL NOT NULL
);
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  ordered_on TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('placed', 'shipped', 'delivered', 'cancelled')),
  total REAL NOT NULL
);
CREATE TABLE order_items (
  order_id INTEGER NOT NULL REFERENCES orders(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  quantity INTEGER NOT NULL,
  unit_price REAL NOT NULL
);`;

const customers = [
  [1, "Asha Rao", "Pune", "2025-02-11"],
  [2, "Daniel Kim", "Seoul", "2025-03-02"],
  [3, "Maria Silva", "Lisbon", "2025-04-19"],
  [4, "Omar Haddad", "Amman", "2025-05-23"],
  [5, "Priya Nair", "Kochi", "2025-07-08"],
  [6, "Lena Fischer", "Berlin", "2025-09-14"],
  [7, "Tomás Ruiz", "Mexico City", "2026-01-05"],
  [8, "Grace Okafor", "Lagos", "2026-03-30"],
] as const;

const products = [
  [1, "Ceramic mug", "kitchen", 12.0],
  [2, "Pour-over kettle", "kitchen", 48.0],
  [3, "Notebook, dotted", "stationery", 9.5],
  [4, "Fountain pen", "stationery", 34.0],
  [5, "Desk lamp", "home", 59.0],
  [6, "Wool throw", "home", 72.0],
  [7, "Tea sampler", "pantry", 18.0],
  [8, "Coffee beans 1 kg", "pantry", 26.0],
] as const;

// [order id, customer, date, status, [[product, qty], ...]]
const orders: [number, number, string, string, [number, number][]][] = [
  [1, 1, "2026-06-02", "delivered", [[2, 1], [8, 2]]],
  [2, 2, "2026-06-05", "delivered", [[4, 1], [3, 3]]],
  [3, 3, "2026-06-11", "delivered", [[6, 1]]],
  [4, 1, "2026-06-20", "delivered", [[5, 1], [1, 2]]],
  [5, 4, "2026-07-01", "cancelled", [[7, 2]]],
  [6, 5, "2026-07-04", "delivered", [[8, 3], [1, 1]]],
  [7, 6, "2026-07-15", "delivered", [[6, 2]]],
  [8, 2, "2026-07-22", "shipped", [[2, 1]]],
  [9, 7, "2026-08-03", "delivered", [[3, 5], [4, 1]]],
  [10, 8, "2026-08-10", "delivered", [[5, 1], [7, 1]]],
  [11, 1, "2026-08-28", "delivered", [[6, 1], [8, 1]]],
  [12, 3, "2026-09-09", "delivered", [[1, 4]]],
  [13, 6, "2026-09-19", "shipped", [[4, 2]]],
  [14, 5, "2026-10-02", "delivered", [[2, 1], [7, 2]]],
  [15, 4, "2026-10-14", "delivered", [[5, 1]]],
  [16, 8, "2026-10-25", "placed", [[8, 2], [3, 2]]],
  [17, 7, "2026-11-03", "shipped", [[6, 1]]],
  [18, 2, "2026-11-12", "placed", [[1, 2], [7, 1]]],
  [19, 1, "2026-11-20", "placed", [[4, 1]]],
  [20, 6, "2026-11-25", "placed", [[3, 2]]],
];

const q = (v: string | number) => (typeof v === "number" ? String(v) : `'${v.replace(/'/g, "''")}'`);

export function shopSeedSql(): string {
  const price = new Map<number, number>(products.map((p) => [p[0], p[3]]));
  const lines = [SHOP_SCHEMA];
  for (const c of customers) lines.push(`INSERT INTO customers VALUES (${c.map(q).join(", ")});`);
  for (const p of products) lines.push(`INSERT INTO products VALUES (${p.map(q).join(", ")});`);
  for (const [id, customer, date, status, items] of orders) {
    const total = items.reduce((sum, [product, qty]) => sum + (price.get(product) ?? 0) * qty, 0);
    lines.push(`INSERT INTO orders VALUES (${id}, ${customer}, ${q(date)}, ${q(status)}, ${total.toFixed(2)});`);
    for (const [product, qty] of items) lines.push(`INSERT INTO order_items VALUES (${id}, ${product}, ${qty}, ${price.get(product)});`);
  }
  return lines.join("\n");
}
