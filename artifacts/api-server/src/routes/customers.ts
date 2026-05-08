import { Router, type IRouter } from "express";
import { db, customersTable, ordersTable } from "@workspace/db";
import { eq, and, count, sql, desc, ilike } from "drizzle-orm";
import { requireAuth } from "../lib/auth";
import {
  ListCustomersQueryParams,
  ListCustomersResponse,
  CreateCustomerBody,
  GetCustomerParams,
  GetCustomerResponse,
  UpdateCustomerParams,
  UpdateCustomerBody,
  UpdateCustomerResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

async function getCustomerStats(customerId: string) {
  const [orders] = await db.select({
    totalOrders: count(),
    totalSpent: sql<string>`coalesce(sum(${ordersTable.total}), 0)`,
    lastOrderAt: sql<Date | null>`max(${ordersTable.createdAt})`,
  }).from(ordersTable).where(eq(ordersTable.customerId, customerId));
  return {
    totalOrders: orders?.totalOrders ?? 0,
    totalSpent: parseFloat(orders?.totalSpent ?? "0"),
    lastOrderAt: orders?.lastOrderAt?.toISOString() ?? null,
  };
}

router.get("/customers", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const parsed = ListCustomersQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { page = 1, limit = 20, search } = parsed.data;
  const offset = (page - 1) * limit;
  const conditions = [eq(customersTable.companyId, companyId)];
  if (search) conditions.push(ilike(customersTable.name, `%${search}%`));

  const where = and(...conditions);
  const [{ total }] = await db.select({ total: count() }).from(customersTable).where(where);
  const customers = await db.select().from(customersTable).where(where)
    .orderBy(customersTable.name).limit(limit).offset(offset);

  const customersWithStats = await Promise.all(customers.map(async c => ({
    ...c,
    createdAt: c.createdAt.toISOString(),
    ...(await getCustomerStats(c.id)),
  })));

  res.json(ListCustomersResponse.parse({ items: customersWithStats, total, page, limit }));
});

router.post("/customers", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const parsed = CreateCustomerBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [customer] = await db.insert(customersTable).values({ companyId, ...parsed.data }).returning();
  res.status(201).json(GetCustomerResponse.parse({ ...customer, totalOrders: 0, totalSpent: 0, lastOrderAt: null, createdAt: customer.createdAt.toISOString() }));
});

router.get("/customers/:id", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = GetCustomerParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [customer] = await db.select().from(customersTable)
    .where(and(eq(customersTable.id, params.data.id), eq(customersTable.companyId, companyId)));

  if (!customer) {
    res.status(404).json({ error: "Customer not found" });
    return;
  }

  const stats = await getCustomerStats(customer.id);
  const recentOrders = await db.select().from(ordersTable)
    .where(eq(ordersTable.customerId, customer.id))
    .orderBy(desc(ordersTable.createdAt))
    .limit(5);

  res.json(GetCustomerResponse.parse({
    ...customer,
    ...stats,
    createdAt: customer.createdAt.toISOString(),
    recentOrders: recentOrders.map(o => ({
      ...o,
      subtotal: parseFloat(o.subtotal),
      tax: parseFloat(o.tax),
      total: parseFloat(o.total),
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
      items: [],
    })),
  }));
});

router.patch("/customers/:id", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = UpdateCustomerParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdateCustomerBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [customer] = await db.update(customersTable).set(body.data)
    .where(and(eq(customersTable.id, params.data.id), eq(customersTable.companyId, companyId)))
    .returning();

  if (!customer) {
    res.status(404).json({ error: "Customer not found" });
    return;
  }

  const stats = await getCustomerStats(customer.id);
  res.json(UpdateCustomerResponse.parse({ ...customer, ...stats, createdAt: customer.createdAt.toISOString() }));
});

export default router;
