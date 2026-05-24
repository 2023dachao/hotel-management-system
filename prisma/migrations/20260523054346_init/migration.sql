-- CreateEnum
CREATE TYPE "employee_status" AS ENUM ('active', 'inactive', 'locked');

-- CreateEnum
CREATE TYPE "role_status" AS ENUM ('active', 'inactive');

-- CreateEnum
CREATE TYPE "room_type_status" AS ENUM ('active', 'inactive');

-- CreateEnum
CREATE TYPE "room_operational_status" AS ENUM ('active', 'inactive');

-- CreateEnum
CREATE TYPE "room_clean_status" AS ENUM ('clean', 'dirty', 'cleaning');

-- CreateTable
CREATE TABLE "employees" (
    "employee_id" UUID NOT NULL,
    "employee_name" VARCHAR(50) NOT NULL,
    "login_name" VARCHAR(50) NOT NULL,
    "phone" VARCHAR(30),
    "password_hash" TEXT NOT NULL,
    "status" "employee_status" NOT NULL DEFAULT 'active',
    "password_reset_required" BOOLEAN NOT NULL DEFAULT true,
    "failed_login_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(6),
    "last_login_at" TIMESTAMPTZ(6),
    "remark" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "employees_pkey" PRIMARY KEY ("employee_id")
);

-- CreateTable
CREATE TABLE "roles" (
    "role_id" UUID NOT NULL,
    "role_name" VARCHAR(50) NOT NULL,
    "description" TEXT,
    "data_scope" VARCHAR(30) NOT NULL DEFAULT 'all',
    "status" "role_status" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("role_id")
);

-- CreateTable
CREATE TABLE "employee_roles" (
    "employee_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_roles_pkey" PRIMARY KEY ("employee_id","role_id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "permission_code" VARCHAR(80) NOT NULL,
    "module_code" VARCHAR(40) NOT NULL,
    "action_code" VARCHAR(40) NOT NULL,
    "description" VARCHAR(200),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("permission_code")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role_id" UUID NOT NULL,
    "permission_code" VARCHAR(80) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id","permission_code")
);

-- CreateTable
CREATE TABLE "room_types" (
    "room_type_id" UUID NOT NULL,
    "room_type_code" VARCHAR(30),
    "room_type_name" VARCHAR(80) NOT NULL,
    "base_price" DECIMAL(12,2) NOT NULL,
    "max_occupancy" INTEGER NOT NULL DEFAULT 2,
    "bed_type" VARCHAR(100),
    "area_sqm" DECIMAL(8,2),
    "breakfast_policy" VARCHAR(30) NOT NULL DEFAULT 'none',
    "status" "room_type_status" NOT NULL DEFAULT 'active',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "room_types_pkey" PRIMARY KEY ("room_type_id")
);

-- CreateTable
CREATE TABLE "rooms" (
    "room_id" UUID NOT NULL,
    "room_type_id" UUID NOT NULL,
    "room_no" VARCHAR(30) NOT NULL,
    "building" VARCHAR(50),
    "floor" VARCHAR(20),
    "direction" VARCHAR(50),
    "operational_status" "room_operational_status" NOT NULL DEFAULT 'active',
    "clean_status" "room_clean_status" NOT NULL DEFAULT 'clean',
    "remark" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rooms_pkey" PRIMARY KEY ("room_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "employees_login_name_key" ON "employees"("login_name");

-- CreateIndex
CREATE UNIQUE INDEX "employees_phone_key" ON "employees"("phone");

-- CreateIndex
CREATE INDEX "employees_status_idx" ON "employees"("status");

-- CreateIndex
CREATE INDEX "employees_employee_name_idx" ON "employees"("employee_name");

-- CreateIndex
CREATE UNIQUE INDEX "roles_role_name_key" ON "roles"("role_name");

-- CreateIndex
CREATE INDEX "roles_status_idx" ON "roles"("status");

-- CreateIndex
CREATE INDEX "employee_roles_role_id_idx" ON "employee_roles"("role_id");

-- CreateIndex
CREATE INDEX "permissions_module_code_action_code_idx" ON "permissions"("module_code", "action_code");

-- CreateIndex
CREATE INDEX "role_permissions_permission_code_idx" ON "role_permissions"("permission_code");

-- CreateIndex
CREATE UNIQUE INDEX "room_types_room_type_code_key" ON "room_types"("room_type_code");

-- CreateIndex
CREATE UNIQUE INDEX "room_types_room_type_name_key" ON "room_types"("room_type_name");

-- CreateIndex
CREATE INDEX "room_types_status_sort_order_idx" ON "room_types"("status", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "rooms_room_no_key" ON "rooms"("room_no");

-- CreateIndex
CREATE INDEX "rooms_room_type_id_idx" ON "rooms"("room_type_id");

-- CreateIndex
CREATE INDEX "rooms_operational_status_clean_status_idx" ON "rooms"("operational_status", "clean_status");

-- CreateIndex
CREATE INDEX "rooms_floor_idx" ON "rooms"("floor");

-- CreateIndex
CREATE INDEX "rooms_sort_order_room_no_idx" ON "rooms"("sort_order", "room_no");

-- AddForeignKey
ALTER TABLE "employee_roles" ADD CONSTRAINT "employee_roles_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("employee_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_roles" ADD CONSTRAINT "employee_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("role_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("role_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_code_fkey" FOREIGN KEY ("permission_code") REFERENCES "permissions"("permission_code") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_types" ADD CONSTRAINT "room_types_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "employees"("employee_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_room_type_id_fkey" FOREIGN KEY ("room_type_id") REFERENCES "room_types"("room_type_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "employees"("employee_id") ON DELETE SET NULL ON UPDATE CASCADE;
