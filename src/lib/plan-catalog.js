import { MONTHLY_AI_ACTIONS } from "./eyra-usage-policy.mjs";

// Public tiers. Display copy does not grant entitlements or enable billing.
// Prices are proposals until the owner creates matching Stripe prices.
export const PLAN_CATALOG = [
  {
    key: "free",
    name: "Free",
    price: "€0",
    period: "forever",
    features: [
      "Paper and researcher search",
      "Library, notes and projects",
      "Writing with citations",
      "Follow one topic",
      `${MONTHLY_AI_ACTIONS.free} EYRA answers a month`,
    ],
  },
  {
    key: "student",
    name: "Student",
    price: "€4.99",
    period: "per month",
    // The account database does not accept this plan yet.
    checkout: false,
    features: [
      "Everything in Pro",
      `${MONTHLY_AI_ACTIONS.student} EYRA answers a month`,
      "For students with a university email",
    ],
  },
  {
    key: "pro",
    name: "Pro",
    price: "€7.99",
    period: "per month",
    featured: true,
    checkout: true,
    features: [
      `${MONTHLY_AI_ACTIONS.pro} EYRA answers a month`,
      "Questions across your PDFs, with page quotes",
      "Literature reviews and research gaps",
      "Funding Radar and watchlists",
    ],
  },
];

export const PAID_PLAN_CATALOG = PLAN_CATALOG.filter(plan => plan.key !== "free");

// The product is plan-based. Checkout still fails closed until the reviewed
// Stripe configuration is present on the deployment.
export const FREE_ACCESS_MODE = false;

export const FREE_ACCESS_FEATURES = [
  "Public research and researcher discovery",
  "Private projects, notes, files and evidence library",
  "Learning, quizzes, flashcards and study planning",
  "Tasks, goals, habits, calendar and time tracking",
  "Research Data Lab and local exports",
  "EYRA research assistance within the free usage allowance",
  "Meetings, collaboration and project workspaces",
];
