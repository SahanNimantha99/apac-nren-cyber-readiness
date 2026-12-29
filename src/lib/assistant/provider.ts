import type { Turn } from "./admission";
import type { Profile } from "./policy";
export type Usage = { input: number; output: number; reasoning: number | null };
export class ProviderLimit extends Error {
  constructor(readonly until: Date) {
    super("Provider rate limit");
  }
}
export type Generation = {
  text?: string;
  usage?: Usage;
  done?: boolean;
  truncated?: boolean;
};
export async function* groq(
  key: string,
  p: Profile,
  messages: Turn[],
  signal: AbortSignal,
  send: typeof fetch = fetch,
): AsyncGenerator<Generation> {
  const response = await send(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal,
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: p.model,
        messages,
        stream: true,
        reasoning_effort: "low",
        include_reasoning: false,
        max_completion_tokens: p.output,
        service_tier: "on_demand",
      }),
    },
  );
  if (response.status === 429) {
    const header = response.headers.get("retry-after") || "60";
    const until = /^\d+(\.\d+)?$/.test(header)
      ? Date.now() + Number(header) * 1000
      : Date.parse(header);
    await response.body?.cancel();
    throw new ProviderLimit(
      new Date(
        Number.isFinite(until)
          ? Math.max(Date.now() + 1000, Math.min(until, Date.now() + 604800000))
          : Date.now() + 60000,
      ),
    );
  }
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error("Provider unavailable");
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "",
    finish = "";
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      buffer += next.value;
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") {
          if (!finish) throw new Error("Incomplete generation");
          if (finish !== "stop" && finish !== "length") throw new Error("Generation interrupted");
          yield { done: true, truncated: finish === "length" };
          return;
        }
        const item = JSON.parse(data);
        if (item.error) throw new Error("Provider error");
        const choice = item.choices?.[0];
        if (choice?.finish_reason) finish = choice.finish_reason;
        if (typeof choice?.delta?.content === "string")
          yield { text: choice.delta.content };
        const u = item.x_groq?.usage ?? item.usage;
        if (
          u &&
          [u.prompt_tokens, u.completion_tokens].every(
            (n) => Number.isSafeInteger(n) && n >= 0 && n < 2000000,
          )
        )
          yield {
            usage: {
              input: u.prompt_tokens,
              output: u.completion_tokens,
              reasoning: Number.isSafeInteger(
                u.completion_tokens_details?.reasoning_tokens,
              )
                ? u.completion_tokens_details.reasoning_tokens
                : null,
            },
          };
      }
      if (buffer.length > 131072) throw new Error("Malformed stream");
    }
    throw new Error("Interrupted stream");
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
