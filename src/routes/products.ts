import { Elysia, t } from "elysia";
import { db } from "../db";
import type { Category, Product } from "../types";

interface ProductRow {
  id: number;
  category_id: number;
  category_name: string;
  category_slug: string;
  name: string;
  slug: string;
  description: string;
  price_cents: number;
  compare_at_price_cents: number | null;
  currency: string;
  image_url: string;
  stock: number;
  rating: number;
  review_count: number;
  featured: number;
  created_at: string;
}

function mapProduct(row: ProductRow): Product {
  return {
    id: row.id,
    categoryId: row.category_id,
    categoryName: row.category_name,
    categorySlug: row.category_slug,
    name: row.name,
    slug: row.slug,
    description: row.description,
    priceCents: row.price_cents,
    compareAtPriceCents: row.compare_at_price_cents,
    currency: row.currency,
    imageUrl: row.image_url,
    stock: row.stock,
    rating: row.rating,
    reviewCount: row.review_count,
    featured: row.featured === 1,
    createdAt: row.created_at,
  };
}

export const productsRoutes = new Elysia({ prefix: "/api" })
  .get("/categories", () => {
    const rows = db
      .query(
        `
        SELECT c.id, c.name, c.slug, c.description, COUNT(p.id) as product_count
        FROM categories c
        LEFT JOIN products p ON p.category_id = c.id
        GROUP BY c.id
        ORDER BY c.name ASC
      `
      )
      .all() as Array<{
      id: number;
      name: string;
      slug: string;
      description: string;
      product_count: number;
    }>;

    const categories: Category[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      description: r.description,
      productCount: r.product_count,
    }));

    return { categories };
  })
  .get(
    "/products",
    ({ query }) => {
      const conditions: string[] = [];
      const params: Array<string | number> = [];

      if (query.category && query.category !== "all") {
        conditions.push("c.slug = ?");
        params.push(query.category);
      }

      if (query.q && query.q.trim().length > 0) {
        const term = `%${query.q.trim().toLowerCase()}%`;
        conditions.push("(LOWER(p.name) LIKE ? OR LOWER(p.description) LIKE ? OR LOWER(c.name) LIKE ?)");
        params.push(term, term, term);
      }

      if (query.featured === "true") {
        conditions.push("p.featured = 1");
      }

      if (query.minPrice !== undefined && !Number.isNaN(Number(query.minPrice))) {
        conditions.push("p.price_cents >= ?");
        params.push(Math.round(Number(query.minPrice) * 100));
      }

      if (query.maxPrice !== undefined && !Number.isNaN(Number(query.maxPrice))) {
        conditions.push("p.price_cents <= ?");
        params.push(Math.round(Number(query.maxPrice) * 100));
      }

      const whereClause =
        conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

      let orderBy = "p.featured DESC, p.created_at DESC";
      switch (query.sort) {
        case "price_asc":
          orderBy = "p.price_cents ASC";
          break;
        case "price_desc":
          orderBy = "p.price_cents DESC";
          break;
        case "rating":
          orderBy = "p.rating DESC, p.review_count DESC";
          break;
        case "newest":
          orderBy = "p.created_at DESC, p.id DESC";
          break;
      }

      const rows = db
        .query(
          `
          SELECT p.*, c.name as category_name, c.slug as category_slug
          FROM products p
          JOIN categories c ON c.id = p.category_id
          ${whereClause}
          ORDER BY ${orderBy}
        `
        )
        .all(...params) as ProductRow[];

      const products = rows.map(mapProduct);
      return { products, total: products.length };
    },
    {
      query: t.Object({
        category: t.Optional(t.String()),
        q: t.Optional(t.String()),
        featured: t.Optional(t.String()),
        minPrice: t.Optional(t.String()),
        maxPrice: t.Optional(t.String()),
        sort: t.Optional(t.String()),
      }),
    }
  )
  .get("/products/:idOrSlug", ({ params, set }) => {
    const idOrSlug = params.idOrSlug;
    const isNumeric = /^\d+$/.test(idOrSlug);

    const row = db
      .query(
        `
        SELECT p.*, c.name as category_name, c.slug as category_slug
        FROM products p
        JOIN categories c ON c.id = p.category_id
        WHERE ${isNumeric ? "p.id = ?" : "p.slug = ?"}
        LIMIT 1
      `
      )
      .get(isNumeric ? Number(idOrSlug) : idOrSlug) as ProductRow | null;

    if (!row) {
      set.status = 404;
      return { error: "Product not found" };
    }

    const relatedRows = db
      .query(
        `
        SELECT p.*, c.name as category_name, c.slug as category_slug
        FROM products p
        JOIN categories c ON c.id = p.category_id
        WHERE p.category_id = ? AND p.id != ?
        ORDER BY p.featured DESC, p.rating DESC
        LIMIT 3
      `
      )
      .all(row.category_id, row.id) as ProductRow[];

    return {
      product: mapProduct(row),
      related: relatedRows.map(mapProduct),
    };
  });
