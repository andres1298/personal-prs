-- Equipment per movement (issue #139) and the programming-only WOD section.
-- The new enum values are not used here: a value added with ADD VALUE must be committed first.
-- The WOD movements themselves are added by the catalog seed (npm run db:seed).

-- CreateEnum
CREATE TYPE "Equipment" AS ENUM ('NONE', 'BARBELL', 'DUMBBELL', 'KETTLEBELL', 'VEST', 'ROW', 'SKI', 'BIKE', 'AIRBIKE');

-- CreateEnum
CREATE TYPE "TargetUnit" AS ENUM ('CALORIES', 'METERS', 'TIME');

-- AlterEnum
ALTER TYPE "MeasurementType" ADD VALUE 'NONE';

-- AlterEnum
ALTER TYPE "MovementCategory" ADD VALUE 'WOD';

-- AlterTable
ALTER TABLE "Movement" ADD COLUMN     "defaultCount" SMALLINT,
ADD COLUMN     "defaultTarget" "TargetUnit",
ADD COLUMN     "equipment" "Equipment" NOT NULL DEFAULT 'NONE';

-- Every lift, shared or own, is loaded on a barbell, as the plan already assumed.
UPDATE "Movement" SET "equipment" = 'BARBELL' WHERE "category" = 'LIFT';

-- Prisma does not express CHECK constraints; keep them in migration history.
-- A default count belongs to dumbbells and kettlebells only, and a default target to machines only.
ALTER TABLE "Movement" ADD CONSTRAINT "Movement_default_count_check"
    CHECK (
        ("equipment" IN ('DUMBBELL', 'KETTLEBELL') AND ("defaultCount" IS NULL OR "defaultCount" IN (1, 2)))
        OR ("equipment" NOT IN ('DUMBBELL', 'KETTLEBELL') AND "defaultCount" IS NULL)
    );
ALTER TABLE "Movement" ADD CONSTRAINT "Movement_default_target_check"
    CHECK ("equipment" IN ('ROW', 'SKI', 'BIKE', 'AIRBIKE') OR "defaultTarget" IS NULL);
