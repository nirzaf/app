import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const dataDir = join(import.meta.dir, "..", "data");
mkdirSync(dataDir, { recursive: true });

export const db = new Database(join(dataDir, "ecommerce.sqlite"), {
  create: true,
});

db.exec("PRAGMA foreign_keys = ON;");
db.exec("PRAGMA journal_mode = WAL;");

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL,
      price_cents INTEGER NOT NULL CHECK(price_cents >= 0),
      compare_at_price_cents INTEGER,
      currency TEXT NOT NULL DEFAULT 'USD',
      image_url TEXT NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0),
      rating REAL NOT NULL DEFAULT 0,
      review_count INTEGER NOT NULL DEFAULT 0,
      featured INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (category_id) REFERENCES categories(id)
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(session_id, product_id),
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      session_id TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      shipping_address TEXT NOT NULL,
      shipping_city TEXT NOT NULL,
      shipping_postal_code TEXT NOT NULL,
      shipping_country TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed',
      subtotal_cents INTEGER NOT NULL,
      shipping_cents INTEGER NOT NULL,
      tax_cents INTEGER NOT NULL,
      total_cents INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      product_image_url TEXT NOT NULL,
      unit_price_cents INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      line_total_cents INTEGER NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );
  `);

  const countRow = db
    .query("SELECT COUNT(*) as count FROM categories")
    .get() as { count: number };

  if (countRow.count === 0) {
    seedDatabase();
  }
}

function seedDatabase() {
  const insertCategory = db.prepare(
    "INSERT INTO categories (name, slug, description) VALUES (?, ?, ?)"
  );

  const categories = [
    {
      name: "Workspace",
      slug: "workspace",
      description: "Tactile desk tools, lighting, and precision essentials.",
    },
    {
      name: "Audio",
      slug: "audio",
      description: "Minimalist speakers and studio-grade headphones.",
    },
    {
      name: "Home Objects",
      slug: "home-objects",
      description: "Thoughtful ceramics, glassware, and daily rituals.",
    },
    {
      name: "Carry & Travel",
      slug: "carry-travel",
      description: "Durable bags, sleeves, and companions for movement.",
    },
  ];

  const categoryIds = new Map<string, number>();
  for (const cat of categories) {
    const result = insertCategory.run(cat.name, cat.slug, cat.description);
    categoryIds.set(cat.slug, Number(result.lastInsertRowid));
  }

  const insertProduct = db.prepare(`
    INSERT INTO products (
      category_id, name, slug, description, price_cents, compare_at_price_cents,
      currency, image_url, stock, rating, review_count, featured
    ) VALUES (?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, ?, ?)
  `);

  const products = [
    {
      category: "workspace",
      name: "Arc Aluminum Desk Lamp",
      slug: "arc-aluminum-desk-lamp",
      description:
        "Precision-machined anodized aluminum task lamp with warm-to-neutral stepless dimming and a weighted brass pivot base.",
      priceCents: 18900,
      compareAtPriceCents: 22900,
      imageUrl:
        "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=80",
      stock: 18,
      rating: 4.9,
      reviewCount: 124,
      featured: 1,
    },
    {
      category: "workspace",
      name: "Tactile 75% Mechanical Keyboard",
      slug: "tactile-75-mechanical-keyboard",
      description:
        "Gasket-mounted aluminum keyboard with lubricated tactile switches, dye-sub PBT keycaps, and wireless tri-mode connectivity.",
      priceCents: 21500,
      compareAtPriceCents: null,
      imageUrl:
        "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=80",
      stock: 9,
      rating: 4.8,
      reviewCount: 208,
      featured: 1,
    },
    {
      category: "workspace",
      name: "Walnut Monitor Riser",
      slug: "walnut-monitor-riser",
      description:
        "Solid American walnut desk shelf with recessed aluminum tray to elevate displays and organize daily notebooks and cables.",
      priceCents: 14500,
      compareAtPriceCents: null,
      imageUrl:
        "https://images.unsplash.com/photo-1593062096033-9a26b09da705?auto=format&fit=crop&w=900&q=80",
      stock: 14,
      rating: 4.7,
      reviewCount: 76,
      featured: 0,
    },
    {
      category: "audio",
      name: "Studio Wireless Headphones",
      slug: "studio-wireless-headphones",
      description:
        "Balanced over-ear headphones featuring adaptive noise cancellation, lambskin cushions, and 38 hours of listening time.",
      priceCents: 32900,
      compareAtPriceCents: 37900,
      imageUrl:
        "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80",
      stock: 11,
      rating: 4.9,
      reviewCount: 312,
      featured: 1,
    },
    {
      category: "audio",
      name: "Monolith Portable Speaker",
      slug: "monolith-portable-speaker",
      description:
        "Fabric-wrapped wireless speaker engineered for warm, room-filling acoustics with effortless AirPlay and Bluetooth pairing.",
      priceCents: 24900,
      compareAtPriceCents: null,
      imageUrl:
        "https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=900&q=80",
      stock: 7,
      rating: 4.6,
      reviewCount: 95,
      featured: 0,
    },
    {
      category: "audio",
      name: "Reference Turntable",
      slug: "reference-turntable",
      description:
        "Belt-driven matte plinth turntable with balanced carbon-fiber tonearm and integrated low-noise phono preamp.",
      priceCents: 44900,
      compareAtPriceCents: null,
      imageUrl:
        "https://images.unsplash.com/photo-1539375665275-f9de415ef9ac?auto=format&fit=crop&w=900&q=80",
      stock: 4,
      rating: 4.9,
      reviewCount: 54,
      featured: 1,
    },
    {
      category: "home-objects",
      name: "Stoneware Pour-Over Set",
      slug: "stoneware-pour-over-set",
      description:
        "Wheel-thrown matte stoneware dripper and carafe glazed in warm alabaster for clean, even morning extraction.",
      priceCents: 7800,
      compareAtPriceCents: 9200,
      imageUrl:
        "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=900&q=80",
      stock: 26,
      rating: 4.8,
      reviewCount: 163,
      featured: 1,
    },
    {
      category: "home-objects",
      name: "Sculpted Ceramic Vase",
      slug: "sculpted-ceramic-vase",
      description:
        "Architectural hand-finished terracotta and chalk ceramic vessel suited for single stems or quiet shelf display.",
      priceCents: 6400,
      compareAtPriceCents: null,
      imageUrl:
        "https://images.unsplash.com/photo-1578500494198-246f612d3b3d?auto=format&fit=crop&w=900&q=80",
      stock: 22,
      rating: 4.7,
      reviewCount: 41,
      featured: 0,
    },
    {
      category: "home-objects",
      name: "Smoked Glass Carafe Duo",
      slug: "smoked-glass-carafe-duo",
      description:
        "Mouth-blown borosilicate bedside carafe with nesting tumbler in a subtle charcoal tint.",
      priceCents: 5200,
      compareAtPriceCents: null,
      imageUrl:
        "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=900&q=80",
      stock: 30,
      rating: 4.6,
      reviewCount: 68,
      featured: 0,
    },
    {
      category: "carry-travel",
      name: "Canvas Commuter Pack",
      slug: "canvas-commuter-pack",
      description:
        "Weather-resistant waxed canvas backpack with suspended 16-inch laptop sleeve, quick-access pocket, and vegetable-tanned trims.",
      priceCents: 16800,
      compareAtPriceCents: 19800,
      imageUrl:
        "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=80",
      stock: 15,
      rating: 4.8,
      reviewCount: 187,
      featured: 1,
    },
    {
      category: "carry-travel",
      name: "Full-Grain Weekender Tote",
      slug: "full-grain-weekender-tote",
      description:
        "Structured carry-all crafted from supple full-grain leather with interior zip dividers and reinforced stitched handles.",
      priceCents: 26500,
      compareAtPriceCents: null,
      imageUrl:
        "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=900&q=80",
      stock: 6,
      rating: 4.9,
      reviewCount: 83,
      featured: 0,
    },
    {
      category: "carry-travel",
      name: "Minimal Leather Card Folio",
      slug: "minimal-leather-card-folio",
      description:
        "Ultra-slim pocket organizer holding up to eight cards and folded notes, edge-painted by hand.",
      priceCents: 5800,
      compareAtPriceCents: null,
      imageUrl:
        "https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=900&q=80",
      stock: 34,
      rating: 4.7,
      reviewCount: 142,
      featured: 0,
    },
  ];

  const tx = db.transaction(() => {
    for (const p of products) {
      const catId = categoryIds.get(p.category);
      if (!catId) continue;
      insertProduct.run(
        catId,
        p.name,
        p.slug,
        p.description,
        p.priceCents,
        p.compareAtPriceCents,
        p.imageUrl,
        p.stock,
        p.rating,
        p.reviewCount,
        p.featured
      );
    }
  });
  tx();
}
