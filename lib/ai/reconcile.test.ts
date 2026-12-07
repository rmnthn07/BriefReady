import test from "node:test";
import assert from "node:assert/strict";
import {
  buildReconcilePrompt,
  validateReconcileSemantics,
  verifyReconcileOutput,
  type ReconcileInput,
  type ReconcileOutput,
} from "./reconcile.ts";

const SAMPLE_INPUT: ReconcileInput = {
  originalRequest:
    "I need an e-commerce website for my clothing brand. It should have a modern UI, user login, product browsing and payment integration. It should be completed as soon as possible.",
  requirements: [
    {
      id: "uuid-r1",
      req_key: "R1",
      description: "E-commerce website for clothing brand",
      category: "confirmed",
      scope_outcome: "active",
    },
    {
      id: "uuid-r2",
      req_key: "R2",
      description: "User login",
      category: "confirmed",
      scope_outcome: "active",
    },
    {
      id: "uuid-r5",
      req_key: "R5",
      description: "Payment integration",
      category: "unclear",
      scope_outcome: "active",
    },
    {
      id: "uuid-r8",
      req_key: "R8",
      description: "Shipping and order tracking",
      category: "missing",
      scope_outcome: "active",
    },
  ],
  questions: [
    {
      id: "q1",
      requirement_id: "uuid-r5",
      req_key: "R5",
      text: "Which payment provider would you like to use, and should customers be able to pay by UPI?",
    },
    {
      id: "q4",
      requirement_id: "uuid-r8",
      req_key: "R8",
      text: "Will you handle shipping yourself, or should the site show order tracking to customers?",
    },
  ],
  responses: [
    {
      question_id: "q1",
      answer_text: "Razorpay. Yes, UPI and cards.",
      selected_options: [],
      reference_urls: [],
    },
    {
      question_id: "q4",
      answer_text: "We'll handle shipping manually. No tracking needed.",
      selected_options: [],
      reference_urls: [],
    },
    {
      question_id: null,
      answer_text:
        "Login should also work with Google. I'd also like a simple admin dashboard where I can see monthly sales analytics.",
      selected_options: [],
      reference_urls: [],
    },
  ],
};

test("converts rejection targeting a Missing item into clarification with not_required", () => {
  const raw: ReconcileOutput = {
    proposals: [
      {
        change_type: "rejection",
        requirement_id: "R8",
        proposed_text: null,
        supporting_quote: "We'll handle shipping manually. No tracking needed.",
        reason: "Client handles shipping manually without online tracking.",
        resolution: "specified",
      },
      {
        change_type: "addition",
        requirement_id: null,
        proposed_text: "Admin dashboard with monthly sales analytics",
        supporting_quote:
          "a simple admin dashboard where I can see monthly sales analytics",
        reason: "Client requested new admin analytics scope in extra note.",
        resolution: "specified",
      },
    ],
  };

  assert.equal(validateReconcileSemantics(SAMPLE_INPUT, raw), null);
  const verified = verifyReconcileOutput(SAMPLE_INPUT, raw);
  assert.equal(verified.length, 2);

  assert.equal(verified[0].requirement_id, "uuid-r8");
  assert.equal(verified[0].change_type, "clarification");
  assert.equal(verified[0].resolution, "not_required");

  assert.equal(verified[1].requirement_id, null);
  assert.equal(verified[1].change_type, "addition");
  assert.equal(
    verified[1].proposed_text,
    "Admin dashboard with monthly sales analytics"
  );
});

test("rejects non-committal or fabricated supporting_quote in semantic validation and verification", () => {
  const raw: ReconcileOutput = {
    proposals: [
      {
        change_type: "clarification",
        requirement_id: "R5",
        proposed_text: "Stripe only",
        supporting_quote: "Use Stripe only",
        reason: "Fabricated quote",
        resolution: "specified",
      },
    ],
  };

  assert.ok(validateReconcileSemantics(SAMPLE_INPUT, raw) !== null);
  assert.equal(verifyReconcileOutput(SAMPLE_INPUT, raw).length, 0);
});

test("buildReconcilePrompt formats active requirements, answers, and extra note without original request", () => {
  const prompt = buildReconcilePrompt(SAMPLE_INPUT);
  assert.ok(prompt.system.includes("Proposals only, never a rewritten brief."));
  assert.ok(prompt.user.includes("R5|unclear|Payment integration"));
  assert.ok(prompt.user.includes("Razorpay. Yes, UPI and cards."));
  assert.ok(prompt.user.includes("[note] Login should also work with Google."));
  assert.ok(!prompt.user.includes("I need an e-commerce website"));
});
