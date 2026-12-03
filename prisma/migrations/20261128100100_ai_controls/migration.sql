-- Serialize all settings changes and admissions on this singleton.
INSERT INTO "AiSettings" ("id","profiles") SELECT 1, jsonb_build_object('FREE', p, 'PAID', p)
FROM (SELECT '{"model":"openai/gpt-oss-20b","rpm":20,"rpd":800,"tpm":6000,"tpd":160000,"userDaily":5,"concurrency":1,"chars":2000,"input":2500,"output":800,"history":3,"sections":3,"inputRate":75,"outputRate":300}'::jsonb p) defaults;
ALTER TABLE "AiSettings" ADD CHECK ("id"=1 AND "mode" IN ('FREE','PAID') AND "budgetCents">=0 AND
 ("mode"='FREE' OR ("approvedAt" IS NOT NULL AND "approvedBy" IS NOT NULL AND "budgetCents">0 AND "paidKey" IS NOT NULL)));
CREATE INDEX "AiSection_search" ON "AiSection" USING gin(to_tsvector('english', "label" || ' ' || "body"));

