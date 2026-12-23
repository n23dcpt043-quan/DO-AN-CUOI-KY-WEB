import { join } from "node:path";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import type { Prisma } from "@prisma/client";
import type { bookingInclude } from "./booking";

type FullBooking = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

const FONT = join(__dirname, "..", "..", "assets", "fonts", "DejaVuSans.ttf");
const FONT_BOLD = join(__dirname, "..", "..", "assets", "fonts", "DejaVuSans-Bold.ttf");

const dt = (d: Date) => d.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour12: false });
const money = (v: { toString(): string }) => `${Number(v.toString()).toLocaleString("vi-VN")} VND`;

/** QR chi chua URL xac minh + ma ve, KHONG chua ten/SDT hanh khach. */
export const verifyUrl = (appBaseUrl: string, ticketCode: string) => `${appBaseUrl.replace(/\/$/, "")}/verify/${ticketCode}`;

export async function buildTicketPdf(booking: FullBooking, appBaseUrl: string): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A5", margin: 28, info: { Title: `Ve ${booking.bookingCode}` } });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const r = booking.trip.route;
  for (let i = 0; i < booking.seats.length; i++) {
    const bs = booking.seats[i]!;
    if (i > 0) doc.addPage();
    const qr = await QRCode.toBuffer(verifyUrl(appBaseUrl, bs.ticketCode), { margin: 1, width: 220 });

    doc.font(FONT_BOLD).fontSize(18).text("VÉ XE KHÁCH", { align: "center" });
    doc.moveDown(0.2).font(FONT).fontSize(8).fillColor("#666").text("Thanh toán mô phỏng – không có giao dịch tiền thật", { align: "center" });
    doc.fillColor("#000").moveDown(0.8);

    const row = (label: string, value: string) => {
      doc.font(FONT).fontSize(9).fillColor("#666").text(label);
      doc.font(FONT_BOLD).fontSize(12).fillColor("#000").text(value).moveDown(0.4);
    };
    row("Tuyến", `${r.originCity} → ${r.destinationCity}`);
    row("Khởi hành", dt(booking.trip.departureTime));
    row("Hành khách", bs.passengerName);
    row("Ghế", bs.seat.seatNumber);
    row("Biển số xe", booking.trip.bus.plateNumber);
    row("Mã đặt vé", booking.bookingCode);
    row("Giá vé", money(bs.price));

    doc.image(qr, doc.page.width - 28 - 110, doc.page.height - 28 - 130, { width: 110 });
    doc.font(FONT_BOLD).fontSize(10).fillColor("#000").text(bs.ticketCode, 28, doc.page.height - 28 - 24, { lineBreak: false });
  }
  doc.end();
  return done;
}
