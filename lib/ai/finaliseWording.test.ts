import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeFinaliseWordingContent,
  validateFinaliseWordingSemantics,
  type FinaliseWordingInput,
  type FinaliseWordingOutput,
} from "./finaliseWording.ts";

const SAMPLE_INPUT: FinaliseWordingInput = {
  projectName: "Threadline e-commerce site",
  clientName: "Asha Mehta",
  overview: "Online clothing store with Razorpay payments and Google login.",
  requirements: [
    {
      id: "uuid-r1",
      req_key: "R1",
      kind: "feature",
      description: "E-commerce website for clothing brand",
      category: "confirmed",
      scope_outcome: "active",
      evidence_quote: "e-commerce website for my clothing brand",
      evidence_source: "original",
      is_new_scope: false,
    },
    {
      id: "uuid-r8",
      req_key: "R8",
      kind: "feature",
      description: "Shipping and order tracking",
      category: "missing",
      scope_outcome: "not_required",
      evidence_quote: null,
      evidence_source: "original",
      is_new_scope: false,
    },
    {
      id: "uuid-r10",
      req_key: "R10",
      kind: "decision",
      description: "Budget and brand assets",
      category: "missing",
      scope_outcome: "active",
      evidence_quote: null,
      evidence_source: "original",
      is_new_scope: false,
    },
  ],
};

test("validates proper placement of confirmed, open, and out-of-scope items", () => {
  const valid: FinaliseWordingOutput = {
    title: "Threadline e-commerce site",
    summary: "Online clothing store.",
    sections: [
      {
        heading: "Scope",
        items: [
          {
            text: "Build an e-commerce website for the clothing brand.",
            requirement_ids: ["R1"],
          },
        ],
      },
      {
        heading: "Out of scope",
        items: [
          {
            text: "Shipping and order tracking handled manually.",
            requirement_ids: ["R8"],
          },
        ],
      },
      {
        heading: "Open items",
        items: [
          {
            text: "To be confirmed: Budget and brand assets.",
            requirement_ids: ["R10"],
          },
        ],
      },
    ],
  };

  assert.equal(validateFinaliseWordingSemantics(SAMPLE_INPUT, valid), null);
  const content = normalizeFinaliseWordingContent(SAMPLE_INPUT, valid);
  assert.equal(content.sections.length, 3);
});

test("flags invented numbers or missing confirmed requirements", () => {
  const invalid: FinaliseWordingOutput = {
    title: "Threadline",
    summary: "Delivered in 99 days.",
    sections: [
      {
        heading: "Scope",
        items: [
          {
            text: "E-commerce website for clothing brand.",
            requirement_ids: ["R1"],
          },
        ],
      },
    ],
  };

  const err = validateFinaliseWordingSemantics(SAMPLE_INPUT, invalid);
  assert.ok(err && err.includes("99"));
});
