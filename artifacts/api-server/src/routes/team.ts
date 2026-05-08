import { Router, type IRouter } from "express";
import { randomBytes } from "crypto";
import { db, usersTable, invitesTable } from "@workspace/db";
import { eq, and, ne } from "drizzle-orm";
import { addDays } from "date-fns";
import { requireAuth } from "../lib/auth";
import {
  ListEmployeesResponse,
  UpdateEmployeeParams,
  UpdateEmployeeBody,
  UpdateEmployeeResponse,
  RemoveEmployeeParams,
  ListInvitesResponse,
  SendInviteBody,
  ResendInviteParams,
  CancelInviteParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/team/employees", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const employees = await db.select({
    id: usersTable.id,
    name: usersTable.name,
    email: usersTable.email,
    role: usersTable.role,
    avatarUrl: usersTable.avatarUrl,
    createdAt: usersTable.createdAt,
  }).from(usersTable).where(eq(usersTable.companyId, companyId));

  res.json(ListEmployeesResponse.parse(employees.map(e => ({
    ...e,
    joinedAt: e.createdAt.toISOString(),
  }))));
});

router.patch("/team/employees/:id", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = UpdateEmployeeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdateEmployeeBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [employee] = await db.update(usersTable).set({ role: body.data.role })
    .where(and(eq(usersTable.id, params.data.id), eq(usersTable.companyId, companyId)))
    .returning();

  if (!employee) {
    res.status(404).json({ error: "Employee not found" });
    return;
  }

  res.json(UpdateEmployeeResponse.parse({ ...employee, joinedAt: employee.createdAt.toISOString() }));
});

router.delete("/team/employees/:id", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = RemoveEmployeeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  if (params.data.id === req.user!.id) {
    res.status(400).json({ error: "Cannot remove yourself" });
    return;
  }

  await db.delete(usersTable).where(
    and(eq(usersTable.id, params.data.id), eq(usersTable.companyId, companyId))
  );
  res.sendStatus(204);
});

router.get("/team/invites", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const invites = await db.select().from(invitesTable)
    .where(and(eq(invitesTable.companyId, companyId), ne(invitesTable.status, "cancelled")));

  res.json(ListInvitesResponse.parse(invites.map(i => ({
    ...i,
    expiresAt: i.expiresAt.toISOString(),
    createdAt: i.createdAt.toISOString(),
  }))));
});

router.post("/team/invites", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const parsed = SendInviteBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const token = randomBytes(32).toString("hex");
  const expiresAt = addDays(new Date(), 7);

  const [invite] = await db.insert(invitesTable).values({
    companyId,
    email: parsed.data.email,
    role: parsed.data.role,
    token,
    expiresAt,
    status: "pending",
  }).returning();

  res.status(201).json({ ...invite, expiresAt: invite.expiresAt.toISOString(), createdAt: invite.createdAt.toISOString() });
});

router.post("/team/invites/:id/resend", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = ResendInviteParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const newToken = randomBytes(32).toString("hex");
  const expiresAt = addDays(new Date(), 7);

  const [invite] = await db.update(invitesTable).set({ token: newToken, expiresAt, status: "pending" })
    .where(and(eq(invitesTable.id, params.data.id), eq(invitesTable.companyId, companyId)))
    .returning();

  if (!invite) {
    res.status(404).json({ error: "Invite not found" });
    return;
  }

  res.json({ ...invite, expiresAt: invite.expiresAt.toISOString(), createdAt: invite.createdAt.toISOString() });
});

router.delete("/team/invites/:id", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = CancelInviteParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db.update(invitesTable).set({ status: "cancelled" })
    .where(and(eq(invitesTable.id, params.data.id), eq(invitesTable.companyId, companyId)));

  res.sendStatus(204);
});

export default router;
