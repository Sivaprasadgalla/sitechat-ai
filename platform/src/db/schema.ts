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

/** What the public pricing page offers. Limits are copied to each website when a plan is applied. */
export const plans = pgTable("plans", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  tagline: text("tagline").notNull().default(""),
  /** Rupees a month. 0 is free, null means "ask us". */
  priceInr: integer("price_inr"),
  monthlyQuestions: integer("monthly_questions").notNull(),
  perMinuteLimit: integer("per_minute_limit").notNull().default(10),
  maxSites: integer("max_sites").notNull(),
  visible: boolean("visible").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});

/** People who sign up on the public site and use the client portal. */
export const accounts = pgTable("accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  planId: text("plan_id").notNull().default("free").references(() => plans.id),
  /** The online subscription that pays for the current plan. Empty on Free and on plans an admin set. */
  subscriptionId: text("subscription_id"),
  requestedPlanId: text("requested_plan_id").references(() => plans.id),
  requestedAt: at("requested_at"),
  emailVerifiedAt: at("email_verified_at"),
  active: boolean("active").notNull().default(true),
  createdAt: at("created_at").notNull().defaultNow(),
});

/** Razorpay's id for each plan at each price. Its plans can't be edited, so a new price makes a new one. */
export const billingPlans = pgTable("billing_plans", {
  id: text("id").primaryKey(),
  razorpayPlanId: text("razorpay_plan_id").notNull(),
});

/** Monthly online payments. The id is Razorpay's. */
export const subscriptions = pgTable(
  "subscriptions",
  {
    id: text("id").primaryKey(),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    planId: text("plan_id").notNull().references(() => plans.id),
    priceInr: integer("price_inr").notNull(),
    status: text("status").notNull().default("created"),
    paidUntil: at("paid_until"),
    cancelAtEnd: boolean("cancel_at_end").notNull().default(false),
    /** Razorpay's own page, where the customer can fix a failed payment. */
    payUrl: text("pay_url"),
    test: boolean("test").notNull(),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [index("subscriptions_account_idx").on(t.accountId)],
);

/** Kept after an account is deleted, as a record of the money received. */
export const payments = pgTable(
  "payments",
  {
    id: text("id").primaryKey(),
    subscriptionId: text("subscription_id").notNull().references(() => subscriptions.id),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    email: text("email").notNull(),
    planName: text("plan_name").notNull(),
    amountPaise: integer("amount_paise").notNull(),
    method: text("method"),
    test: boolean("test").notNull(),
    paidAt: at("paid_at").notNull(),
  },
  (t) => [index("payments_account_idx").on(t.accountId), index("payments_paid_idx").on(t.paidAt)],
);

export const accountSessions = pgTable("account_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
  expiresAt: at("expires_at").notNull(),
});

/** Single-use links for confirming an email address or setting a new password. */
export const accountTokens = pgTable("account_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
  kind: text("kind").$type<"verify" | "reset">().notNull(),
  expiresAt: at("expires_at").notNull(),
});

export const clients = pgTable("clients", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Set for websites added in the client portal. Empty for clients an admin added. */
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }),
  /** A website removed in the portal. Kept so that its month's usage still counts. */
  removedAt: at("removed_at"),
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
export type Plan = typeof plans.$inferSelect;
export type Account = typeof accounts.$inferSelect;
export type Subscription = typeof subscriptions.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Admin = typeof admins.$inferSelect;
