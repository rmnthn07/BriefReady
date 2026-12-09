import test from "node:test";
import assert from "node:assert/strict";
import {
  AiValidationError,
  UpstreamAiError,
  runJsonPipeline,
} from "./pipeline.ts";
import {
  ReconcileOutputSchema,
  buildReconcilePrompt,
  collectAnswerTexts,
  findSupportingQuote,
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

test("quote normalisation accepts curly quotes, whitespace, and semicolon-joined selected_options, while rejecting paraphrases", () => {
  const multiSelectInput: ReconcileInput = {
    ...SAMPLE_INPUT,
    responses: [
      ...SAMPLE_INPUT.responses,
      {
        question_id: "q-auth",
        answer_text: null,
        selected_options: [
          "Email and password",
          "Mobile number with OTP",
          "Social login (Google, Apple)",
        ],
        reference_urls: [],
      },
    ],
  };

  const texts = collectAnswerTexts(multiSelectInput.responses);

  assert.ok(
    findSupportingQuote(
      "Email and password; Mobile number with OTP; Social login (Google, Apple)",
      texts
    )
  );

  assert.ok(
    findSupportingQuote(
      "We\u2019ll   handle shipping manually.  No tracking needed.",
      texts
    )
  );

  assert.equal(
    findSupportingQuote("Client wants to manage delivery themselves", texts),
    null
  );
});

test("semantic validator rejects addition with non-null requirement_id and accepts zero proposals", () => {
  const badAddition: ReconcileOutput = {
    proposals: [
      {
        change_type: "addition",
        requirement_id: "R1",
        proposed_text: "Add wishlist",
        supporting_quote: "Razorpay. Yes, UPI and cards.",
        reason: "New feature",
        resolution: "specified",
      },
    ],
  };
  assert.match(
    validateReconcileSemantics(SAMPLE_INPUT, badAddition) ?? "",
    /must have requirement_id: null/
  );

  const zeroProposals: ReconcileOutput = { proposals: [] };
  assert.equal(validateReconcileSemantics(SAMPLE_INPUT, zeroProposals), null);
  assert.deepEqual(verifyReconcileOutput(SAMPLE_INPUT, zeroProposals), []);
});

test("pipeline propagates 429 and 503 UpstreamAiError without collapsing into AiValidationError", async () => {
  for (const statusCode of [429, 503] as const) {
    let calls = 0;
    await assert.rejects(
      () =>
        runJsonPipeline(buildReconcilePrompt(SAMPLE_INPUT), ReconcileOutputSchema, {
          task: "reconcile",
          callModel: async () => {
            calls++;
            throw new UpstreamAiError(`Provider ${statusCode}`, {
              statusCode,
              provider: "gemini",
            });
          },
        }),
      (err: unknown) =>
        err instanceof UpstreamAiError && err.statusCode === statusCode
    );
    assert.equal(calls, 1);
  }
});

test("pipeline retries on invalid JSON, truncated JSON, schema-invalid JSON, and fabricated quotes", async () => {
  const badOutputs = [
    "not json at all",
    '{"proposals": [{"change_type": "clarification"',
    '{"proposals": [{"change_type": "invalid_enum"}]}',
    JSON.stringify({
      proposals: [
        {
          change_type: "clarification",
          requirement_id: "R5",
          proposed_text: "Use Stripe",
          supporting_quote: "Completely fabricated quote",
          reason: "Test",
          resolution: "specified",
        },
      ],
    }),
  ];

  for (const payload of badOutputs) {
    let calls = 0;
    await assert.rejects(
      () =>
        runJsonPipeline(buildReconcilePrompt(SAMPLE_INPUT), ReconcileOutputSchema, {
          task: "reconcile",
          semanticValidate: (out) => {
            const err = validateReconcileSemantics(SAMPLE_INPUT, out);
            if (err) throw new Error(err);
          },
          callModel: async () => {
            calls++;
            return payload;
          },
        }),
      (err: unknown) => err instanceof AiValidationError && err.attempts === 2
    );
    assert.equal(calls, 2);
  }
});

test("clothing-brand sample produces expected verified proposals including zero-proposal and full round", async () => {
  const zeroResult = await runJsonPipeline(
    buildReconcilePrompt(SAMPLE_INPUT),
    ReconcileOutputSchema,
    {
      task: "reconcile",
      semanticValidate: (out) => {
        const err = validateReconcileSemantics(SAMPLE_INPUT, out);
        if (err) throw new Error(err);
      },
      callModel: async () => JSON.stringify({ proposals: [] }),
    }
  );
  assert.deepEqual(zeroResult.proposals, []);

  const clothingInput: ReconcileInput = {
    ...SAMPLE_INPUT,
    requirements: [
      ...SAMPLE_INPUT.requirements,
      {
        id: "uuid-r6",
        req_key: "R6",
        description: "Launch timeline",
        category: "unclear",
        scope_outcome: "active",
      },
    ],
    responses: [
      ...SAMPLE_INPUT.responses,
      {
        question_id: null,
        answer_text: "Target launch is March 30.",
        selected_options: [],
        reference_urls: [],
      },
    ],
  };

  const fullOutput: ReconcileOutput = {
    proposals: [
      {
        change_type: "clarification",
        requirement_id: "R5",
        proposed_text: "Integrate Razorpay supporting UPI and cards",
        supporting_quote: "Razorpay. Yes, UPI and cards.",
        reason: "Client selected Razorpay with UPI and cards.",
        resolution: "specified",
      },
      {
        change_type: "clarification",
        requirement_id: "R6",
        proposed_text: "Target launch date is March 30",
        supporting_quote: "Target launch is March 30.",
        reason: "Client specified the launch deadline.",
        resolution: "specified",
      },
      {
        change_type: "modification",
        requirement_id: "R2",
        proposed_text: "User login supporting Google sign-in",
        supporting_quote: "Login should also work with Google.",
        reason: "Client requested Google login support.",
        resolution: "specified",
      },
      {
        change_type: "addition",
        requirement_id: null,
        proposed_text: "Admin dashboard with monthly sales analytics",
        supporting_quote:
          "a simple admin dashboard where I can see monthly sales analytics",
        reason: "Client requested admin analytics in extra note.",
        resolution: "specified",
      },
      {
        change_type: "rejection",
        requirement_id: "R8",
        proposed_text: null,
        supporting_quote: "We'll handle shipping manually. No tracking needed.",
        reason: "Client handles shipping manually.",
        resolution: "specified",
      },
    ],
  };

  const parsed = await runJsonPipeline(
    buildReconcilePrompt(clothingInput),
    ReconcileOutputSchema,
    {
      task: "reconcile",
      semanticValidate: (out) => {
        const err = validateReconcileSemantics(clothingInput, out);
        if (err) throw new Error(err);
      },
      callModel: async () => JSON.stringify(fullOutput),
    }
  );

  const verified = verifyReconcileOutput(clothingInput, parsed);
  assert.equal(verified.length, 5);
  assert.equal(verified[0].change_type, "clarification");
  assert.equal(verified[1].change_type, "clarification");
  assert.equal(verified[2].change_type, "modification");
  assert.equal(verified[3].change_type, "addition");
  assert.equal(verified[3].requirement_id, null);
  assert.equal(verified[4].change_type, "clarification");
  assert.equal(verified[4].resolution, "not_required");
});
