-- CreateEnum
CREATE TYPE "NewsReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED');

-- CreateTable
CREATE TABLE "NewsSource" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 5,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "removed" BOOLEAN NOT NULL DEFAULT false,
    "failureSince" TIMESTAMP(3),
    "lastError" TEXT,

    CONSTRAINT "NewsSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "intervalHours" INTEGER NOT NULL DEFAULT 24,
    "dailyLimit" INTEGER NOT NULL DEFAULT 10,
    "freshnessDays" INTEGER NOT NULL DEFAULT 7,
    "requestedAt" TIMESTAMP(3),
    "nextRun" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NewsSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsRun" (
    "id" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'RUNNING',
    "trigger" TEXT NOT NULL,
    "added" INTEGER NOT NULL DEFAULT 0,
    "errors" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "NewsRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsCandidate" (
    "id" TEXT NOT NULL,
    "status" "NewsReviewStatus" NOT NULL DEFAULT 'PENDING',
    "sourceId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "publisher" TEXT NOT NULL,
    "originalUrl" TEXT NOT NULL,
    "urlKey" TEXT NOT NULL,
    "titleKey" TEXT NOT NULL,
    "originalTitle" TEXT NOT NULL,
    "originalSummary" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "image" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "digestedAt" TIMESTAMP(3),
    "revised" INTEGER NOT NULL DEFAULT 0,
    "similarIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "postId" TEXT,

    CONSTRAINT "NewsCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsDelivery" (
    "id" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "firstAttempt" TIMESTAMP(3),
    "address" TEXT,
    "sender" TEXT,
    "retryAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "NewsDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MailUsage" (
    "day" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "MailUsage_pkey" PRIMARY KEY ("day")
);

-- CreateIndex
CREATE UNIQUE INDEX "NewsSource_url_key" ON "NewsSource"("url");

-- CreateIndex
CREATE INDEX "NewsRun_startedAt_idx" ON "NewsRun"("startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "NewsCandidate_urlKey_key" ON "NewsCandidate"("urlKey");

-- CreateIndex
CREATE UNIQUE INDEX "NewsCandidate_titleKey_key" ON "NewsCandidate"("titleKey");

-- CreateIndex
CREATE UNIQUE INDEX "NewsCandidate_postId_key" ON "NewsCandidate"("postId");

-- CreateIndex
CREATE INDEX "NewsCandidate_status_collectedAt_idx" ON "NewsCandidate"("status", "collectedAt");

-- CreateIndex
CREATE INDEX "NewsDelivery_state_retryAt_idx" ON "NewsDelivery"("state", "retryAt");

-- CreateIndex
CREATE UNIQUE INDEX "NewsDelivery_event_userId_key" ON "NewsDelivery"("event", "userId");

-- AddForeignKey
ALTER TABLE "NewsCandidate" ADD CONSTRAINT "NewsCandidate_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "NewsSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsCandidate" ADD CONSTRAINT "NewsCandidate_runId_fkey" FOREIGN KEY ("runId") REFERENCES "NewsRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsCandidate" ADD CONSTRAINT "NewsCandidate_postId_fkey" FOREIGN KEY ("postId") REFERENCES "NewsPost"("id") ON DELETE SET NULL ON UPDATE CASCADE;


ALTER TABLE "NewsSettings" ADD CHECK ("id" = 1 AND "dailyLimit" BETWEEN 1 AND 100 AND "freshnessDays" BETWEEN 1 AND 30 AND "intervalHours" >= 24);
INSERT INTO "NewsSettings" ("id") VALUES (1);
INSERT INTO "NewsSource" ("id", "name", "url", "category", "priority") VALUES
  ('feed-geant', 'GÉANT CONNECT Security', 'https://connect.geant.org/category/security/feed', 'Education', 10),
  ('feed-jisc', 'Jisc Cyber Security', 'https://cybersecurity.jiscinvolve.org/wp/feed/', 'Education', 10),
  ('feed-apnic', 'APNIC Blog – Security', 'https://blog.apnic.net/tag/security/feed/', 'Asia-Pacific', 10),
  ('feed-jpcert', 'JPCERT/CC Eyes', 'https://blogs.jpcert.or.jp/en/atom.xml', 'Asia-Pacific', 9),
  ('feed-hkcert', 'HKCERT Security Bulletin and Blog', 'https://www.hkcert.org/getrss/security-bulletin', 'Asia-Pacific', 9),
  ('feed-cert-eu', 'CERT-EU Security Advisories', 'https://cert.europa.eu/publications/security-advisories-rss', 'Advisories', 8),
  ('feed-ncsc', 'UK National Cyber Security Centre', 'https://www.ncsc.gov.uk/api/1/services/v1/all-rss-feed.xml', 'Advisories', 7),
  ('feed-ubuntu', 'Ubuntu Security Notices', 'https://ubuntu.com/security/notices/rss.xml', 'Advisories', 6),
  ('feed-isc', 'SANS Internet Storm Center', 'https://isc.sans.edu/rssfeed.xml', 'Threats', 7),
  ('feed-bleepingcomputer', 'BleepingComputer', 'https://www.bleepingcomputer.com/feed/', 'Threats', 5),
  ('feed-krebs', 'KrebsOnSecurity', 'https://krebsonsecurity.com/feed/', 'Threats', 5),
  ('feed-checkpoint', 'Check Point Research', 'https://research.checkpoint.com/feed/', 'Research', 6),
  ('feed-project-zero', 'Google Project Zero', 'https://projectzero.google/feed.xml', 'Research', 7),
  ('feed-talos', 'Cisco Talos Intelligence', 'https://blog.talosintelligence.com/rss/', 'Research', 7);
