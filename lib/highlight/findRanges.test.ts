import test from "node:test";
import assert from "node:assert/strict";
import { findRanges, type HighlightInputItem } from "./findRanges.ts";

test("exact match highlights single phrase and preserves concatenation", () => {
  const original = "I need user login and product browsing.";
  const result = findRanges(original, [
    { requirementId: "R2", quote: "user login", category: "confirmed" },
  ]);

  assert.deepEqual(result.unmatchedIds, []);
  assert.equal(
    result.segments.map((s) => s.text).join(""),
    original
  );
  const highlighted = result.segments.filter((s) => s.requirementIds.length > 0);
  assert.equal(highlighted.length, 1);
  assert.equal(highlighted[0].text, "user login");
  assert.equal(highlighted[0].category, "confirmed");
  assert.deepEqual(highlighted[0].requirementIds, ["R2"]);
});

test("matches across case, collapsed whitespace, newlines, and smart quotes", () => {
  const original =
    "It should have a \u201CModern\n   UI\u201D  and\tFast   checkout.";
  const result = findRanges(original, [
    { requirementId: "R4", quote: '"modern ui"', category: "unclear" },
  ]);

  assert.deepEqual(result.unmatchedIds, []);
  assert.equal(
    result.segments.map((s) => s.text).join(""),
    original
  );
  const hit = result.segments.find((s) => s.requirementIds.includes("R4"));
  assert.ok(hit);
  assert.equal(hit.text, "\u201CModern\n   UI\u201D");
  assert.equal(hit.category, "unclear");
});

test("duplicate quote matches first occurrence only", () => {
  const original = "Need payment integration now, and payment integration later.";
  const result = findRanges(original, [
    { requirementId: "R5", quote: "payment integration", category: "unclear" },
  ]);

  assert.deepEqual(result.unmatchedIds, []);
  assert.equal(
    result.segments.map((s) => s.text).join(""),
    original
  );
  const hits = result.segments.filter((s) => s.requirementIds.includes("R5"));
  assert.equal(hits.length, 1);
  assert.equal(result.segments[0].text, "Need ");
  assert.equal(result.segments[1].text, "payment integration");
  assert.equal(
    result.segments[2].text,
    " now, and payment integration later."
  );
});

test("overlapping quotes split into non-overlapping segments with all covering requirementIds", () => {
  const original = "We need a modern UI with dark mode support.";
  const result = findRanges(original, [
    { requirementId: "R1", quote: "modern UI with dark mode", category: "confirmed" },
    { requirementId: "R4", quote: "modern UI", category: "unclear" },
  ]);

  assert.deepEqual(result.unmatchedIds, []);
  assert.equal(
    result.segments.map((s) => s.text).join(""),
    original
  );

  const first = result.segments.find((s) => s.text === "modern UI");
  assert.ok(first);
  assert.deepEqual(first.requirementIds, ["R1", "R4"]);
  assert.equal(first.category, "unclear");

  const tail = result.segments.find((s) => s.text === " with dark mode");
  assert.ok(tail);
  assert.deepEqual(tail.requirementIds, ["R1"]);
  assert.equal(tail.category, "confirmed");
});

test("absent quote returns no range and records requirementId in unmatchedIds", () => {
  const original = "Simple landing page.";
  const result = findRanges(original, [
    { requirementId: "R9", quote: "shopping cart", category: "confirmed" },
  ]);

  assert.deepEqual(result.unmatchedIds, ["R9"]);
  assert.equal(
    result.segments.map((s) => s.text).join(""),
    original
  );
  assert.equal(result.segments.length, 1);
  assert.deepEqual(result.segments[0].requirementIds, []);
  assert.equal(result.segments[0].category, null);
});

test("sample request highlights six phrases and preserves byte-identical concatenation", () => {
  const sample =
    "I need an e-commerce website for my clothing brand. It should have a modern UI, user login, product browsing and payment integration. It should be completed as soon as possible.";
  const items: HighlightInputItem[] = [
    {
      requirementId: "R1",
      quote: "e-commerce website for my clothing brand",
      category: "confirmed",
    },
    { requirementId: "R2", quote: "user login", category: "confirmed" },
    { requirementId: "R3", quote: "product browsing", category: "confirmed" },
    { requirementId: "R4", quote: "modern UI", category: "unclear" },
    { requirementId: "R5", quote: "payment integration", category: "unclear" },
    {
      requirementId: "R6",
      quote: "completed as soon as possible",
      category: "unclear",
    },
  ];

  const result = findRanges(sample, items);
  assert.deepEqual(result.unmatchedIds, []);
  assert.equal(
    result.segments.map((s) => s.text).join(""),
    sample
  );
  const highlighted = result.segments.filter((s) => s.requirementIds.length > 0);
  assert.equal(highlighted.length, 6);
});
