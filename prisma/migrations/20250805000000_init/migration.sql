-- CreateEnum
CREATE TYPE "ingestion_status" AS ENUM ('running', 'success', 'partial', 'failed');

-- CreateTable
CREATE TABLE "makes" (
    "make_id" INTEGER NOT NULL,
    "make_name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "makes_pkey" PRIMARY KEY ("make_id")
);

-- CreateTable
CREATE TABLE "vehicle_types" (
    "type_id" INTEGER NOT NULL,
    "type_name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vehicle_types_pkey" PRIMARY KEY ("type_id")
);

-- CreateTable
CREATE TABLE "make_vehicle_types" (
    "make_id" INTEGER NOT NULL,
    "type_id" INTEGER NOT NULL,

    CONSTRAINT "make_vehicle_types_pkey" PRIMARY KEY ("make_id","type_id")
);

-- CreateTable
CREATE TABLE "ingestion_runs" (
    "id" TEXT NOT NULL,
    "status" "ingestion_status" NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),
    "makes_ingested" INTEGER NOT NULL DEFAULT 0,
    "types_ingested" INTEGER NOT NULL DEFAULT 0,
    "failed_make_ids" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "error_message" TEXT,

    CONSTRAINT "ingestion_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "makes_make_name_idx" ON "makes"("make_name");

-- CreateIndex
CREATE INDEX "vehicle_types_type_name_idx" ON "vehicle_types"("type_name");

-- CreateIndex
CREATE INDEX "make_vehicle_types_type_id_idx" ON "make_vehicle_types"("type_id");

-- CreateIndex
CREATE INDEX "ingestion_runs_status_started_at_idx" ON "ingestion_runs"("status", "started_at" DESC);

-- CreateIndex
CREATE INDEX "ingestion_runs_started_at_idx" ON "ingestion_runs"("started_at" DESC);

-- AddForeignKey
ALTER TABLE "make_vehicle_types" ADD CONSTRAINT "make_vehicle_types_make_id_fkey" FOREIGN KEY ("make_id") REFERENCES "makes"("make_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "make_vehicle_types" ADD CONSTRAINT "make_vehicle_types_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "vehicle_types"("type_id") ON DELETE CASCADE ON UPDATE CASCADE;

