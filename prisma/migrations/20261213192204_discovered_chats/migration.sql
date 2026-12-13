-- CreateTable
CREATE TABLE "DiscoveredChat" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "name" TEXT,
    "username" TEXT,
    "type" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "DiscoveredChat_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "DiscoveredChat_userId_provider_idx" ON "DiscoveredChat"("userId", "provider");

-- CreateIndex
CREATE UNIQUE INDEX "DiscoveredChat_userId_provider_chatId_key" ON "DiscoveredChat"("userId", "provider", "chatId");
