# Going live

## 1. Before the first real client

- **Use a paid Gemini key.** Google may use free-tier data to improve its products, and the free tier allows only about 15 requests a minute per model. Each question uses up to two.
- **Use a separate key from ResumeIQ.** A shared key means both apps use up the same limits.
- **Set a spending cap** in the Google account.

## 2. Platform

It needs Node 22+, a Postgres database and HTTPS. On Vercel, set the project's root directory to `platform`.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `APP_SECRET` | `openssl rand -base64 32`. Keep a safe copy: client Gemini keys can't be read without it |
| `APP_URL` | `https://chat.yourdomain.com` |
| `GEMINI_API_KEY` | The paid key |
| `GEMINI_MODELS` | `gemini-3.1-flash-lite,gemini-3.5-flash-lite` |
| `DAILY_AI_REQUEST_LIMIT` | Daily cap on the shared key, for all clients together. Raise it as you grow |
| `FREE_DAILY_AI_REQUEST_LIMIT` | The part of that cap free sign-ups may use together. Empty means half |
| `SUPPORT_EMAIL` | Optional. Contact address shown on the public site |
| `RESEND_API_KEY`, `EMAIL_FROM` | Optional. Sends "confirm your email" and "reset password" links. With both set, new sign-ups must confirm before they get a key |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Optional. All three together switch on online payment. See section 5 |
| `APP_TIMEZONE` | `Asia/Kolkata` |

Leave `LOCAL_DATABASE` unset.

Create the tables and your admin login. It asks for your email, `DATABASE_URL` and a password, and keeps the last two hidden:

```bash
scripts/setup-live.sh
```

Vercel updates the tables on every production deployment. On other hosts, run this after an update that adds a migration:

```bash
cd platform && DATABASE_URL="postgres://..." pnpm db:migrate
```

`GET /api/health` returns 200 while the database is reachable. Point an uptime check at it. Turn on database backups.

If you host behind your own proxy, make it overwrite `X-Forwarded-For`; sign-in limits rely on it.

## 3. Plugin ZIP

Build it with your real address, then deploy the platform again so the client portal serves it. Only signed-in clients can download it, and licensed websites get updates through a signed link:

```bash
PLATFORM_URL=https://chat.yourdomain.com scripts/build-plugin.sh
```

## 4. Sign-ups and plans

- People register on the public site, get a key on the Free plan at once, and can ask for a paid plan.
- With online payment on, clients pay by UPI or card and the plan switches on by itself. Without it they ask, and you do the rest:
- **Admin panel → Sign-ups** shows requests first. After you are paid, press **Switch to …**. The new limits reach all their websites at once.
- **Admin panel → Plans** changes names, prices and limits on the pricing page. People already on a plan keep their limits until you set their plan again.
- Without email set up, use **⋯ → Make password reset link** and send it yourself.

## 5. Online payment

Uses Razorpay Subscriptions: one payment a month until the client cancels.

1. In the Razorpay dashboard, stay in **Test mode**. Make an API key under **Account & Settings → API Keys**.
2. Under **Webhooks**, add `https://chat.yourdomain.com/api/billing/webhook`, type in a long random secret, and tick every event that starts with `subscription.`
3. Set the key id, key secret and webhook secret as the three variables above, then deploy again.
4. Test keys take no real money, so on the live site only a browser that is also signed in to the admin panel can pay with them. Try a plan with one of Razorpay's test cards.
5. For real payments, finish Razorpay's account checks, then repeat steps 1 to 3 in **Live mode**.

What happens after that:

| Event | Result |
| --- | --- |
| Payment goes through | The plan switches on. The licence keys stay the same and get the new limits |
| Client moves to a bigger plan | They pay the new price that day and the old payments stop. Days left on the old plan are not refunded |
| Client cancels | The plan stays on until the paid month ends, then Free |
| A renewal fails | Razorpay tries again for a few days, then the account moves to Free |
| More websites than Free covers | The oldest website keeps working. The others are paused, not deleted |

**Admin panel → Payments** lists what came in. Make refunds in the Razorpay dashboard. If you change a plan's price, people already paying keep their old price.

## 6. A client you add yourself

1. Admin panel → **Add client**. Enter their domain (add staging too) and copy the key.
2. On their site: download the plugin from the client portal, upload it, then **SiteChat AI → Connection** and paste the key. To keep it out of the database, set it in `wp-config.php` instead: `define( 'SITECHAT_LICENSE_KEY', 'sc_...' );`
3. **Content**: choose what to read. Look through the ACF fields for internal notes and cost prices.
4. **Appearance**: name, colour, contact link.
5. **Overview**: test with the chat button, then turn it on.

If the site uses Cloudflare, choose it under **Behaviour**. Otherwise all visitors share one limit.

## 7. Releasing a plugin update

1. Change the version in `sitechat-ai.php` (two places), `readme.txt` and `platform/src/plugin-release.json`.
2. Build the ZIP and deploy the platform.
3. Clients see the update on their Plugins screen within about 12 hours. Keep the old ZIP so you can go back.

WordPress refuses to download updates from `localhost`, so automatic updates work only on the live HTTPS address.

## Launch checklist

- [ ] 50 real customer questions for each site, at least 90% right
- [ ] 10 questions the site can't answer, all given the fallback reply
- [ ] 10 price and stock questions that match the product pages
- [ ] Works with the site's caching and security plugins
- [ ] Checked on a real phone
- [ ] Privacy policy updated (WordPress → Settings → Privacy has suggested text) and reviewed by a lawyer for clinics and finance sites
- [ ] Site backup taken

## Not included in version 1

CAPTCHA, streaming replies, lead forms, order tracking, WhatsApp, separate WPML or Polylang indexes, GST invoices, and more than one admin role.
