-- CreateTable
CREATE TABLE "ToolAccess" (
    "id" TEXT NOT NULL,
    "requestKey" TEXT,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "ipExpiresAt" TIMESTAMPTZ(3),
    "toolId" TEXT,
    "toolKey" TEXT NOT NULL,
    "toolName" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "authenticated" BOOLEAN NOT NULL,
    "userId" TEXT,
    "accountKey" TEXT,
    "name" TEXT,
    "email" TEXT,
    "nren" TEXT,
    "role" TEXT,
    "ip" TEXT,
    "countryCode" TEXT,
    "country" TEXT,
    "region" TEXT,
    "city" TEXT,
    "browser" TEXT,
    "browserVersion" TEXT,
    "os" TEXT,
    "osVersion" TEXT,
    "device" TEXT NOT NULL,

    CONSTRAINT "ToolAccess_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ToolAccess_requestKey_key" ON "ToolAccess"("requestKey");

-- CreateIndex
CREATE INDEX "ToolAccess_at_id_idx" ON "ToolAccess"("at", "id");

-- CreateIndex
CREATE INDEX "ToolAccess_accountKey_at_idx" ON "ToolAccess"("accountKey", "at");

-- CreateIndex
CREATE INDEX "ToolAccess_toolKey_at_idx" ON "ToolAccess"("toolKey", "at");

-- CreateIndex
CREATE INDEX "ToolAccess_country_at_idx" ON "ToolAccess"("country", "at");

-- CreateIndex
CREATE INDEX "ToolAccess_ip_idx" ON "ToolAccess"("ip");

-- CreateIndex
CREATE INDEX "ToolAccess_ipExpiresAt_idx" ON "ToolAccess"("ipExpiresAt");

-- CreateIndex
CREATE INDEX "ToolAccess_expiresAt_idx" ON "ToolAccess"("expiresAt");

-- AddForeignKey
ALTER TABLE "ToolAccess" ADD CONSTRAINT "ToolAccess_toolId_fkey" FOREIGN KEY ("toolId") REFERENCES "Tool"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ToolAccess" ADD CONSTRAINT "ToolAccess_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

