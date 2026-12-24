import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().min(1).default("http://localhost:3000"),
  APP_BASE_URL: z.string().min(1).default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  HOLD_MINUTES: z.coerce.number().int().positive().default(10),
  HOLD_SWEEP_SECONDS: z.coerce.number().int().positive().default(30),
  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be >= 32 chars"),
  JWT_REFRESH_SECRET: z.string().min(32, "JWT_REFRESH_SECRET must be >= 32 chars"),
  ACCESS_TTL_MINUTES: z.coerce.number().int().positive().default(15),
  REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(7),
  EMAIL_MODE: z.enum(["dev", "smtp"]).default("dev"),
  EMAIL_FROM: z.string().default("Nha xe <no-reply@example.com>"),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n- ${issues.join("\n- ")}`);
  }
  const env = parsed.data;
  if (env.EMAIL_MODE === "smtp" && (!env.SMTP_HOST || !env.SMTP_PORT)) {
    throw new Error("Invalid environment configuration:\n- EMAIL_MODE=smtp requires SMTP_HOST and SMTP_PORT");
  }
  return env;
}
