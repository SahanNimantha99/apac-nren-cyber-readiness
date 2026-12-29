// Load ONLY into the disposable Next.js test server. The application never imports this file.
import assert from "node:assert/strict";
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, "127.0.0.1");
assert.equal(db.pathname, "/nren_workbook_test");
assert.equal(process.env.SITE_URL, "http://127.0.0.1:3000");
const original = globalThis.fetch;
globalThis.fetch = async function (input, init) {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== "api.groq.com") return original(input, init);
  const req = new Request(input, init);
  assert.equal(url.pathname, "/openai/v1/chat/completions");
  assert.match(req.headers.get("authorization") || "", /^Bearer gsk_(?:mock_fixture_only|synthetic_test_credential)_0+$/);
  const body = await req.json();
  const question = body.messages.at(-1).content;
  if (question.includes("provider rate window"))
    return new Response(null, { status: 429, headers: { "retry-after": "1" } });
  if (question.includes("provider outage"))
    return new Response(null, { status: 503 });
  const hasSource = body.messages.some((m) =>
    m.content.startsWith("Official excerpt [1]"),
  );
  const text = hasSource
    ? "Toolkit reference [1]."
    : "General defensive guidance.";
  const frame = (obj) =>
    new TextEncoder().encode("data: " + JSON.stringify(obj) + "\n\n");
  return new Response(
    new ReadableStream({
      start(c) {
        c.enqueue(
          frame({
            choices: [
              {
                delta: {
                  content: text,
                  reasoning: "PRIVATE_REASONING_FIXTURE",
                },
              },
            ],
          }),
        );
        if (question.includes("wait for cancellation")) {
          req.signal.addEventListener(
            "abort",
            () => c.error(new Error("Aborted")),
            { once: true },
          );
          return;
        }
        c.enqueue(
          frame({
            choices: [
              {
                delta: { content: " Review the evidence." },
                finish_reason: question.includes("sample shortened explanation") ? "length" : "stop",
              },
            ],
            x_groq: {
              usage: {
                prompt_tokens: 100,
                completion_tokens: 20,
                completion_tokens_details: { reasoning_tokens: 8 },
              },
            },
          }),
        );
        c.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
        c.close();
      },
    }),
    { headers: { "content-type": "text/event-stream" } },
  );
};
