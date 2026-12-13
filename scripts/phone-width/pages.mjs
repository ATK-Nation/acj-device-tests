// The signed-out pages the device checks open by default. Shared by
// `pnpm check:phone` (layout) and `pnpm check:features` (does each control
// work), so a page added here is checked both ways. Rules: docs/phone-width.md.
export const DEFAULT_PATHS = [
  "/", "/about", "/badges", "/builders", "/contact", "/cookies", "/discover-hire", "/explore",
  "/faq", "/hire/claude-code", "/how-it-works", "/jobs", "/jobs/in/remote", "/leaderboard",
  "/pricing", "/privacy", "/referral-terms", "/talent/united-states", "/terms", "/login", "/signup",
  "/forgot-password", "/reset-password", "/maintenance", "/unsubscribe", "/verify-device",
  "/this-page-does-not-exist",
  // Added by the layout audit of 2026-12-04: these pages existed but no sweep opened them.
  "/ai-hiring", "/ban-appeal", "/copyright", "/copyright/notice", "/intimate-images", "/intimate-images/request",
  "/washington-health-data",
];

/** Every signed-in page with no id in its path. Stripe return pages are left out (they redirect). */
// Shared by `pnpm check:phone-signed-in` and `pnpm check:corner-layers`.
export const SIGNED_IN_PAGES = [
  "/dashboard", "/dashboard/account", "/dashboard/ai-searches", "/dashboard/applications", "/dashboard/billing",
  "/dashboard/blocked", "/dashboard/calendar", "/dashboard/company", "/dashboard/copyright", "/dashboard/hiring",
  "/dashboard/job-recommendations", "/dashboard/jobs", "/dashboard/mcp", "/dashboard/portfolio", "/dashboard/profile",
  "/dashboard/recently-viewed", "/dashboard/refer", "/dashboard/refer/statements", "/dashboard/reviews", "/dashboard/saved",
  "/dashboard/testimonials", "/messages", "/messages/invites", "/onboarding", "/post-job", "/call/start", "/call/test",
  "/admin", "/admin/abuse", "/admin/ai-search", "/admin/audit", "/admin/support", "/admin/banned", "/admin/behavior", "/admin/birthday-requests",
  "/admin/builds", "/admin/copyright", "/admin/country-demand", "/admin/errors", "/admin/feedback", "/admin/free-plan",
  "/admin/insights", "/admin/intimate-images", "/admin/legal-holds", "/admin/newsletter", "/admin/referral-sourcing",
  "/admin/referrals", "/admin/relationships", "/admin/reports", "/admin/signups", "/admin/staff", "/admin/talent",
  "/admin/tax-filings", "/admin/tax-reviews", "/admin/trending", "/admin/upgrade-credits", "/admin/users",
  // Added by the layout audit of 2026-12-04 (no sweep opened them).
  "/admin/inbox", "/admin/company-names", "/onboarding/builder", "/ai-interview", "/checkout",
  // Discover (5552_explore_posts, 2026-12-12): members only.
  "/discover", "/discover/saved",
];

/**
 * Pages with no id in their path that NO sweep opens, each with why. A new page
 * must go in a list above or here: `test:hidden-below-breakpoint` fails
 * otherwise (layout audit, 2026-12-04: 12 pages had dropped out unnoticed).
 * Pages with an id (`[slug]`, `[id]`) need a real row and are not listed.
 */
export const NOT_SWEPT = {
  "/onboarding/connect": "Signed in, a brand-new account only; anyone else is sent straight on.",
  "/calendar": "redirects to /dashboard/calendar",
  "/keep-account": "Only for an account waiting to be deleted; one centred card, the same as /verify-device.",
  "/pricing/configure": "redirects to /pricing",
  "/dashboard/refer/payouts/refresh": "a Stripe return address that redirects",
  "/dashboard/refer/payouts/return": "a Stripe return address that redirects",
  "/oauth/authorize": "needs a live OAuth request from an AI app",
  "/permissions-probe": "a development probe page, not a member page",
};
