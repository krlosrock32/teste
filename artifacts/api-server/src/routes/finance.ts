import { Router, type IRouter } from "express";
import { db, transactionsTable } from "@workspace/db";
import { eq, and, gte, lte, desc, count, sql } from "drizzle-orm";
import { requireAuth } from "../lib/auth";
import {
  ListTransactionsQueryParams,
  ListTransactionsResponse,
  CreateTransactionBody,
  GetFinanceSummaryQueryParams,
  GetFinanceSummaryResponse,
  GetCashflowQueryParams,
  GetCashflowResponse,
} from "@workspace/api-zod";
import { subDays, format } from "date-fns";

const router: IRouter = Router();

function periodToDays(period?: string): number {
  switch (period) {
    case "7d": return 7;
    case "90d": return 90;
    case "365d": return 365;
    default: return 30;
  }
}

function getDateRange(period?: string): { startDate: string; endDate: string } {
  const days = periodToDays(period);
  const end = new Date();
  const start = subDays(end, days);
  return { startDate: format(start, "yyyy-MM-dd"), endDate: format(end, "yyyy-MM-dd") };
}

router.get("/finance/transactions", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const parsed = ListTransactionsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { page = 1, limit = 20, type, startDate, endDate } = parsed.data;
  const offset = (page - 1) * limit;
  const conditions = [eq(transactionsTable.companyId, companyId)];
  if (type) conditions.push(eq(transactionsTable.type, type));
  if (startDate) conditions.push(gte(transactionsTable.date, startDate));
  if (endDate) conditions.push(lte(transactionsTable.date, endDate));

  const where = and(...conditions);
  const [{ total }] = await db.select({ total: count() }).from(transactionsTable).where(where);
  const transactions = await db.select().from(transactionsTable).where(where)
    .orderBy(desc(transactionsTable.date)).limit(limit).offset(offset);

  res.json(ListTransactionsResponse.parse({
    items: transactions.map(t => ({ ...t, amount: parseFloat(t.amount), createdAt: t.createdAt.toISOString() })),
    total,
    page,
    limit,
  }));
});

router.post("/finance/transactions", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const parsed = CreateTransactionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [transaction] = await db.insert(transactionsTable).values({
    companyId,
    ...parsed.data,
    amount: parsed.data.amount.toString(),
  }).returning();

  res.status(201).json({ ...transaction, amount: parseFloat(transaction.amount), createdAt: transaction.createdAt.toISOString() });
});

router.get("/finance/summary", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const parsed = GetFinanceSummaryQueryParams.safeParse(req.query);
  const { startDate, endDate } = getDateRange(parsed.success ? parsed.data.period : undefined);
  const prevEndDate = startDate;
  const prevStartDate = format(subDays(new Date(startDate), periodToDays(parsed.success ? parsed.data.period : undefined)), "yyyy-MM-dd");

  const getTotal = async (type: string, from: string, to: string) => {
    const [row] = await db.select({ total: sql<string>`coalesce(sum(${transactionsTable.amount}), 0)` })
      .from(transactionsTable).where(and(
        eq(transactionsTable.companyId, companyId),
        eq(transactionsTable.type, type),
        gte(transactionsTable.date, from),
        lte(transactionsTable.date, to),
      ));
    return parseFloat(row?.total ?? "0");
  };

  const [revenue, expenses, prevRevenue, prevExpenses] = await Promise.all([
    getTotal("income", startDate, endDate),
    getTotal("expense", startDate, endDate),
    getTotal("income", prevStartDate, prevEndDate),
    getTotal("expense", prevStartDate, prevEndDate),
  ]);

  const netProfit = revenue - expenses;
  const profitMargin = revenue > 0 ? (netProfit / revenue) * 100 : 0;
  const revenueChange = prevRevenue > 0 ? ((revenue - prevRevenue) / prevRevenue) * 100 : 0;
  const expensesChange = prevExpenses > 0 ? ((expenses - prevExpenses) / prevExpenses) * 100 : 0;

  res.json(GetFinanceSummaryResponse.parse({
    totalRevenue: revenue,
    totalExpenses: expenses,
    netProfit,
    revenueChange: Math.round(revenueChange * 10) / 10,
    expensesChange: Math.round(expensesChange * 10) / 10,
    profitMargin: Math.round(profitMargin * 10) / 10,
  }));
});

router.get("/finance/cashflow", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const parsed = GetCashflowQueryParams.safeParse(req.query);
  const days = periodToDays(parsed.success ? parsed.data.period : undefined);

  const results = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = subDays(new Date(), i);
    const dayStr = format(day, "yyyy-MM-dd");

    const [incomeRow] = await db.select({ total: sql<string>`coalesce(sum(${transactionsTable.amount}), 0)` })
      .from(transactionsTable).where(and(
        eq(transactionsTable.companyId, companyId),
        eq(transactionsTable.type, "income"),
        eq(transactionsTable.date, dayStr),
      ));
    const [expenseRow] = await db.select({ total: sql<string>`coalesce(sum(${transactionsTable.amount}), 0)` })
      .from(transactionsTable).where(and(
        eq(transactionsTable.companyId, companyId),
        eq(transactionsTable.type, "expense"),
        eq(transactionsTable.date, dayStr),
      ));

    const income = parseFloat(incomeRow?.total ?? "0");
    const expenses = parseFloat(expenseRow?.total ?? "0");
    results.push({
      label: format(day, days <= 7 ? "EEE" : "MM/dd"),
      income,
      expenses,
      net: income - expenses,
    });
  }

  res.json(GetCashflowResponse.parse(results));
});

export default router;
