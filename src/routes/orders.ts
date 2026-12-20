import { Elysia, t } from "elysia";
import { db } from "../db";
import { getCartSummary, getSessionId } from "./cart";
import type { Order, OrderItem } from "../types";

interface OrderRow {
  id: number;
  order_number: string;
  session_id: string;
  customer_name: string;
  customer_email: string;
  shipping_address: string;
  shipping_city: string;
  shipping_postal_code: string;
  shipping_country: string;
  status: "confirmed" | "processing" | "shipped" | "delivered";
  subtotal_cents: number;
  shipping_cents: number;
  tax_cents: number;
  total_cents: number;
  created_at: string;
}

interface OrderItemRow {
  id: number;
  order_id: number;
  product_id: number;
  product_name: string;
  product_image_url: string;
  unit_price_cents: number;
  quantity: number;
  line_total_cents: number;
}

function mapOrder(row: OrderRow, items: OrderItemRow[]): Order {
  const mappedItems: OrderItem[] = items.map((item) => ({
    id: item.id,
    orderId: item.order_id,
    productId: item.product_id,
    productName: item.product_name,
    productImageUrl: item.product_image_url,
    unitPriceCents: item.unit_price_cents,
    quantity: item.quantity,
    lineTotalCents: item.line_total_cents,
  }));

  return {
    id: row.id,
    orderNumber: row.order_number,
    sessionId: row.session_id,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    shippingAddress: row.shipping_address,
    shippingCity: row.shipping_city,
    shippingPostalCode: row.shipping_postal_code,
    shippingCountry: row.shipping_country,
    status: row.status,
    subtotalCents: row.subtotal_cents,
    shippingCents: row.shipping_cents,
    taxCents: row.tax_cents,
    totalCents: row.total_cents,
    createdAt: row.created_at,
    items: mappedItems,
  };
}

function fetchOrderItems(orderId: number): OrderItemRow[] {
  return db
    .query("SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC")
    .all(orderId) as OrderItemRow[];
}

export const ordersRoutes = new Elysia({ prefix: "/api/orders" })
  .get("/", ({ headers }) => {
    const sessionId = getSessionId(headers);
    const rows = db
      .query(
        "SELECT * FROM orders WHERE session_id = ? ORDER BY id DESC"
      )
      .all(sessionId) as OrderRow[];

    const orders = rows.map((row) => mapOrder(row, fetchOrderItems(row.id)));
    return { orders };
  })
  .get("/:id", ({ headers, params, set }) => {
    const sessionId = getSessionId(headers);
    const orderId = Number(params.id);

    const row = db
      .query("SELECT * FROM orders WHERE id = ? AND session_id = ?")
      .get(orderId, sessionId) as OrderRow | null;

    if (!row) {
      set.status = 404;
      return { error: "Order not found" };
    }

    return { order: mapOrder(row, fetchOrderItems(row.id)) };
  })
  .post(
    "/",
    ({ headers, body, set }) => {
      const sessionId = getSessionId(headers);
      const cart = getCartSummary(sessionId);

      if (cart.items.length === 0) {
        set.status = 400;
        return { error: "Your cart is empty" };
      }

      try {
        const orderId = db.transaction(() => {
          for (const item of cart.items) {
            const product = db
              .query("SELECT stock FROM products WHERE id = ?")
              .get(item.productId) as { stock: number } | null;

            if (!product || product.stock < item.quantity) {
              throw new Error(`Insufficient stock for ${item.productName}`);
            }
          }

          const orderNumber = `ATL-${Date.now().toString(36).toUpperCase()}-${Math.floor(
            100 + Math.random() * 900
          )}`;

          const insertOrder = db
            .query(
              `
              INSERT INTO orders (
                order_number, session_id, customer_name, customer_email,
                shipping_address, shipping_city, shipping_postal_code, shipping_country,
                status, subtotal_cents, shipping_cents, tax_cents, total_cents
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?, ?, ?)
            `
            )
            .run(
              orderNumber,
              sessionId,
              body.customerName.trim(),
              body.customerEmail.trim(),
              body.shippingAddress.trim(),
              body.shippingCity.trim(),
              body.shippingPostalCode.trim(),
              body.shippingCountry.trim(),
              cart.subtotalCents,
              cart.shippingCents,
              cart.taxCents,
              cart.totalCents
            );

          const newOrderId = Number(insertOrder.lastInsertRowid);

          const insertItem = db.prepare(`
            INSERT INTO order_items (
              order_id, product_id, product_name, product_image_url,
              unit_price_cents, quantity, line_total_cents
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
          `);

          const decrementStock = db.prepare(
            "UPDATE products SET stock = stock - ? WHERE id = ?"
          );

          for (const item of cart.items) {
            insertItem.run(
              newOrderId,
              item.productId,
              item.productName,
              item.productImageUrl,
              item.unitPriceCents,
              item.quantity,
              item.lineTotalCents
            );
            decrementStock.run(item.quantity, item.productId);
          }

          db.query("DELETE FROM cart_items WHERE session_id = ?").run(sessionId);

          return newOrderId;
        })();

        const row = db
          .query("SELECT * FROM orders WHERE id = ?")
          .get(orderId) as OrderRow;

        set.status = 201;
        return { order: mapOrder(row, fetchOrderItems(orderId)) };
      } catch (err) {
        set.status = 409;
        return {
          error: err instanceof Error ? err.message : "Could not place order",
        };
      }
    },
    {
      body: t.Object({
        customerName: t.String({ minLength: 2, maxLength: 120 }),
        customerEmail: t.String({ format: "email" }),
        shippingAddress: t.String({ minLength: 5, maxLength: 200 }),
        shippingCity: t.String({ minLength: 2, maxLength: 100 }),
        shippingPostalCode: t.String({ minLength: 3, maxLength: 24 }),
        shippingCountry: t.String({ minLength: 2, maxLength: 80 }),
      }),
    }
  );
