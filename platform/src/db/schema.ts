import { boolean, date, index, integer, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

const at = (name: string) => timestamp(name, { withTimezone: true });

export const admins = pgTable("admins", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: at("created_at").notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  adminId: uuid("admin_id").notNull().references(() => admins.id, { onDelete: "cascade" }),
  expiresAt: at("expires_at").notNull(),
});

export const clients = pgTable("clients", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  contactEmail: text("contact_email"),
  domains: text("domains").array().notNull(),
  licenseHash: text("license_hash").notNull().unique(),
  licenseHint: text("license_hint").notNull(),
  active: boolean("active").notNull().default(true),
  monthlyLimit: integer("monthly_limit").notNull().default(1000),
  perMinuteLimit: integer("per_minute_limit").notNull().default(10),
  model: text("model"),
  geminiKeyEncrypted: text("gemini_key_encrypted"),
  expiresAt: at("expires_at"),
  notes: text("notes"),
  siteUrl: text("site_url"),
  siteName: text("site_name"),
  wpVersion: text("wp_version"),
  pluginVersion: text("plugin_version"),
  lastSeenAt: at("last_seen_at"),
  createdAt: at("created_at").notNull().defaultNow(),
});

/** Questions counted against the monthly limit. */
export const usageMonthly = pgTable(
  "usage_monthly",
  {
    clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
    month: text("month").notNull(),
    questions: integer("questions").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.clientId, t.month] })],
);

/** Daily totals only. Question and answer text is never stored on the platform. */
export const usageDaily = pgTable(
  "usage_daily",
  {
    clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    questions: integer("questions").notNull().default(0),
    answered: integer("answered").notNull().default(0),
    errors: integer("errors").notNull().default(0),
    aiCalls: integer("ai_calls").notNull().default(0),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.clientId, t.day] })],
);

export const rateLimits = pgTable(
  "rate_limits",
  {
    bucket: text("bucket").primaryKey(),
    count: integer("count").notNull(),
    expiresAt: at("expires_at").notNull(),
  },
  (t) => [index("rate_limits_expires_idx").on(t.expiresAt)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    adminEmail: text("admin_email").notNull(),
    action: text("action").notNull(),
    target: text("target"),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [index("audit_log_created_idx").on(t.createdAt)],
);

export type Client = typeof clients.$inferSelect;
export type Admin = typeof admins.$inferSelect;
