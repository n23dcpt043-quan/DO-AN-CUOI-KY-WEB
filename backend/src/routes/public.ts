import { Router } from "express";
import { z } from "zod";
import type { PrismaClient } from "@prisma/client";
import { notFound } from "../lib/errors";
import { dateOnly, idParams, vnDayRange } from "../lib/validation";
import { expireStaleHolds } from "../services/booking";

const seatSort = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });

export function publicRouter(prisma: PrismaClient) {
  const r = Router();

  r.get("/locations", async (_req, res) => {
    const routes = await prisma.route.findMany({ where: { isActive: true }, select: { originCity: true, destinationCity: true } });
    const origins = [...new Set(routes.map((x) => x.originCity))].sort();
    const destinations = [...new Set(routes.map((x) => x.destinationCity))].sort();
    res.json({ origins, destinations });
  });

  r.get("/trips", async (req, res) => {
    const q = z.object({ origin: z.string().trim().min(1).optional(), destination: z.string().trim().min(1).optional(), date: dateOnly.optional() }).parse(req.query);
    await expireStaleHolds(prisma);
    const range = q.date ? vnDayRange(q.date) : null;
    const now = new Date();
    const trips = await prisma.trip.findMany({
      where: {
        status: "SCHEDULED",
        bus: { isActive: true },
        route: { isActive: true, ...(q.origin ? { originCity: q.origin } : {}), ...(q.destination ? { destinationCity: q.destination } : {}) },
        departureTime: { gt: now, ...(range ? { gte: range.start, lt: range.end } : {}) },
      },
      include: { route: true, bus: true },
      orderBy: { departureTime: "asc" },
      take: 100,
    });
    const counts = await prisma.seat.groupBy({ by: ["tripId"], where: { tripId: { in: trips.map((t) => t.id) }, status: "AVAILABLE" }, _count: { _all: true } });
    const availableByTrip = new Map(counts.map((c) => [c.tripId, c._count._all]));
    res.json({ trips: trips.map((t) => ({ ...t, availableSeats: availableByTrip.get(t.id) ?? 0, totalSeats: t.bus.seatCount })) });
  });

  r.get("/trips/:id", async (req, res) => {
    const { id } = idParams.parse(req.params);
    await expireStaleHolds(prisma, id);
    const trip = await prisma.trip.findUnique({ where: { id }, include: { route: true, bus: true, seats: { select: { seatNumber: true, status: true } } } });
    if (!trip) throw notFound("Khong tim thay chuyen");
    const seats = [...trip.seats].sort((a, b) => seatSort(a.seatNumber, b.seatNumber));
    res.json({ trip: { ...trip, seats, availableSeats: seats.filter((s) => s.status === "AVAILABLE").length } });
  });

  // Xac minh ve (dich cua ma QR). Chi tra thong tin toi thieu, che ten hanh khach.
  r.get("/tickets/verify/:code", async (req, res) => {
    const { code } = z.object({ code: z.string().regex(/^TK[A-Z0-9]{10}$/) }).parse(req.params);
    const bs = await prisma.bookingSeat.findUnique({
      where: { ticketCode: code },
      include: { seat: true, booking: { include: { trip: { include: { route: true } } } } },
    });
    if (!bs) throw notFound("Ve khong ton tai");
    const mask = (name: string) => name.split(/\s+/).map((w) => `${w[0] ?? ""}***`).join(" ");
    res.json({
      valid: bs.isActive && ["CONFIRMED", "COMPLETED"].includes(bs.booking.status),
      bookingStatus: bs.booking.status,
      ticketCode: bs.ticketCode,
      seatNumber: bs.seat.seatNumber,
      passenger: mask(bs.passengerName),
      route: `${bs.booking.trip.route.originCity} - ${bs.booking.trip.route.destinationCity}`,
      departureTime: bs.booking.trip.departureTime,
    });
  });
  return r;
}
