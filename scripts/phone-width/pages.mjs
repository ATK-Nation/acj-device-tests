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

/**
 * THE PAGE OF ONE THING: one chat, one job, one company. No sweep opened these until 2026-12-22, so
 * "every page and pop-up is checked" was said while Chat Settings, Create a Group, Report and Edit
 * Company had never been opened. A check opens `from`, follows the first link that fits `link` (its first
 * group, plus `then`), and measures that page. `path` is its name in the check and its memory.
 */
const ID = "[0-9a-f]{8}-[0-9a-f-]{27}";
export const ONE_OF_EACH = [
  { path: "/messages/one", from: "/messages", link: `^(/messages/${ID})$`, signedIn: true },
  { path: "/dashboard/jobs/one", from: "/dashboard/jobs", link: `^(/dashboard/jobs/${ID})$`, signedIn: true },
  { path: "/dashboard/jobs/one/edit", from: "/dashboard/jobs", link: `^(/dashboard/jobs/${ID})$`, then: "/edit", signedIn: true },
  { path: "/post-job/one/enhance", from: "/dashboard/jobs", link: `^/dashboard/jobs(/${ID})$`, before: "/post-job", then: "/enhance", signedIn: true },
  { path: "/dashboard/applications/one", from: "/dashboard/applications", link: `^(/dashboard/applications/${ID})$`, signedIn: true },
  { path: "/discover/post/one", from: "/discover", link: "^(/discover/post/[^/]+)$", signedIn: true },
  { path: "/jobs/one", from: "/jobs", link: "^(/jobs/(?!in/)[^/]+)$" },
  { path: "/company/one", from: "/dashboard/company", link: "^(/company/[^/]+)$", signedIn: true },
  { path: "/@one", from: "/leaderboard", link: "^(/@[^/]+)$" },
  { path: "/@one/p/one", from: "/discover", link: "^(/@[^/]+/p/[^/]+)$", signedIn: true },
];

/** Pages of one thing that no sweep opens, each with why (`test:hidden-below-breakpoint`). */
export const ONE_NOT_SWEPT = {
  "/b/[slug]": "the same page as /@name",
  "/hire/[tool]": "in DEFAULT_PATHS: /hire/claude-code",
  "/jobs/in/[location]": "in DEFAULT_PATHS: /jobs/in/remote",
  "/talent/[location]": "in DEFAULT_PATHS: /talent/united-states",
  "/dashboard/jobs/[id]/try-yourself": "starts the AI interview: needs a microphone",
  "/dashboard/mcp/approve/[id]": "needs a live request from an AI app",
  "/dashboard/mcp/revoke/[id]": "needs a live request from an AI app",
  "/reference/[token]": "needs a secret link sent by email",
  "/admin/inbox/[key]": "needs a mail in the shared inbox, and the test database has none",
  "/call/space/[spaceId]": "needs a camera and a live call",
  "/call/[meetingId]": "needs a camera and a live call",
  "/interview/[id]": "needs a microphone and a live interview",
};
