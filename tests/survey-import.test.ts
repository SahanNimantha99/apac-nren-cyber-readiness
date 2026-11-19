import assert from "node:assert/strict";
import test from "node:test";
import coding from "../src/lib/survey-coding-2026.json";
import { codedSurveyAnswer, normalizeSurveyAnswer, selectSurveyLevel, participationMessage } from "../src/lib/survey-import-policy";

test("the 13 reviewed coding decisions are valid and keyed without raw survey text", () => {
  assert.equal(Object.keys(coding).length, 13);
  for (const [key, entry] of Object.entries(coding)) {
    assert.match(key, /^[a-f0-9]{64}$/);
    assert.ok(Number.isInteger(entry.level) && entry.level >= 1 && entry.level <= 5);
    assert.ok(entry.reason.length > 20);
  }
  assert.equal(normalizeSurveyAnswer("  We’re  TESTING\n"), "we're testing");
  assert.equal(codedSurveyAnswer("1.1", "An unknown answer must not receive a guessed score"), undefined);
});

test("LEARN selects the highest answered level per question; missing answers invent no score", () => {
  assert.equal(selectSurveyLevel("learn", [2, 4]), 4);
  assert.equal(selectSurveyLevel("learn", [4, 2]), 4);
  assert.equal(selectSurveyLevel("another-nren", [2, 4]), 2);
  assert.equal(selectSurveyLevel("learn", []), null);
});

test("missing surveys and submitted but unpublished results have different messages", () => {
  assert.equal(participationMessage(), "Survey not submitted");
  assert.equal(participationMessage({status: "DRAFT"}), "Survey not submitted");
  for (const status of ["SUBMITTED", "APPROVED", "RETURNED"]) {
    assert.equal(participationMessage({status}), "Survey submitted; results not published");
  }
  assert.equal(participationMessage({status:"DRAFT", submittedAt:new Date()}), "Survey submitted; results not published");
});
