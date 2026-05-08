import { Router, type IRouter } from "express";
import { requireAuth } from "../lib/auth";
import { db, companiesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  ListPlansResponse,
  GetSubscriptionResponse,
  ListInvoicesResponse,
  CreateCheckoutBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

const ABACATE_API_KEY = process.env.ABACATE_API_KEY ?? "";
const ABACATE_BASE = "https://api.abacatepay.com/v1";

const PLANS = [
  {
    id: "basic",
    name: "Basic",
    description: "Perfeito para restaurantes pequenos",
    monthlyPrice: 49,
    annualPrice: 470,
    maxUsers: 3,
    features: ["Até 3 usuários", "500 pedidos/mês", "Analytics básico", "Cardápio digital", "Rastreio de pedidos", "Suporte por email"],
    highlighted: false,
  },
  {
    id: "pro",
    name: "Pro",
    description: "Para restaurantes em crescimento",
    monthlyPrice: 149,
    annualPrice: 1430,
    maxUsers: 15,
    features: ["Até 15 usuários", "Pedidos ilimitados", "Analytics avançado", "Todos os módulos", "Suporte prioritário", "Reservas", "Financeiro", "Gestão de equipe"],
    highlighted: true,
  },
  {
    id: "enterprise",
    name: "Enterprise",
    description: "Para redes e operações enterprise",
    monthlyPrice: 399,
    annualPrice: 3830,
    maxUsers: -1,
    features: ["Usuários ilimitados", "Pedidos ilimitados", "Analytics enterprise", "Multi-filial", "Suporte 24/7", "Integrações customizadas", "Gerente dedicado", "SLA garantido"],
    highlighted: false,
  },
];

const PLAN_NAMES: Record<string, string> = { basic: "Basic", pro: "Pro", enterprise: "Enterprise" };

async function abacateFetch(path: string, options: RequestInit = {}) {
  const res = await fetch(`${ABACATE_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${ABACATE_API_KEY}`,
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
  });
  return res.json() as Promise<{ success: boolean; data: unknown; error: string | null }>;
}

router.get("/plans", async (_req, res): Promise<void> => {
  res.json(ListPlansResponse.parse(PLANS));
});

router.get("/subscription", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const [company] = await db.select().from(companiesTable).where(eq(companiesTable.id, companyId));

  if (!company) {
    res.status(404).json({ error: "Company not found" });
    return;
  }

  const now = new Date();
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  res.json(
    GetSubscriptionResponse.parse({
      id: company.id,
      planId: company.planId ?? "basic",
      planName: PLAN_NAMES[company.planId ?? "basic"] ?? "Basic",
      status: company.subscriptionStatus ?? "trialing",
      billingPeriod: "monthly",
      currentPeriodStart: monthStart.toISOString(),
      currentPeriodEnd: nextMonth.toISOString(),
      cancelAtPeriodEnd: company.subscriptionStatus === "cancelled",
    })
  );
});

router.post("/subscription/checkout", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const parsed = CreateCheckoutBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { planId, billingPeriod, cpf, phone, ownerName } = parsed.data;
  const plan = PLANS.find((p) => p.id === planId);
  if (!plan) {
    res.status(400).json({ error: "Invalid plan" });
    return;
  }

  const price =
    billingPeriod === "annual" ? plan.annualPrice * 100 : plan.monthlyPrice * 100;

  const [company] = await db
    .select()
    .from(companiesTable)
    .where(eq(companiesTable.id, companyId));

  if (!company) {
    res.status(404).json({ error: "Company not found" });
    return;
  }

  const domains = (process.env.REPLIT_DOMAINS ?? "").split(",")[0] ?? "localhost";
  const baseUrl = `https://${domains}`;

  const billingPayload = {
    frequency: billingPeriod === "annual" ? "ONE_TIME" : "ONE_TIME",
    methods: ["PIX"],
    products: [
      {
        externalId: `plan-${planId}-${billingPeriod}`,
        name: `RestaurantOS ${plan.name}`,
        description: `Plano ${plan.name} — ${billingPeriod === "annual" ? "anual" : "mensal"}`,
        quantity: 1,
        price,
      },
    ],
    returnUrl: `${baseUrl}/subscription?payment=pending&plan=${planId}`,
    completionUrl: `${baseUrl}/api/subscription/webhook/abacate?company=${companyId}&plan=${planId}`,
    customer: {
      name: ownerName,
      email: company.slug + "@restaurantos.internal",
      cellphone: phone.replace(/\D/g, ""),
      taxId: cpf.replace(/\D/g, ""),
    },
  };

  const result = await abacateFetch("/billing/create", {
    method: "POST",
    body: JSON.stringify(billingPayload),
  });

  if (!result.success || !result.data) {
    res.status(502).json({ error: result.error ?? "Payment gateway error" });
    return;
  }

  const billing = result.data as { url: string; id: string };

  await db
    .update(companiesTable)
    .set({ stripeSubscriptionId: billing.id })
    .where(eq(companiesTable.id, companyId));

  res.json({ url: billing.url });
});

router.get("/subscription/webhook/abacate", async (req, res): Promise<void> => {
  const companyId = req.query.company as string | undefined;
  const planId = req.query.plan as string | undefined;

  if (!companyId || !planId) {
    res.status(400).json({ error: "Missing params" });
    return;
  }

  await db
    .update(companiesTable)
    .set({ planId, subscriptionStatus: "active" })
    .where(eq(companiesTable.id, companyId));

  res.redirect(`/subscription?upgraded=true&plan=${planId}`);
});

router.post("/subscription/cancel", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  await db
    .update(companiesTable)
    .set({ subscriptionStatus: "cancelled" })
    .where(eq(companiesTable.id, companyId));
  res.sendStatus(204);
});

router.get("/subscription/invoices", requireAuth, async (_req, res): Promise<void> => {
  res.json(ListInvoicesResponse.parse([]));
});

export default router;
