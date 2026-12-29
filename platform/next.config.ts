import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  `connect-src 'self'${dev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

// Only the payment page may load Razorpay's window.
const pay = "https://*.razorpay.com";
const payCsp = csp
  .replace("script-src 'self'", `script-src 'self' ${pay}`)
  .replace("img-src 'self'", `img-src 'self' ${pay}`)
  .replace("connect-src 'self'", `connect-src 'self' ${pay}`)
  .replace("form-action 'self'", `form-action 'self' ${pay}`)
  .concat(`; frame-src ${pay}`);

const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@electric-sql/pglite"],
  outputFileTracingIncludes: { "/**": ["./drizzle/**/*"], "/downloads/**": ["./files/**/*"] },
  // The admin panel used to live at the top of the site.
  async redirects() {
    return ["/clients", "/clients/:path*", "/activity", "/settings"].map((source) => ({ source, destination: `/admin${source}`, permanent: false }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]),
        ],
      },
      { source: "/portal/checkout", headers: [{ key: "Content-Security-Policy", value: payCsp }] },
    ];
  },
};
export default config;
