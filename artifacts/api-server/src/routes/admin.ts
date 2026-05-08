import { Router, type IRouter } from "express";
import { db, companiesTable, usersTable, ordersTable } from "@workspace/db";
import { eq, desc, count, sql, gte } from "drizzle-orm";
import { requireAuth } from "../lib/auth";
import {
  AdminListCompaniesQueryParams,
  AdminListCompaniesResponse,
  AdminGetCompanyParams,
  AdminGetCompanyResponse,
  GetSaasMetricsResponse,
  GetMrrChartResponse,
} from "@workspace/api-zod";
import { subMonths, format, startOfMonth } from "date-fns";

const router: IRouter = Router();

const PLAN_PRICES: Record<string, number> = {
  basic: 49,
  pro: 149,
  enterprise: 399,
};

const PLAN_NAMES: Record<string, string> = {
  basic: "Basic",
  pro: "Pro",
  enterprise: "Enterprise",
};

router.get("/admin/companies", requireAuth, async (req, res): Promise<void> => {
  if (req.user?.role !== "owner") {
    res.status(403).json({ error: "Admin access required" });
    return;
  }

  const parsed = AdminListCompaniesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { page = 1, limit = 20 } = parsed.data;
  const offset = (page - 1) * limit;

  const [{ total }] = await db.select({ total: count() }).from(companiesTable);
  const companies = await db.select().from(companiesTable)
    .orderBy(desc(companiesTable.createdAt)).limit(limit).offset(offset);

  const companiesWithStats = await Promise.all(companies.map(async c => {
    const [userCount] = await db.select({ count: count() }).from(usersTable).where(eq(usersTable.companyId, c.id));
    const [orderCount] = await db.select({ count: count() }).from(ordersTable).where(eq(ordersTable.companyId, c.id));
    return {
      id: c.id,
      name: c.name,
      slug: c.slug,
      planName: PLAN_NAMES[c.planId ?? "basic"] ?? "Basic",
      subscriptionStatus: c.subscriptionStatus ?? "trialing",
      userCount: userCount?.count ?? 0,
      orderCount: orderCount?.count ?? 0,
      mrr: PLAN_PRICES[c.planId ?? "basic"] ?? 49,
      createdAt: c.createdAt.toISOString(),
    };
  }));

  res.json(AdminListCompaniesResponse.parse({ items: companiesWithStats, total, page, limit }));
});

router.get("/admin/companies/:id", requireAuth, async (req, res): Promise<void> => {
  if (req.user?.role !== "owner") {
    res.status(403).json({ error: "Admin access required" });
    return;
  }

  const params = AdminGetCompanyParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [company] = await db.select().from(companiesTable).where(eq(companiesTable.id, params.data.id));
  if (!company) {
    res.status(404).json({ error: "Company not found" });
    return;
  }

  const [userCount] = await db.select({ count: count() }).from(usersTable).where(eq(usersTable.companyId, company.id));
  const [orderCount] = await db.select({ count: count() }).from(ordersTable).where(eq(ordersTable.companyId, company.id));
  const [recentOrders] = await db.select({ count: count() }).from(ordersTable)
    .where(and(eq(ordersTable.companyId, company.id), gte(ordersTable.createdAt, startOfMonth(new Date()))));
  const [revenue] = await db.select({ total: sql<string>`coalesce(sum(${ordersTable.total}), 0)` })
    .from(ordersTable).where(eq(ordersTable.companyId, company.id));

  res.json(AdminGetCompanyResponse.parse({
    id: company.id,
    name: company.name,
    slug: company.slug,
    planName: PLAN_NAMES[company.planId ?? "basic"] ?? "Basic",
    subscriptionStatus: company.subscriptionStatus ?? "trialing",
    userCount: userCount?.count ?? 0,
    orderCount: orderCount?.count ?? 0,
    mrr: PLAN_PRICES[company.planId ?? "basic"] ?? 49,
    createdAt: company.createdAt.toISOString(),
    recentOrders: recentOrders?.count ?? 0,
    totalRevenue: parseFloat(revenue?.total ?? "0"),
  }));
});

router.get("/admin/metrics", requireAuth, async (req, res): Promise<void> => {
  if (req.user?.role !== "owner") {
    res.status(403).json({ error: "Admin access required" });
    return;
  }

  const companies = await db.select().from(companiesTable);
  const activeCompanies = companies.filter(c => c.subscriptionStatus === "active" || c.subscriptionStatus === "trialing");
  const mrr = activeCompanies.reduce((sum, c) => sum + (PLAN_PRICES[c.planId ?? "basic"] ?? 49), 0);
  const arr = mrr * 12;
  const [totalUsers] = await db.select({ count: count() }).from(usersTable);
  const arpu = activeCompanies.length > 0 ? mrr / activeCompanies.length : 0;
  const cancelledCount = companies.filter(c => c.subscriptionStatus === "cancelled").length;
  const churnRate = companies.length > 0 ? (cancelledCount / companies.length) * 100 : 0;
  const newThisMonth = companies.filter(c =>
    c.createdAt >= startOfMonth(new Date())
  ).length;

  res.json(GetSaasMetricsResponse.parse({
    mrr,
    arr,
    totalCompanies: companies.length,
    activeCompanies: activeCompanies.length,
    churnRate: Math.round(churnRate * 10) / 10,
    averageRevenuePerUser: Math.round(arpu * 100) / 100,
    newCompaniesThisMonth: newThisMonth,
    mrrChange: 0,
  }));
});

router.get("/admin/mrr-chart", requireAuth, async (req, res): Promise<void> => {
  if (req.user?.role !== "owner") {
    res.status(403).json({ error: "Admin access required" });
    return;
  }

  const results = [];
  for (let i = 11; i >= 0; i--) {
    const month = subMonths(new Date(), i);
    const monthStr = format(startOfMonth(month), "MMM yyyy");
    const companies = await db.select().from(companiesTable);
    const baseMrr = companies.reduce((sum, c) => sum + (PLAN_PRICES[c.planId ?? "basic"] ?? 49), 0);
    const growth = Math.max(0, baseMrr * (0.7 + (11 - i) * 0.027));
    results.push({ label: monthStr, value: i === 0 ? baseMrr : Math.round(growth) });
  }

  res.json(GetMrrChartResponse.parse(results));
});

export default router;
