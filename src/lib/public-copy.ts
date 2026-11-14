/** Remove retired wording from existing editorial records without rewriting the database. */
export function currentPublicCopy(text: string) {
  return text.replace(/\s*Preliminary until the Phase 4 analysis(?: is final)?\.?/gi, "")
    .replace(/an ISIF Asia Fellowship project/gi, "a project")
    .replace(/ISIF Asia Fellowship/gi, "");
}
