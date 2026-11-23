-- AlterTable
ALTER TABLE "NewsCandidate" ADD COLUMN     "guidKey" TEXT,
ADD COLUMN     "pendingSince" TIMESTAMP(3),
ADD COLUMN     "relatedIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "NewsTombstone" (
    "sourceId" TEXT NOT NULL,
    "urlKey" TEXT NOT NULL,
    "titleKey" TEXT NOT NULL,
    "guidKey" TEXT,
    "collectedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NewsTombstone_pkey" PRIMARY KEY ("urlKey")
);

-- CreateIndex
CREATE UNIQUE INDEX "NewsTombstone_titleKey_key" ON "NewsTombstone"("titleKey");

-- CreateIndex
CREATE UNIQUE INDEX "NewsTombstone_guidKey_key" ON "NewsTombstone"("guidKey");

-- CreateIndex
CREATE INDEX "NewsTombstone_collectedAt_idx" ON "NewsTombstone"("collectedAt");

-- CreateIndex
CREATE UNIQUE INDEX "NewsCandidate_guidKey_key" ON "NewsCandidate"("guidKey");
