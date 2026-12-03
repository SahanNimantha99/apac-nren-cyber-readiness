import { z } from "zod";
import { db } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import { getCurrentUser } from "@/lib/session";
import { reserve } from "@/lib/assistant/admission";
import { AssistantError, cost } from "@/lib/assistant/policy";
import { groq, ProviderLimit, type Usage } from "@/lib/assistant/provider";
export const runtime = "nodejs";
const schema = z
  .object({
    id: z.uuid(),
    question: z.string().min(1).max(16000),
    conversationId: z.string().cuid().optional(),
  })
  .strict();
async function body(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) throw new AssistantError("Missing request.");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > 100000) {
        await reader.cancel();
        throw new AssistantError("Request too large.", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    return schema.parse(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  } catch {
    throw new AssistantError("Invalid assistant request.");
  }
}
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Sign in to continue.", { status: 401 });
  if (
    req.headers.get("origin") !==
      new URL(process.env.SITE_URL || req.url).origin ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return new Response("Invalid origin or content type.", { status: 403 });
  try {
    const data = await body(req),
      job = await reserve(
        user.id,
        data.id,
        data.question.trim(),
        data.conversationId,
      );
    const stop = new AbortController(),
      signal = AbortSignal.any([
        stop.signal,
        req.signal,
        AbortSignal.timeout(75000),
      ]);
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (event: object) => {
          if (!stop.signal.aborted)
            controller.enqueue(
              new TextEncoder().encode(JSON.stringify(event) + "\n"),
            );
        };
        let answer = "",
          status = "INTERRUPTED",
          usage: Usage | undefined,
          notice = "Generation interrupted. You can retry.";
        try {
          send({ conversationId: job.conversationId, sources: job.sources });
          for await (const part of groq(
            decrypt(job.credential),
            job.p,
            job.turns,
            signal,
          )) {
            if (part.text) {
              answer += part.text;
              if (answer.length > job.p.output * 32 + 4096)
                throw new Error("Response too large");
              send({ text: part.text });
            }
            if (part.usage) usage = part.usage;
            if (part.done && answer.trim()) {
              status = part.truncated ? "LIMIT" : "COMPLETE";
              notice = part.truncated
                ? "Response stopped at the completion limit."
                : "";
            }
          }
        } catch (e) {
          if (e instanceof ProviderLimit) {
            status = "RATE_LIMITED";
            notice = "Groq is rate limited. Try after " + e.until.toISOString();
            await db.aiSettings
              .updateMany({
                where: {
                  id: 1,
                  OR: [{ retryAfter: null }, { retryAfter: { lt: e.until } }],
                },
                data: { retryAfter: e.until },
              })
              .catch(() => {});
          } else if (signal.aborted)
            notice = "Generation stopped or timed out.";
        } finally {
          try {
            await db.$transaction([
              db.aiMessage.updateMany({
                where: { id: job.id },
                data: { answer, status },
              }),
              db.aiUsage.update({
                where: { id: job.id },
                data: {
                  status,
                  finishedAt: new Date(),
                  ...(usage
                    ? {
                        input: usage.input,
                        output: usage.output,
                        reasoning: usage.reasoning,
                        tokens: usage.input + usage.output,
                        costMicros: cost(job.p, usage.input, usage.output),
                      }
                    : {}),
                },
              }),
            ]);
            send({ status, notice, sources: job.sources });
          } catch {
            try {
              send({
                status: "INTERRUPTED",
                notice:
                  "Could not confirm the saved answer. Refresh before retrying.",
              });
            } catch {}
          }
          if (!stop.signal.aborted) controller.close();
        }
      },
      cancel() {
        stop.abort();
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "application/x-ndjson",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return new Response(
      e instanceof AssistantError
        ? e.message
        : "Assistant temporarily unavailable.",
      { status: e instanceof AssistantError ? e.status : 503 },
    );
  }
}
