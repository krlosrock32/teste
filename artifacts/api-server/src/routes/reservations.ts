import { Router, type IRouter } from "express";
import { db, reservationsTable } from "@workspace/db";
import { eq, and, desc, count } from "drizzle-orm";
import { format } from "date-fns";
import { requireAuth } from "../lib/auth";
import {
  ListReservationsQueryParams,
  ListReservationsResponse,
  CreateReservationBody,
  GetReservationParams,
  GetReservationResponse,
  UpdateReservationParams,
  UpdateReservationBody,
  UpdateReservationResponse,
  CancelReservationParams,
  GetTodayReservationSummaryResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

function formatReservation(r: typeof reservationsTable.$inferSelect) {
  return { ...r, createdAt: r.createdAt.toISOString() };
}

router.get("/reservations", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const parsed = ListReservationsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { date, status } = parsed.data;
  const conditions = [eq(reservationsTable.companyId, companyId)];
  if (date) conditions.push(eq(reservationsTable.date, date));
  if (status) conditions.push(eq(reservationsTable.status, status));

  const reservations = await db.select().from(reservationsTable)
    .where(and(...conditions))
    .orderBy(desc(reservationsTable.date), reservationsTable.time);

  res.json(ListReservationsResponse.parse(reservations.map(formatReservation)));
});

router.post("/reservations", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const parsed = CreateReservationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [reservation] = await db.insert(reservationsTable).values({ companyId, ...parsed.data }).returning();
  res.status(201).json(GetReservationResponse.parse(formatReservation(reservation)));
});

router.get("/reservations/today-summary", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const today = format(new Date(), "yyyy-MM-dd");
  const todayCondition = and(eq(reservationsTable.companyId, companyId), eq(reservationsTable.date, today));

  const allReservations = await db.select().from(reservationsTable).where(todayCondition);
  const total = allReservations.length;
  const confirmed = allReservations.filter(r => r.status === "confirmed").length;
  const pending = allReservations.filter(r => r.status === "pending").length;
  const seated = allReservations.filter(r => r.status === "seated").length;
  const cancelled = allReservations.filter(r => r.status === "cancelled").length;
  const totalGuests = allReservations.reduce((sum, r) => sum + r.partySize, 0);

  res.json(GetTodayReservationSummaryResponse.parse({ total, confirmed, pending, seated, cancelled, totalGuests }));
});

router.get("/reservations/:id", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = GetReservationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [reservation] = await db.select().from(reservationsTable)
    .where(and(eq(reservationsTable.id, params.data.id), eq(reservationsTable.companyId, companyId)));

  if (!reservation) {
    res.status(404).json({ error: "Reservation not found" });
    return;
  }

  res.json(GetReservationResponse.parse(formatReservation(reservation)));
});

router.patch("/reservations/:id", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = UpdateReservationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdateReservationBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const updateData: Record<string, unknown> = {};
  if (body.data.status !== undefined) updateData.status = body.data.status;
  if (body.data.tableNumber !== undefined) updateData.tableNumber = body.data.tableNumber;
  if (body.data.notes !== undefined) updateData.notes = body.data.notes;
  if (body.data.date !== undefined) updateData.date = body.data.date;
  if (body.data.time !== undefined) updateData.time = body.data.time;
  if (body.data.partySize !== undefined) updateData.partySize = body.data.partySize;

  const [reservation] = await db.update(reservationsTable).set(updateData)
    .where(and(eq(reservationsTable.id, params.data.id), eq(reservationsTable.companyId, companyId)))
    .returning();

  if (!reservation) {
    res.status(404).json({ error: "Reservation not found" });
    return;
  }

  res.json(UpdateReservationResponse.parse(formatReservation(reservation)));
});

router.delete("/reservations/:id", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = CancelReservationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db.update(reservationsTable).set({ status: "cancelled" })
    .where(and(eq(reservationsTable.id, params.data.id), eq(reservationsTable.companyId, companyId)));

  res.sendStatus(204);
});

export default router;
