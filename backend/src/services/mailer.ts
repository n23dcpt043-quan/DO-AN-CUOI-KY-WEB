import nodemailer, { type Transporter } from "nodemailer";
import type { Env } from "../config/env";

export type EmailStatus = "SENT" | "NOT_SENT_DEV_MODE" | "FAILED";
export interface EmailResult {
  status: EmailStatus;
  error?: string;
}
export interface ConfirmationEmail {
  to: string;
  fullName: string;
  bookingCode: string;
  route: string;
  departureTime: Date;
  seats: string[];
  totalAmount: string;
}
export interface Mailer {
  sendBookingConfirmation(data: ConfirmationEmail): Promise<EmailResult>;
}

const fmt = (d: Date) => d.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

/** Dev mode: chi ghi log va tra NOT_SENT_DEV_MODE - khong bao gio gia vo da gui. */
export function createMailer(
  env: Pick<Env, "EMAIL_MODE" | "EMAIL_FROM" | "SMTP_HOST" | "SMTP_PORT" | "SMTP_USER" | "SMTP_PASS">,
  transportOverride?: Transporter,
): Mailer {
  if (env.EMAIL_MODE === "dev" && !transportOverride) {
    return {
      async sendBookingConfirmation(data) {
        console.log(`[email:dev] KHONG gui that. Se gui xac nhan ${data.bookingCode} den ${data.to} khi EMAIL_MODE=smtp.`);
        return { status: "NOT_SENT_DEV_MODE" };
      },
    };
  }
  const transporter =
    transportOverride ??
    nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    });
  return {
    async sendBookingConfirmation(d) {
      try {
        await transporter.sendMail({
          from: env.EMAIL_FROM,
          to: d.to,
          subject: `Xac nhan dat ve ${d.bookingCode}`,
          text:
            `Xin chao ${d.fullName},\n\nVe cua ban da duoc xac nhan.\n` +
            `Ma dat ve: ${d.bookingCode}\nTuyen: ${d.route}\nKhoi hanh: ${fmt(d.departureTime)}\n` +
            `Ghe: ${d.seats.join(", ")}\nTong tien: ${d.totalAmount} VND\n\n` +
            `(Thanh toan mo phong - khong co giao dich tien that.)`,
        });
        return { status: "SENT" };
      } catch (e) {
        console.error("[email] gui that bai:", e instanceof Error ? e.message : "unknown");
        return { status: "FAILED", error: e instanceof Error ? e.message : "unknown" };
      }
    },
  };
}
