import { Router } from "express";
import { z } from "zod";
import type { PrismaClient } from "@prisma/client";
import { AppError } from "../lib/errors";
import { idParams, phone, uuid } from "../lib/validation";
import { createAuthenticate } from "../middleware/auth";
import type { BookingService } from "../services/booking";
import { buildTicketPdf } from "../services/ticket";

export function bookingsRouter(prisma: PrismaClient, svc: BookingService, accessSecret: string, appBaseUrl: string) {
  const r = Router();
  r.use(createAuthenticate(prisma, accessSecret));

  r.post("/", async (req, res) => {
    // Cac truong gia/userId/role do client gui (neu co) bi bo qua: schema chi lay tripId + seats.
    const body = z
      .object({
        tripId: uuid,
        seats: z.array(z.object({ seatNumber: z.string().trim().min(1).max(10), passengerName: z.string().trim().min(2).max(100), passengerPhone: phone.optional() })).min(1).max(5),
      })
      .parse(req.body);
    res.status(201).json({ booking: await svc.create(req.auth!.id, body) });
  });

  r.get("/", async (req, res) => res.json({ bookings: await svc.listForUser(req.auth!.id) }));

  r.get("/:id", async (req, res) => {
    const { id } = idParams.parse(req.params);
    res.json({ booking: await svc.getForUser(req.auth!.id, id) });
  });

  r.post("/:id/pay", async (req, res) => {
    const { id } = idParams.parse(req.params);
    const body = z.object({ idempotencyKey: z.string().min(8).max(100), outcome: z.enum(["success", "fail"]).default("success") }).parse(req.body);
    const result = await svc.pay(req.auth!.id, id, body);
    res.status(result.replayed ? 200 : 201).json({ ...result, simulation: true });
  });

  r.post("/:id/cancel", async (req, res) => {
    const { id } = idParams.parse(req.params);
    const body = z.object({ reason: z.string().trim().max(300).optional() }).parse(req.body ?? {});
    res.json({ booking: await svc.cancel({ id: req.auth!.id, role: req.auth!.role }, id, body.reason) });
  });

  r.get("/:id/ticket.pdf", async (req, res) => {
    const { id } = idParams.parse(req.params);
    const booking = await svc.getForUser(req.auth!.id, id);
    if (!["CONFIRMED", "COMPLETED"].includes(booking.status)) {
      throw new AppError(409, "TICKET_NOT_AVAILABLE", "Chi tai duoc ve cua booking da thanh toan");
    }
    const pdf = await buildTicketPdf(booking, appBaseUrl);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="ve-${booking.bookingCode}.pdf"`);
    res.send(pdf);
  });
  return r;
}
