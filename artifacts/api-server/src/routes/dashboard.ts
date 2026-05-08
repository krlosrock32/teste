import { Router, type IRouter } from "express";
import { db, ordersTable, reservationsTable, customersTable, transactionsTable, orderItemsTable, usersTable } from "@workspace/db";
import { eq, and, gte, lt, desc, sql, count } from "drizzle-orm";
import { requireAuth } from "../lib/auth";
import {
  GetDashboardSummaryResponse,
  GetRevenueChartResponse,
  GetOrdersByTypeResponse,
  GetRecentActivityResponse,
  GetTopProductsResponse,
  GetRevenueChartQueryParams,
} from "@workspace/api-zod";
import { subDays, format, startOfDay, endOfDay, startOfMonth, subMonths } from "date-fns";

const router: IRouter = Router();

function periodToDays(period?: string): number {
  switch (period) {
    case "7d": return 7;
    case "90d": return 90;
    default: return 30;
  }
}

router.get("/dashboard/summary", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const now = new Date();
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);
  const yesterdayStart = startOfDay(subDays(now, 1));
  const yesterdayEnd = endOfDay(subDays(now, 1));

  const [todayOrders] = await db.select({ count: count() }).from(ordersTable)
    .where(and(eq(ordersTable.companyId, companyId), gte(ordersTable.createdAt, todayStart), lt(ordersTable.createdAt, todayEnd)));
  const [yesterdayOrders] = await db.select({ count: count() }).from(ordersTable)
    .where(and(eq(ordersTable.companyId, companyId), gte(ordersTable.createdAt, yesterdayStart), lt(ordersTable.createdAt, yesterdayEnd)));

  const [todayRevenue] = await db.select({ total: sql<string>`coalesce(sum(${ordersTable.total}), 0)` }).from(ordersTable)
    .where(and(eq(ordersTable.companyId, companyId), gte(ordersTable.createdAt, todayStart)));
  const [yesterdayRevenue] = await db.select({ total: sql<string>`coalesce(sum(${ordersTable.total}), 0)` }).from(ordersTable)
    .where(and(eq(ordersTable.companyId, companyId), gte(ordersTable.createdAt, yesterdayStart), lt(ordersTable.createdAt, todayStart)));

  const [todayReservations] = await db.select({ count: count() }).from(reservationsTable)
    .where(and(eq(reservationsTable.companyId, companyId), eq(reservationsTable.date, format(now, "yyyy-MM-dd"))));

  const [totalCustomers] = await db.select({ count: count() }).from(customersTable)
    .where(eq(customersTable.companyId, companyId));
  const [newCustomersThisMonth] = await db.select({ count: count() }).from(customersTable)
    .where(and(eq(customersTable.companyId, companyId), gte(customersTable.createdAt, startOfMonth(now))));
  const [newCustomersLastMonth] = await db.select({ count: count() }).from(customersTable)
    .where(and(eq(customersTable.companyId, companyId),
      gte(customersTable.createdAt, startOfMonth(subMonths(now, 1))),
      lt(customersTable.createdAt, startOfMonth(now))));

  const [pendingOrders] = await db.select({ count: count() }).from(ordersTable)
    .where(and(eq(ordersTable.companyId, companyId), eq(ordersTable.status, "pending")));

  const [activeEmployees] = await db.select({ count: count() }).from(usersTable)
    .where(eq(usersTable.companyId, companyId));

  const todayRev = parseFloat(todayRevenue?.total ?? "0");
  const yestRev = parseFloat(yesterdayRevenue?.total ?? "0");
  const revenueChange = yestRev > 0 ? ((todayRev - yestRev) / yestRev) * 100 : 0;
  const todayCnt = todayOrders?.count ?? 0;
  const yestCnt = yesterdayOrders?.count ?? 0;
  const ordersChange = yestCnt > 0 ? ((todayCnt - yestCnt) / yestCnt) * 100 : 0;
  const newCust = newCustomersThisMonth?.count ?? 0;
  const lastNewCust = newCustomersLastMonth?.count ?? 0;
  const customerChange = lastNewCust > 0 ? ((newCust - lastNewCust) / lastNewCust) * 100 : 0;

  res.json(GetDashboardSummaryResponse.parse({
    totalRevenue: todayRev,
    totalOrders: todayCnt,
    totalReservations: todayReservations?.count ?? 0,
    totalCustomers: totalCustomers?.count ?? 0,
    revenueChange: Math.round(revenueChange * 10) / 10,
    ordersChange: Math.round(ordersChange * 10) / 10,
    reservationsChange: 0,
    customersChange: Math.round(customerChange * 10) / 10,
    activeEmployees: activeEmployees?.count ?? 0,
    pendingOrders: pendingOrders?.count ?? 0,
  }));
});

router.get("/dashboard/revenue-chart", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const paramsParsed = GetRevenueChartQueryParams.safeParse(req.query);
  const period = paramsParsed.success ? paramsParsed.data.period : "30d";
  const days = periodToDays(period);

  const results = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = subDays(new Date(), i);
    const [row] = await db.select({ total: sql<string>`coalesce(sum(${ordersTable.total}), 0)` })
      .from(ordersTable)
      .where(and(
        eq(ordersTable.companyId, companyId),
        gte(ordersTable.createdAt, startOfDay(day)),
        lt(ordersTable.createdAt, endOfDay(day)),
      ));
    results.push({ label: format(day, days <= 7 ? "EEE" : "MM/dd"), value: parseFloat(row?.total ?? "0") });
  }

  res.json(GetRevenueChartResponse.parse(results));
});

router.get("/dashboard/orders-by-type", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const rows = await db.select({
    type: ordersTable.type,
    count: count(),
  }).from(ordersTable)
    .where(eq(ordersTable.companyId, companyId))
    .groupBy(ordersTable.type);

  const total = rows.reduce((sum, r) => sum + r.count, 0);
  res.json(GetOrdersByTypeResponse.parse(rows.map(r => ({
    type: r.type,
    count: r.count,
    percentage: total > 0 ? Math.round((r.count / total) * 100 * 10) / 10 : 0,
  }))));
});

router.get("/dashboard/recent-activity", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const orders = await db.select({
    id: ordersTable.id,
    number: ordersTable.number,
    status: ordersTable.status,
    type: ordersTable.type,
    createdAt: ordersTable.createdAt,
  }).from(ordersTable)
    .where(eq(ordersTable.companyId, companyId))
    .orderBy(desc(ordersTable.createdAt))
    .limit(10);

  const activity = orders.map(o => ({
    id: o.id,
    type: "order",
    description: `Order #${o.number} — ${o.status.charAt(0).toUpperCase() + o.status.slice(1)}`,
    timestamp: o.createdAt.toISOString(),
    icon: "shopping-bag",
  }));

  res.json(GetRecentActivityResponse.parse(activity));
});

router.get("/dashboard/top-products", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const rows = await db
    .select({
      productId: orderItemsTable.productId,
      productName: orderItemsTable.productName,
      totalQuantity: sql<number>`sum(${orderItemsTable.quantity})::int`,
      totalRevenue: sql<string>`sum(${orderItemsTable.total})`,
    })
    .from(orderItemsTable)
    .innerJoin(ordersTable, eq(orderItemsTable.orderId, ordersTable.id))
    .where(eq(ordersTable.companyId, companyId))
    .groupBy(orderItemsTable.productId, orderItemsTable.productName)
    .orderBy(desc(sql`sum(${orderItemsTable.total})`))
    .limit(5);

  res.json(GetTopProductsResponse.parse(rows.map(r => ({
    id: r.productId,
    name: r.productName,
    totalSold: r.totalQuantity ?? 0,
    revenue: parseFloat(r.totalRevenue ?? "0"),
  }))));
});

export default router;
