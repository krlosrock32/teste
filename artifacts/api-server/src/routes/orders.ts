import { Router, type IRouter } from "express";
import { db, ordersTable, orderItemsTable, productsTable } from "@workspace/db";
import { eq, and, desc, count } from "drizzle-orm";
import { requireAuth } from "../lib/auth";
import {
  ListOrdersQueryParams,
  ListOrdersResponse,
  CreateOrderBody,
  GetOrderParams,
  GetOrderResponse,
  UpdateOrderParams,
  UpdateOrderBody,
  UpdateOrderResponse,
  CancelOrderParams,
  UpdateOrderStatusParams,
  UpdateOrderStatusBody,
  UpdateOrderStatusResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

function formatOrder(order: typeof ordersTable.$inferSelect, items: typeof orderItemsTable.$inferSelect[]) {
  return {
    ...order,
    subtotal: parseFloat(order.subtotal),
    tax: parseFloat(order.tax),
    total: parseFloat(order.total),
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    items: items.map(i => ({
      ...i,
      unitPrice: parseFloat(i.unitPrice),
      total: parseFloat(i.total),
    })),
  };
}

async function getOrderWithItems(orderId: string) {
  const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, orderId));
  if (!order) return null;
  const items = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, orderId));
  return formatOrder(order, items);
}

router.get("/orders", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const parsed = ListOrdersQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { page = 1, limit = 20, status, type } = parsed.data;
  const offset = (page - 1) * limit;
  const conditions = [eq(ordersTable.companyId, companyId)];
  if (status) conditions.push(eq(ordersTable.status, status));
  if (type) conditions.push(eq(ordersTable.type, type));

  const where = and(...conditions);
  const [{ total }] = await db.select({ total: count() }).from(ordersTable).where(where);
  const orders = await db.select().from(ordersTable).where(where)
    .orderBy(desc(ordersTable.createdAt)).limit(limit).offset(offset);

  res.json(ListOrdersResponse.parse({
    items: orders.map(o => formatOrder(o, [])),
    total,
    page,
    limit,
  }));
});

router.post("/orders", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const parsed = CreateOrderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { items, ...orderData } = parsed.data;
  const [lastOrder] = await db.select({ number: ordersTable.number }).from(ordersTable)
    .where(eq(ordersTable.companyId, companyId)).orderBy(desc(ordersTable.number)).limit(1);
  const nextNumber = (lastOrder?.number ?? 0) + 1;

  const productIds = items.map(i => i.productId);
  const products = await db.select().from(productsTable)
    .where(and(eq(productsTable.companyId, companyId)));
  const productMap = new Map(products.map(p => [p.id, p]));

  const enrichedItems = items.map(i => {
    const product = productMap.get(i.productId);
    const unitPrice = parseFloat(product?.price ?? "0");
    return {
      productId: i.productId,
      productName: product?.name ?? "Unknown",
      quantity: i.quantity,
      unitPrice,
      total: unitPrice * i.quantity,
      notes: i.notes,
    };
  });

  const subtotal = enrichedItems.reduce((sum, i) => sum + i.total, 0);
  const tax = subtotal * 0.1;
  const total = subtotal + tax;

  const [order] = await db.insert(ordersTable).values({
    companyId,
    number: nextNumber,
    subtotal: subtotal.toFixed(2),
    tax: tax.toFixed(2),
    total: total.toFixed(2),
    type: orderData.type,
    customerId: orderData.customerId,
    tableNumber: orderData.tableNumber,
    deliveryAddress: orderData.deliveryAddress,
    notes: orderData.notes,
  }).returning();

  await db.insert(orderItemsTable).values(enrichedItems.map(i => ({
    orderId: order.id,
    productId: i.productId,
    productName: i.productName,
    quantity: i.quantity,
    unitPrice: i.unitPrice.toFixed(2),
    total: i.total.toFixed(2),
    notes: i.notes,
  })));

  const full = await getOrderWithItems(order.id);
  res.status(201).json(GetOrderResponse.parse(full));
});

router.get("/orders/:id", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = GetOrderParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const full = await getOrderWithItems(params.data.id);
  if (!full || full.companyId !== companyId) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  res.json(GetOrderResponse.parse(full));
});

router.patch("/orders/:id", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = UpdateOrderParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdateOrderBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [order] = await db.update(ordersTable).set(body.data).where(
    and(eq(ordersTable.id, params.data.id), eq(ordersTable.companyId, companyId))
  ).returning();

  if (!order) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  res.json(UpdateOrderResponse.parse(formatOrder(order, [])));
});

router.delete("/orders/:id", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = CancelOrderParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [order] = await db.update(ordersTable).set({ status: "cancelled" }).where(
    and(eq(ordersTable.id, params.data.id), eq(ordersTable.companyId, companyId))
  ).returning();

  if (!order) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  res.sendStatus(204);
});

router.patch("/orders/:id/status", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = UpdateOrderStatusParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdateOrderStatusBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [order] = await db.update(ordersTable).set({ status: body.data.status }).where(
    and(eq(ordersTable.id, params.data.id), eq(ordersTable.companyId, companyId))
  ).returning();

  if (!order) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  res.json(UpdateOrderStatusResponse.parse(formatOrder(order, [])));
});

export default router;
