-- CreateTable
CREATE TABLE "operation_logs" (
    "operation_log_id" UUID NOT NULL,
    "employee_id" UUID,
    "employee_name" VARCHAR(50),
    "employee_roles" VARCHAR(200),
    "module_code" VARCHAR(40) NOT NULL,
    "module_name" VARCHAR(80) NOT NULL,
    "operation_type" VARCHAR(50) NOT NULL,
    "operation_object" VARCHAR(120),
    "operation_content" TEXT NOT NULL,
    "ip_address" VARCHAR(100),
    "remark" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "operation_logs_pkey" PRIMARY KEY ("operation_log_id")
);

-- CreateIndex
CREATE INDEX "operation_logs_employee_id_idx" ON "operation_logs"("employee_id");

-- CreateIndex
CREATE INDEX "operation_logs_module_code_idx" ON "operation_logs"("module_code");

-- CreateIndex
CREATE INDEX "operation_logs_operation_type_idx" ON "operation_logs"("operation_type");

-- CreateIndex
CREATE INDEX "operation_logs_created_at_idx" ON "operation_logs"("created_at");

-- CreateIndex
CREATE INDEX "operation_logs_module_code_operation_type_created_at_idx" ON "operation_logs"("module_code", "operation_type", "created_at");

-- AddForeignKey
ALTER TABLE "operation_logs"
ADD CONSTRAINT "operation_logs_employee_id_fkey"
FOREIGN KEY ("employee_id") REFERENCES "employees"("employee_id")
ON DELETE SET NULL ON UPDATE CASCADE;
