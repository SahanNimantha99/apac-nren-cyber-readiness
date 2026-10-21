-- Tools are grouped on the Tools page (online tool, self-assessment toolkit, reports) and ordered.
ALTER TABLE "Tool" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'report';
ALTER TABLE "Tool" ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0;
