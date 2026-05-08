import { Router, type IRouter } from "express";
import { randomBytes } from "crypto";
import { db, companiesTable, usersTable, sessionsTable, invitesTable } from "@workspace/db";
import { eq, and, gt } from "drizzle-orm";
import { hashPassword, verifyPassword, generateToken, requireAuth } from "../lib/auth";
import { LoginBody, RegisterBody, GetMeResponse, LoginResponse } from "@workspace/api-zod";
import { addDays } from "date-fns";

const router: IRouter = Router();

function formatUser(user: typeof usersTable.$inferSelect) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatarUrl,
    companyId: user.companyId,
    createdAt: user.createdAt.toISOString(),
  };
}

function formatCompany(company: typeof companiesTable.$inferSelect) {
  return {
    id: company.id,
    name: company.name,
    slug: company.slug,
    logoUrl: company.logoUrl,
    planId: company.planId,
    subscriptionStatus: company.subscriptionStatus,
    createdAt: company.createdAt.toISOString(),
  };
}

router.post("/auth/login", async (req, res): Promise<void> => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { email, password } = parsed.data;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email.toLowerCase()));
  if (!user) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }

  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }

  const token = generateToken();
  const expiresAt = addDays(new Date(), 30);
  await db.insert(sessionsTable).values({ userId: user.id, token, expiresAt });

  const [company] = await db.select().from(companiesTable).where(eq(companiesTable.id, user.companyId));

  res.json(LoginResponse.parse({
    token,
    user: formatUser(user),
    company: company ? formatCompany(company) : null,
  }));
});

router.get("/auth/check-invite", async (req, res): Promise<void> => {
  const email = (req.query.email as string | undefined)?.toLowerCase();
  if (!email) {
    res.status(400).json({ error: "email query param required" });
    return;
  }

  const [invite] = await db
    .select({ id: invitesTable.id, role: invitesTable.role, companyId: invitesTable.companyId })
    .from(invitesTable)
    .where(
      and(
        eq(invitesTable.email, email),
        eq(invitesTable.status, "pending"),
        gt(invitesTable.expiresAt, new Date()),
      )
    );

  if (!invite) {
    res.json({ hasInvite: false, companyName: null, role: null });
    return;
  }

  const [company] = await db
    .select({ name: companiesTable.name })
    .from(companiesTable)
    .where(eq(companiesTable.id, invite.companyId));

  res.json({ hasInvite: true, companyName: company?.name ?? null, role: invite.role });
});

router.post("/auth/register", async (req, res): Promise<void> => {
  const parsed = RegisterBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { companyName, ownerName, email, password, planId } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  const existing = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, normalizedEmail));
  if (existing.length > 0) {
    res.status(409).json({ error: "Email already in use" });
    return;
  }

  const [pendingInvite] = await db
    .select()
    .from(invitesTable)
    .where(
      and(
        eq(invitesTable.email, normalizedEmail),
        eq(invitesTable.status, "pending"),
        gt(invitesTable.expiresAt, new Date()),
      )
    );

  const passwordHash = await hashPassword(password);

  if (pendingInvite) {
    const [user] = await db
      .insert(usersTable)
      .values({
        companyId: pendingInvite.companyId,
        name: ownerName,
        email: normalizedEmail,
        passwordHash,
        role: pendingInvite.role,
      })
      .returning();

    await db
      .update(invitesTable)
      .set({ status: "accepted" })
      .where(eq(invitesTable.id, pendingInvite.id));

    const token = generateToken();
    const expiresAt = addDays(new Date(), 30);
    await db.insert(sessionsTable).values({ userId: user.id, token, expiresAt });

    const [company] = await db
      .select()
      .from(companiesTable)
      .where(eq(companiesTable.id, pendingInvite.companyId));

    res.status(201).json(
      LoginResponse.parse({
        token,
        user: formatUser(user),
        company: company ? formatCompany(company) : null,
      })
    );
    return;
  }

  if (!companyName) {
    res.status(400).json({ error: "companyName is required when registering a new restaurant" });
    return;
  }

  const slug =
    companyName.toLowerCase().replace(/[^a-z0-9]/g, "-") + "-" + randomBytes(3).toString("hex");
  const [company] = await db
    .insert(companiesTable)
    .values({ name: companyName, slug, planId: planId ?? "basic", subscriptionStatus: "trialing" })
    .returning();

  const [user] = await db
    .insert(usersTable)
    .values({
      companyId: company.id,
      name: ownerName,
      email: normalizedEmail,
      passwordHash,
      role: "owner",
    })
    .returning();

  const token = generateToken();
  const expiresAt = addDays(new Date(), 30);
  await db.insert(sessionsTable).values({ userId: user.id, token, expiresAt });

  res.status(201).json(
    LoginResponse.parse({ token, user: formatUser(user), company: formatCompany(company) })
  );
});

router.post("/auth/logout", requireAuth, async (req, res): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    await db.delete(sessionsTable).where(eq(sessionsTable.token, token));
  }
  res.sendStatus(204);
});

router.get("/auth/me", requireAuth, async (req, res): Promise<void> => {
  const user = req.user!;
  const [company] = await db
    .select()
    .from(companiesTable)
    .where(eq(companiesTable.id, user.companyId));
  res.json(
    GetMeResponse.parse({
      ...formatUser(user),
      company: company ? formatCompany(company) : null,
    })
  );
});

export default router;
