import { Router, type IRouter } from "express";
import { requireAuth } from "../lib/auth";
import { db, companiesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  ListPlansResponse,
  GetSubscriptionResponse,
  ListInvoicesResponse,
} from "@workspace/api-zod";
import { subDays } from "date-fns";

const router: IRouter = Router();

const PLANS = [
  {
    id: "basic",
    name: "Basic",
    description: "Perfect for small restaurants just getting started",
    monthlyPrice: 49,
    annualPrice: 470,
    maxUsers: 3,
    features: ["Up to 3 users", "500 orders/month", "Basic analytics", "Menu management", "Order tracking", "Email support"],
    highlighted: false,
  },
  {
    id: "pro",
    name: "Pro",
    description: "For growing restaurants that need more power",
    monthlyPrice: 149,
    annualPrice: 1430,
    maxUsers: 15,
    features: ["Up to 15 users", "Unlimited orders", "Advanced analytics", "All modules", "Priority support", "Reservations", "Finance tracking", "Team management"],
    highlighted: true,
  },
  {
    id: "enterprise",
    name: "Enterprise",
    description: "For restaurant groups and enterprise operations",
    monthlyPrice: 399,
    annualPrice: 3830,
    maxUsers: -1,
    features: ["Unlimited users", "Unlimited orders", "Enterprise analytics", "Multi-location", "24/7 priority support", "Custom integrations", "Dedicated account manager", "SLA guarantee"],
    highlighted: false,
  },
];

const PLAN_NAMES: Record<string, string> = { basic: "Basic", pro: "Pro", enterprise: "Enterprise" };

router.get("/billing/plans", async (_req, res): Promise<void> => {
  res.json(ListPlansResponse.parse(PLANS));
});

router.get("/billing/subscription", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const [company] = await db.select().from(companiesTable).where(eq(companiesTable.id, companyId));

  if (!company) {
    res.status(404).json({ error: "Company not found" });
    return;
  }

  const plan = PLANS.find(p => p.id === company.planId) ?? PLANS[0];
  const now = new Date();
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  res.json(GetSubscriptionResponse.parse({
    id: company.id,
    planId: company.planId ?? "basic",
    planName: PLAN_NAMES[company.planId ?? "basic"] ?? "Basic",
    status: company.subscriptionStatus ?? "trialing",
    billingPeriod: "monthly",
    currentPeriodStart: monthStart.toISOString(),
    currentPeriodEnd: nextMonth.toISOString(),
    cancelAtPeriodEnd: company.subscriptionStatus === "cancelled",
  }));
});

router.post("/billing/checkout", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const { planId } = req.body;

  const plan = PLANS.find(p => p.id === planId);
  if (!plan) {
    res.status(400).json({ error: "Invalid plan" });
    return;
  }

  await db.update(companiesTable).set({ planId, subscriptionStatus: "active" })
    .where(eq(companiesTable.id, companyId));

  res.json({ url: `/subscription?upgraded=true&plan=${planId}` });
});

router.delete("/billing/subscription", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  await db.update(companiesTable).set({ subscriptionStatus: "cancelled" })
    .where(eq(companiesTable.id, companyId));
  res.sendStatus(204);
});

router.get("/billing/invoices", requireAuth, async (_req, res): Promise<void> => {
  res.json(ListInvoicesResponse.parse([]));
});

export default router;
