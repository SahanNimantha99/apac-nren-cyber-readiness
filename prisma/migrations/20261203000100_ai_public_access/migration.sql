-- AlterTable
ALTER TABLE "AiSettings" ADD COLUMN     "audience" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "publicEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "widgetEnabled" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "AiConversation" ADD COLUMN     "guestId" TEXT,
ALTER COLUMN "ownerId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "AiUsage" ADD COLUMN     "anonymous" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "guestId" TEXT,
ADD COLUMN     "networkKey" TEXT;

-- CreateTable
CREATE TABLE "AiAccessHold" (
    "subject" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiAccessHold_pkey" PRIMARY KEY ("subject")
);

-- CreateIndex
CREATE INDEX "AiAccessHold_expiresAt_idx" ON "AiAccessHold"("expiresAt");

-- CreateIndex
CREATE INDEX "AiConversation_guestId_updatedAt_idx" ON "AiConversation"("guestId", "updatedAt");

-- CreateIndex
CREATE INDEX "AiUsage_guestId_createdAt_idx" ON "AiUsage"("guestId", "createdAt");

-- CreateIndex
CREATE INDEX "AiUsage_networkKey_createdAt_idx" ON "AiUsage"("networkKey", "createdAt");

-- CreateIndex
CREATE INDEX "AiUsage_anonymous_createdAt_idx" ON "AiUsage"("anonymous", "createdAt");

ALTER TABLE "AiConversation" ADD CHECK (num_nonnulls("ownerId","guestId")=1);

ALTER TABLE "AiUsage" ADD COLUMN "providerError" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "AiLimitDay" (
    "day" DATE NOT NULL,
    "anonymous" BOOLEAN NOT NULL,
    "denied" INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY ("day", "anonymous")
);

CREATE INDEX "NewsCandidate_status_publishedAt_id_idx" ON "NewsCandidate" ("status","publishedAt" DESC,"id");
