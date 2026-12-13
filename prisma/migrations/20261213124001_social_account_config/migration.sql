-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_SocialAccount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "accountName" TEXT,
    "accountHandle" TEXT,
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT,
    "expiresAt" DATETIME,
    "tokenContext" TEXT NOT NULL DEFAULT 'user',
    "pageId" TEXT,
    "config" TEXT NOT NULL DEFAULT '{}',
    "scope" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SocialAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_SocialAccount" ("accessToken", "accountHandle", "accountName", "createdAt", "expiresAt", "id", "pageId", "provider", "providerAccountId", "refreshToken", "scope", "tokenContext", "updatedAt", "userId") SELECT "accessToken", "accountHandle", "accountName", "createdAt", "expiresAt", "id", "pageId", "provider", "providerAccountId", "refreshToken", "scope", "tokenContext", "updatedAt", "userId" FROM "SocialAccount";
DROP TABLE "SocialAccount";
ALTER TABLE "new_SocialAccount" RENAME TO "SocialAccount";
CREATE INDEX "SocialAccount_provider_idx" ON "SocialAccount"("provider");
CREATE INDEX "SocialAccount_userId_idx" ON "SocialAccount"("userId");
CREATE UNIQUE INDEX "SocialAccount_provider_providerAccountId_key" ON "SocialAccount"("provider", "providerAccountId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
