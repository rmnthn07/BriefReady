import test from "node:test";
import assert from "node:assert/strict";
import { runAnalyseWithCaller } from "./analyse.ts";
import { AiValidationError } from "./pipeline.ts";

test("downgrades fabricated quote to Missing and returns a warning", async () => {
  const original = "I need user login and product browsing.";

  const mockedPayload = JSON.stringify({
    overview: "User login and product browsing.",
    requirements: [
      {
        kind: "feature",
        description: "User login",
        category: "confirmed",
        evidence_quote: "user login",
        clarification_note: null,
      },
      {
        kind: "feature",
        description: "Mobile push notifications",
        category: "confirmed",
        evidence_quote: "push notifications every hour",
        clarification_note: null,
      },
    ],
    vague_terms: [],
    unresolved_decisions: [],
  });

  const result = await runAnalyseWithCaller(original, async () => mockedPayload);

  assert.equal(result.requirements.length, 2);
  assert.equal(result.requirements[0].req_key, "R1");
  assert.equal(result.requirements[0].category, "confirmed");
  assert.equal(result.requirements[0].evidence_quote, "user login");

  assert.equal(result.requirements[1].req_key, "R2");
  assert.equal(result.requirements[1].category, "missing");
  assert.equal(result.requirements[1].evidence_quote, null);
  assert.ok(result.requirements[1].clarification_note);
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /moved to Missing/i);
});

test("retries once and throws AiValidationError when model fails twice (nothing written)", async () => {
  let calls = 0;
  let dbWritten = false;

  await assert.rejects(
    async () => {
      await runAnalyseWithCaller("Need a website.", async () => {
        calls += 1;
        return "not valid json at all";
      });
      dbWritten = true;
    },
    (err: unknown) => {
      assert.ok(err instanceof AiValidationError);
      assert.equal(err.attempts, 2);
      return true;
    }
  );

  assert.equal(calls, 2);
  assert.equal(dbWritten, false);
});
