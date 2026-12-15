-- Hand-written (flagged in the PR): the vector(1536) columns below need pgvector.
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateEnum
CREATE TYPE "Aspect" AS ENUM ('FOOD', 'SERVICE', 'WAIT_TIME', 'VALUE', 'NOISE', 'CLEANLINESS', 'PORTIONS', 'ATMOSPHERE', 'STAFF', 'OTHER');

-- CreateEnum
CREATE TYPE "Sentiment" AS ENUM ('POSITIVE', 'NEGATIVE');

-- CreateTable
CREATE TABLE "ReviewSummary" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "headline" TEXT NOT NULL,
    "loved" TEXT[],
    "watchOut" TEXT[],
    "summarisedCount" INTEGER NOT NULL,
    "totalCount" INTEGER NOT NULL,
    "lastReviewAt" TIMESTAMP(3) NOT NULL,
    "sourceHash" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "generatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReviewSummary_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BranchEmbedding" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "embedding" vector(1536) NOT NULL,
    "sourceHash" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BranchEmbedding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewEmbedding" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "embedding" vector(1536) NOT NULL,
    "model" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReviewEmbedding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewMention" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "aspect" "Aspect" NOT NULL,
    "sentiment" "Sentiment" NOT NULL,
    "detail" TEXT,
    "reviewCreatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReviewMention_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BranchInsight" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "summary" TEXT NOT NULL,
    "praise" JSONB NOT NULL,
    "complaints" JSONB NOT NULL,
    "generatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BranchInsight_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReviewSummary_restaurantId_idx" ON "ReviewSummary"("restaurantId");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewSummary_branchId_restaurantId_key" ON "ReviewSummary"("branchId", "restaurantId");

-- CreateIndex
CREATE INDEX "BranchEmbedding_restaurantId_idx" ON "BranchEmbedding"("restaurantId");

-- CreateIndex
CREATE UNIQUE INDEX "BranchEmbedding_branchId_restaurantId_key" ON "BranchEmbedding"("branchId", "restaurantId");

-- CreateIndex
CREATE INDEX "ReviewEmbedding_branchId_restaurantId_idx" ON "ReviewEmbedding"("branchId", "restaurantId");

-- CreateIndex
CREATE INDEX "ReviewEmbedding_restaurantId_idx" ON "ReviewEmbedding"("restaurantId");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewEmbedding_reviewId_restaurantId_key" ON "ReviewEmbedding"("reviewId", "restaurantId");

-- CreateIndex
CREATE INDEX "ReviewMention_reviewId_restaurantId_idx" ON "ReviewMention"("reviewId", "restaurantId");

-- CreateIndex
CREATE INDEX "ReviewMention_branchId_restaurantId_idx" ON "ReviewMention"("branchId", "restaurantId");

-- CreateIndex
CREATE INDEX "ReviewMention_restaurantId_branchId_reviewCreatedAt_idx" ON "ReviewMention"("restaurantId", "branchId", "reviewCreatedAt");

-- CreateIndex
CREATE INDEX "BranchInsight_branchId_restaurantId_idx" ON "BranchInsight"("branchId", "restaurantId");

-- CreateIndex
CREATE INDEX "BranchInsight_restaurantId_periodStart_idx" ON "BranchInsight"("restaurantId", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "BranchInsight_branchId_periodStart_key" ON "BranchInsight"("branchId", "periodStart");

-- AddForeignKey
ALTER TABLE "ReviewSummary" ADD CONSTRAINT "ReviewSummary_branchId_restaurantId_fkey" FOREIGN KEY ("branchId", "restaurantId") REFERENCES "Branch"("id", "restaurantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewSummary" ADD CONSTRAINT "ReviewSummary_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchEmbedding" ADD CONSTRAINT "BranchEmbedding_branchId_restaurantId_fkey" FOREIGN KEY ("branchId", "restaurantId") REFERENCES "Branch"("id", "restaurantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchEmbedding" ADD CONSTRAINT "BranchEmbedding_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewEmbedding" ADD CONSTRAINT "ReviewEmbedding_reviewId_restaurantId_fkey" FOREIGN KEY ("reviewId", "restaurantId") REFERENCES "Review"("id", "restaurantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewEmbedding" ADD CONSTRAINT "ReviewEmbedding_branchId_restaurantId_fkey" FOREIGN KEY ("branchId", "restaurantId") REFERENCES "Branch"("id", "restaurantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewEmbedding" ADD CONSTRAINT "ReviewEmbedding_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewMention" ADD CONSTRAINT "ReviewMention_reviewId_restaurantId_fkey" FOREIGN KEY ("reviewId", "restaurantId") REFERENCES "Review"("id", "restaurantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewMention" ADD CONSTRAINT "ReviewMention_branchId_restaurantId_fkey" FOREIGN KEY ("branchId", "restaurantId") REFERENCES "Branch"("id", "restaurantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewMention" ADD CONSTRAINT "ReviewMention_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchInsight" ADD CONSTRAINT "BranchInsight_branchId_restaurantId_fkey" FOREIGN KEY ("branchId", "restaurantId") REFERENCES "Branch"("id", "restaurantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchInsight" ADD CONSTRAINT "BranchInsight_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written (flagged in the PR): HNSW indexes for nearest-neighbour search,
-- with cosine distance (the <=> operator), the usual choice for OpenAI vectors.
-- Each index covers one embedding model, because vectors from different models
-- can't be compared. A search filters on that model, written into the SQL as a
-- constant, so Postgres can use the index; vectorSearch() does this (CLAUDE.md).
-- Partial on purpose: Prisma can't declare an HNSW index and would drop a plain
-- one in the next migration, but it leaves partial indexes alone.
CREATE INDEX "BranchEmbedding_embedding_hnsw_idx" ON "BranchEmbedding" USING hnsw ("embedding" vector_cosine_ops) WHERE "model" = 'text-embedding-3-small';

CREATE INDEX "ReviewEmbedding_embedding_hnsw_idx" ON "ReviewEmbedding" USING hnsw ("embedding" vector_cosine_ops) WHERE "model" = 'text-embedding-3-small';
