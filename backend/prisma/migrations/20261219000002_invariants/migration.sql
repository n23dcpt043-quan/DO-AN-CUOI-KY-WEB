-- Cac rang buoc nghiep vu KHONG bieu dien duoc trong schema.prisma.
-- Chi them rang buoc/index/trigger; khong xoa hay doi du lieu hien co.

-- 1) CHONG DAT TRUNG GHE (o muc database):
--    Moi ghe cua chuyen chi co toi da MOT BookingSeat dang hieu luc (isActive = true).
--    Service phai dat isActive = false khi booking bi huy/het han de giai phong ghe.
CREATE UNIQUE INDEX "BookingSeat_seatId_active_key" ON "BookingSeat"("seatId") WHERE "isActive" = true;

-- 2) Moi booking chi co toi da MOT thanh toan SUCCESS (thanh toan lap khong thanh cong 2 lan).
CREATE UNIQUE INDEX "Payment_bookingId_success_key" ON "Payment"("bookingId") WHERE "status" = 'SUCCESS';

-- 3) CHECK constraints
ALTER TABLE "Bus" ADD CONSTRAINT "Bus_seats_check" CHECK ("seatCount" > 0 AND "seatsPerRow" > 0);
ALTER TABLE "Route" ADD CONSTRAINT "Route_duration_check" CHECK ("durationMinutes" > 0 AND ("distanceKm" IS NULL OR "distanceKm" > 0));
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_time_check" CHECK ("arrivalTime" > "departureTime");
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_price_check" CHECK ("price" >= 0);
ALTER TABLE "Seat" ADD CONSTRAINT "Seat_held_check" CHECK ("status" <> 'HELD' OR "heldUntil" IS NOT NULL);
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_amount_check" CHECK ("totalAmount" >= 0);
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_pending_hold_check" CHECK ("status" <> 'PENDING' OR "holdExpiresAt" IS NOT NULL);
ALTER TABLE "BookingSeat" ADD CONSTRAINT "BookingSeat_price_check" CHECK ("price" >= 0);
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_amount_check" CHECK ("amount" >= 0);
ALTER TABLE "CancellationPolicyTier" ADD CONSTRAINT "CancellationPolicyTier_check" CHECK ("minHoursBefore" >= 0 AND "refundPercent" BETWEEN 0 AND 100);
ALTER TABLE "CancellationRecord" ADD CONSTRAINT "CancellationRecord_check" CHECK ("refundPercent" BETWEEN 0 AND 100 AND "refundAmount" >= 0);

-- 4) Trigger: toi da 5 ghe / booking va ghe phai thuoc DUNG chuyen cua booking.
--    Khoa dong Booking (FOR UPDATE) de hai INSERT dong thoi cung booking duoc tuan tu hoa,
--    tranh race "dem roi moi chen" lam vuot 5 ghe.
CREATE OR REPLACE FUNCTION enforce_booking_seat_rules() RETURNS trigger AS $$
DECLARE
  booking_trip UUID;
  seat_trip UUID;
BEGIN
  SELECT "tripId" INTO booking_trip FROM "Booking" WHERE "id" = NEW."bookingId" FOR UPDATE;
  SELECT "tripId" INTO seat_trip FROM "Seat" WHERE "id" = NEW."seatId";

  IF booking_trip IS DISTINCT FROM seat_trip THEN
    RAISE EXCEPTION 'Seat does not belong to the trip of this booking' USING ERRCODE = '23514';
  END IF;

  IF (SELECT COUNT(*) FROM "BookingSeat" WHERE "bookingId" = NEW."bookingId") >= 5 THEN
    RAISE EXCEPTION 'A booking cannot contain more than 5 seats' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "BookingSeat_rules_trigger"
  BEFORE INSERT ON "BookingSeat"
  FOR EACH ROW EXECUTE FUNCTION enforce_booking_seat_rules();

-- 5) Chi MOT chinh sach huy duoc active tai mot thoi diem.
CREATE UNIQUE INDEX "CancellationPolicy_single_active_key" ON "CancellationPolicy"((true)) WHERE "isActive" = true;
