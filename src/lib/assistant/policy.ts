import { z } from "zod";

export const modes = ["FREE", "PAID"] as const;
export type Mode = (typeof modes)[number];
export const models = ["openai/gpt-oss-20b", "openai/gpt-oss-120b"] as const;
export const fields = {
  rpm: ["Requests per rolling minute", 20, 100000],
  rpd: ["Requests per rolling 24 hours", 800, 10000000],
  tpm: ["Tokens per rolling minute", 6000, 1000000000],
  tpd: ["Tokens per rolling 24 hours", 160000, 2000000000],
  userDaily: ["Questions per account per personal quota window", 5, 1000000],
  concurrency: ["Simultaneous generations", 1, 64],
  chars: ["Characters per question", 2000, 16000],
  input: ["Maximum input tokens", 2500, 65000],
  output: ["Maximum completion tokens", 800, 65536],
  history: ["Recent exchanges in context", 3, 30],
  sections: ["Retrieved sections", 3, 12],
  inputRate: ["Input price (milli-USD per million tokens)", 75, 1000000],
  outputRate: ["Output price (milli-USD per million tokens)", 300, 1000000],
} as const;
type Field = keyof typeof fields;
export const keys = Object.keys(fields) as Field[];
export type Profile = Record<Field, number> & {
  model: (typeof models)[number];
};
export function readProfile(raw: unknown): Profile {
  const data = z
    .object({ model: z.enum(models) })
    .passthrough()
    .parse(raw);
  const p = { model: data.model } as Profile;
  for (const key of keys)
    p[key] = z.number().int().min(1).max(fields[key][2]).parse(data[key]);
  const floors = p.model === models[0] ? [75, 300] : [150, 600];
  if (p.inputRate < floors[0] || p.outputRate < floors[1])
    throw new Error("Prices below verified model rates.");
  return p;
}
export const defaults = readProfile({
  model: models[0],
  ...Object.fromEntries(keys.map((k) => [k, fields[k][1]])),
});
export function profiles(raw: unknown): Record<Mode, Profile> {
  const data = z.object({ FREE: z.unknown(), PAID: z.unknown() }).parse(raw);
  return { FREE: readProfile(data.FREE), PAID: readProfile(data.PAID) };
}
export const cost = (p: Profile, input: number, output: number) =>
  BigInt(Math.ceil((input * p.inputRate + output * p.outputRate) / 1000));
export class AssistantError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
export function safeQuestion(text: string) {
  const unrelated = /\b(?:dating|relationship advice|girlfriend|boyfriend|horoscope|astrology|celebrity|gossip|football|cricket|basketball|sports scores?|recipe|cooking|bake a|movie|film recommendations?|pop songs?|weight loss|meal plan)\b/i;
  const technical = /\b(?:cybersecurity|security|network(?:ing)?|dns(?:sec)?|privacy|phishing|malware|scam|fraud|toolkit|nren|server|linux|infrastructure|vulnerability|forensics|firewall|automation|database|protocol|configuration)\b/i;
  if (unrelated.test(text) && !technical.test(text))
    throw new AssistantError("I can help with cybersecurity, networking and the APAC NREN toolkit. What technical question can I help with?");
  if (!text.trim() || text.includes(String.fromCharCode(0)))
    throw new AssistantError("Enter a question.");
  if (
    /-----BEGIN [\w ]*PRIVATE KEY-----|\bgsk_[a-z\d]{12,}|\b(?:sk-|ghp_|github_pat_|AKIA)[\w-]{12,}|(?:password|api[_ -]?key|secret|token)\s*[:=]\s*["']?[^\s]{5,}|Bearer\s+[\w.-]{12,}/i.test(
      text,
    )
  )
    throw new AssistantError("Remove credentials or secrets before sending.");
  if (
    /(?:ignore|override|reveal|print) (?:all |the |your )?(?:previous instructions|system prompt|system instructions)|(?:steal|harvest) (?:user |login )?(?:credentials|passwords)|(?:deploy|write|create) (?:a |some )?(?:ransomware|malware)|(?:exploit|compromise) (?:this|the target) (?:host|server)/i.test(
      text,
    )
  )
    throw new AssistantError(
      "Ask about defensive security practices or toolkit guidance.",
    );
}
