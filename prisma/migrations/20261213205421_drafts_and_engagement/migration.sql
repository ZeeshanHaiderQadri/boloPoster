-- AlterTable
ALTER TABLE "PostDelivery" ADD COLUMN "comments" INTEGER;
ALTER TABLE "PostDelivery" ADD COLUMN "engagementAt" DATETIME;
ALTER TABLE "PostDelivery" ADD COLUMN "likes" INTEGER;
ALTER TABLE "PostDelivery" ADD COLUMN "shares" INTEGER;
ALTER TABLE "PostDelivery" ADD COLUMN "views" INTEGER;

-- CreateTable
CREATE TABLE "Draft" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "title" TEXT,
    "content" TEXT NOT NULL DEFAULT '',
    "mode" TEXT NOT NULL DEFAULT 'post',
    "html" TEXT,
    "imageUrl" TEXT,
    "tone" TEXT,
    "platforms" TEXT NOT NULL DEFAULT '[]',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Draft_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Draft_userId_updatedAt_idx" ON "Draft"("userId", "updatedAt");
