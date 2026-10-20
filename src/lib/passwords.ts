import { z } from "zod";

/** bcrypt work factor: ~250 ms per hash on a typical server; raise as hardware gets faster. */
export const BCRYPT_COST = 12;

/** One password policy for sign-up, invitations and resets (NIST SP 800-63B: length over complexity). */
export const passwordSchema = z
  .string()
  .min(12, "Password must be at least 12 characters.")
  // bcrypt only uses the first 72 bytes; reject longer input instead of silently truncating it.
  .refine((s) => Buffer.byteLength(s, "utf8") <= 72, "Password must be at most 72 characters.")
  .regex(/[A-Za-z]/, "Password must include a letter.")
  .regex(/[0-9]/, "Password must include a number.");
