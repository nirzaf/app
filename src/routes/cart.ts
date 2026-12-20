import { Elysia, t } from "elysia";
import { db } from "../db";
import type { CartItem, CartSummary } from "../types";

export const FREE_SHIPPING_THRESHOLD_CENTS = 20000; // $200.00
export const STANDARD_SHIPPING_CENTS = 1200; // $12.00
export const TAX_RATE = 0.08;

export function getSessionId(headers: Record<string, string | undefined>): string {
  const header = headers["x-session-id"];
  if (header && header.trim().length > 0 && header.trim().length <= 128) {
    return header.trim();
  }
  return "guest-session";
}

export function getCartSummary(sessionId: string): CartSummary {
  const rows = db
    .query(
      `
      SELECT
        ci.id,
        ci.session_id,
        ci.product_id,
        ci.quantity,
        p.name as product_name,
        p.slug as product_slug,
        p.image_url as product_image_url,
        p.price_cents as unit_price_cents,
        p.stock
      FROM cart_items ci
      JOIN products p ON p.id = ci.product_id
      WHERE ci.session_id = ?
      ORDER BY ci.id DESC
    `
    )
    .all(sessionId) as Array<{
    id: number;
    session_id: string;
    product_id: number;
    quantity: number;
    product_name: string;
    product_slug: string;
    product_image_url: string;
    unit_price_cents: number;
    stock: number;
  }>;

  const items: CartItem[] = rows.map((row) => ({
    id: row.id,
    sessionId: row.session_id,
    productId: row.product_id,
    quantity: row.quantity,
    productName: row.product_name,
    productSlug: row.product_slug,
    productImageUrl: row.product_image_url,
    unitPriceCents: row.unit_price_cents,
    lineTotalCents: row.unit_price_cents * row.quantity,
    stock: row.stock,
  }));

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalCents = items.reduce((sum, item) => sum + item.lineTotalCents, 0);
  const shippingCents =
    subtotalCents === 0 || subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS
      ? 0
      : STANDARD_SHIPPING_CENTS;
  const taxCents = Math.round(subtotalCents * TAX_RATE);
  const totalCents = subtotalCents + shippingCents + taxCents;

  return {
    sessionId,
    items,
    itemCount,
    subtotalCents,
    shippingCents,
    taxCents,
    totalCents,
    freeShippingThresholdCents: FREE_SHIPPING_THRESHOLD_CENTS,
  };
}

export const cartRoutes = new Elysia({ prefix: "/api/cart" })
  .get("/", ({ headers }) => {
    const sessionId = getSessionId(headers);
    return getCartSummary(sessionId);
  })
  .post(
    "/items",
    ({ headers, body, set }) => {
      const sessionId = getSessionId(headers);
      const product = db
        .query("SELECT id, name, stock FROM products WHERE id = ?")
        .get(body.productId) as { id: number; name: string; stock: number } | null;

      if (!product) {
        set.status = 404;
        return { error: "Product not found" };
      }

      if (product.stock === 0) {
        set.status = 409;
        return { error: `${product.name} is currently out of stock` };
      }

      const existing = db
        .query(
          "SELECT id, quantity FROM cart_items WHERE session_id = ? AND product_id = ?"
        )
        .get(sessionId, body.productId) as { id: number; quantity: number } | null;

      const nextQty = (existing?.quantity ?? 0) + body.quantity;
      if (nextQty > product.stock) {
        set.status = 409;
        return {
          error: `Only ${product.stock} available in stock`,
        };
      }

      if (existing) {
        db.query("UPDATE cart_items SET quantity = ? WHERE id = ?").run(
          nextQty,
          existing.id
        );
      } else {
        db.query(
          "INSERT INTO cart_items (session_id, product_id, quantity) VALUES (?, ?, ?)"
        ).run(sessionId, body.productId, body.quantity);
      }

      return getCartSummary(sessionId);
    },
    {
      body: t.Object({
        productId: t.Number({ minimum: 1 }),
        quantity: t.Number({ minimum: 1, maximum: 99 }),
      }),
    }
  )
  .patch(
    "/items/:id",
    ({ headers, params, body, set }) => {
      const sessionId = getSessionId(headers);
      const itemId = Number(params.id);

      const item = db
        .query(
          `
          SELECT ci.id, ci.product_id, p.stock
          FROM cart_items ci
          JOIN products p ON p.id = ci.product_id
          WHERE ci.id = ? AND ci.session_id = ?
        `
        )
        .get(itemId, sessionId) as {
        id: number;
        product_id: number;
        stock: number;
      } | null;

      if (!item) {
        set.status = 404;
        return { error: "Cart item not found" };
      }

      if (body.quantity <= 0) {
        db.query("DELETE FROM cart_items WHERE id = ?").run(itemId);
        return getCartSummary(sessionId);
      }

      if (body.quantity > item.stock) {
        set.status = 409;
        return { error: `Only ${item.stock} available in stock` };
      }

      db.query("UPDATE cart_items SET quantity = ? WHERE id = ?").run(
        body.quantity,
        itemId
      );

      return getCartSummary(sessionId);
    },
    {
      body: t.Object({
        quantity: t.Number({ minimum: 0, maximum: 99 }),
      }),
    }
  )
  .delete("/items/:id", ({ headers, params, set }) => {
    const sessionId = getSessionId(headers);
    const itemId = Number(params.id);

    const result = db
      .query("DELETE FROM cart_items WHERE id = ? AND session_id = ?")
      .run(itemId, sessionId);

    if (result.changes === 0) {
      set.status = 404;
      return { error: "Cart item not found" };
    }

    return getCartSummary(sessionId);
  })
  .delete("/", ({ headers }) => {
    const sessionId = getSessionId(headers);
    db.query("DELETE FROM cart_items WHERE session_id = ?").run(sessionId);
    return getCartSummary(sessionId);
  });
