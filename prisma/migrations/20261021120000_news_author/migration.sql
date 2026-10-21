-- News posts get a byline.
ALTER TABLE "NewsPost" ADD COLUMN "author" TEXT NOT NULL DEFAULT 'Project team';
