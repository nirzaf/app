import { Elysia } from "elysia";
import { cors } from "@elysiajs/cors";
import { initDatabase } from "./db";
import { productsRoutes } from "./routes/products";
import { cartRoutes } from "./routes/cart";
import { ordersRoutes } from "./routes/orders";

initDatabase();

const app = new Elysia()
  .use(
    cors({
      origin: true,
      allowedHeaders: ["Content-Type", "x-session-id"],
      methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    })
  )
  .get("/", () => ({
    name: "Atelier E-Commerce API",
    version: "1.0.0",
    endpoints: [
      "/api/health",
      "/api/categories",
      "/api/products",
      "/api/cart",
      "/api/orders",
    ],
  }))
  .get("/api/health", () => ({
    status: "ok",
    timestamp: new Date().toISOString(),
  }))
  .use(productsRoutes)
  .use(cartRoutes)
  .use(ordersRoutes)
  .listen(Number(process.env.PORT) || 3000);

console.log(
  `🦊 Atelier Elysia API running at http://${app.server?.hostname}:${app.server?.port}`
);
