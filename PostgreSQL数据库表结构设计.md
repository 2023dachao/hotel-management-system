# 单酒店酒店管理系统 PostgreSQL 数据库表结构设计

## 1. 设计原则

- 单酒店版本也保留 `hotel_settings` 单行配置，但业务表不做多租户隔离。
- 主键统一使用 `uuid`，金额使用 `numeric(12,2)`，业务日期使用 `date`，操作时间使用 `timestamptz`。
- 订单与房间占用分离：订单记录业务事实，房间日历占用记录库存事实。
- 房间预订、入住、维修、锁房都写入同一张 `room_calendar_holds`，用 PostgreSQL `EXCLUDE USING gist` 排他约束防止同一房间日期区间重叠。
- 日期区间统一使用 `[入住日, 离店日)`，即包含入住日，不包含离店日。这样 `2026-06-01` 入住、`2026-06-03` 离店的订单，可以和 `2026-06-03` 入住的新订单共存。

## 2. PostgreSQL 扩展

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;
```

`pgcrypto` 用于 `gen_random_uuid()`；`btree_gist` 用于在 GiST 排他约束中支持 `uuid =` 比较。

## 3. 状态枚举

```sql
CREATE TYPE room_type_status AS ENUM (
  'active',
  'inactive'
);

CREATE TYPE room_operational_status AS ENUM (
  'active',
  'inactive'
);

CREATE TYPE room_clean_status AS ENUM (
  'clean',
  'dirty',
  'cleaning'
);

CREATE TYPE order_type AS ENUM (
  'reservation',
  'walk_in'
);

CREATE TYPE order_status AS ENUM (
  'reserved',
  'cancelled',
  'no_show',
  'checked_in',
  'checked_out',
  'closed',
  'abnormal'
);

CREATE TYPE order_source AS ENUM (
  'walk_in',
  'phone',
  'wechat',
  'ota_manual',
  'corporate',
  'other'
);

CREATE TYPE order_room_status AS ENUM (
  'reserved',
  'checked_in',
  'checked_out',
  'cancelled',
  'no_show'
);

CREATE TYPE room_allocation_mode AS ENUM (
  'auto_hold',
  'fixed_room',
  'changed_room'
);

CREATE TYPE calendar_hold_type AS ENUM (
  'reservation',
  'in_house',
  'maintenance',
  'manual_lock',
  'out_of_service'
);

CREATE TYPE calendar_hold_status AS ENUM (
  'active',
  'released',
  'cancelled',
  'completed'
);

CREATE TYPE guest_doc_type AS ENUM (
  'id_card',
  'passport',
  'other'
);

CREATE TYPE financial_entry_type AS ENUM (
  'charge',
  'payment',
  'refund',
  'deposit',
  'deposit_refund',
  'adjustment'
);

CREATE TYPE charge_type AS ENUM (
  'room_fee',
  'extra_bed',
  'cleaning_fee',
  'damage',
  'goods',
  'other',
  'discount'
);

CREATE TYPE payment_method AS ENUM (
  'cash',
  'wechat',
  'alipay',
  'bank_card',
  'bank_transfer',
  'ota_collect',
  'on_account'
);

CREATE TYPE ledger_status AS ENUM (
  'active',
  'voided',
  'failed'
);

CREATE TYPE employee_status AS ENUM (
  'active',
  'inactive',
  'locked'
);

CREATE TYPE role_status AS ENUM (
  'active',
  'inactive'
);

CREATE TYPE approval_status AS ENUM (
  'pending',
  'approved',
  'rejected',
  'cancelled'
);
```

## 4. 基础配置表

### 4.1 酒店配置：`hotel_settings`

```sql
CREATE TABLE hotel_settings (
  hotel_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton_key boolean NOT NULL DEFAULT true,
  hotel_name varchar(100) NOT NULL,
  phone varchar(30),
  address text,
  default_check_in_time time NOT NULL DEFAULT '14:00',
  default_check_out_time time NOT NULL DEFAULT '12:00',
  currency char(3) NOT NULL DEFAULT 'CNY',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT uq_hotel_settings_singleton UNIQUE (singleton_key),
  CONSTRAINT ck_hotel_settings_singleton CHECK (singleton_key = true)
);
```

## 5. 员工与权限

### 5.1 员工：`employees`

```sql
CREATE TABLE employees (
  employee_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_name varchar(50) NOT NULL,
  login_name varchar(50) NOT NULL,
  phone varchar(30),
  password_hash text NOT NULL,
  status employee_status NOT NULL DEFAULT 'active',
  password_reset_required boolean NOT NULL DEFAULT true,
  failed_login_count int NOT NULL DEFAULT 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  remark text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT uq_employees_login_name UNIQUE (login_name),
  CONSTRAINT uq_employees_phone UNIQUE (phone),
  CONSTRAINT ck_employees_failed_login_count CHECK (failed_login_count >= 0)
);

CREATE INDEX idx_employees_status ON employees (status);
CREATE INDEX idx_employees_name ON employees (employee_name);
```

### 5.2 角色：`roles`

```sql
CREATE TABLE roles (
  role_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role_name varchar(50) NOT NULL,
  description text,
  data_scope varchar(30) NOT NULL DEFAULT 'all',
  status role_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT uq_roles_role_name UNIQUE (role_name),
  CONSTRAINT ck_roles_data_scope CHECK (data_scope IN ('all', 'self', 'assigned'))
);

CREATE INDEX idx_roles_status ON roles (status);
```

### 5.3 员工角色：`employee_roles`

```sql
CREATE TABLE employee_roles (
  employee_id uuid NOT NULL REFERENCES employees(employee_id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (employee_id, role_id)
);

CREATE INDEX idx_employee_roles_role_id ON employee_roles (role_id);
```

### 5.4 权限点：`permissions`

```sql
CREATE TABLE permissions (
  permission_code varchar(80) PRIMARY KEY,
  module_code varchar(40) NOT NULL,
  action_code varchar(40) NOT NULL,
  description varchar(200),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_permissions_module_action ON permissions (module_code, action_code);
```

建议权限点示例：

```sql
INSERT INTO permissions (permission_code, module_code, action_code, description) VALUES
('room_board.view', 'room_board', 'view', '查看房态看板'),
('reservation.create', 'reservation', 'create', '创建预订'),
('reservation.cancel', 'reservation', 'cancel', '取消预订'),
('checkin.create', 'checkin', 'create', '办理入住'),
('checkout.create', 'checkout', 'create', '办理退房'),
('cashier.payment', 'cashier', 'payment', '收款'),
('cashier.refund', 'cashier', 'refund', '退款'),
('cashier.void', 'cashier', 'void', '作废流水'),
('price.adjust', 'price', 'adjust', '调整房价'),
('discount.create', 'discount', 'create', '费用减免'),
('employee.manage', 'employee', 'manage', '员工管理'),
('role.manage', 'role', 'manage', '角色权限管理'),
('operation_log.view', 'operation_log', 'view', '查看操作日志');
```

### 5.5 角色权限：`role_permissions`

```sql
CREATE TABLE role_permissions (
  role_id uuid NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
  permission_code varchar(80) NOT NULL REFERENCES permissions(permission_code) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (role_id, permission_code)
);

CREATE INDEX idx_role_permissions_permission_code ON role_permissions (permission_code);
```

## 6. 房型与房间

### 6.1 房型：`room_types`

```sql
CREATE TABLE room_types (
  room_type_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_type_code varchar(30),
  room_type_name varchar(80) NOT NULL,
  base_price numeric(12,2) NOT NULL,
  max_occupancy int NOT NULL DEFAULT 2,
  bed_type varchar(100),
  area_sqm numeric(8,2),
  breakfast_policy varchar(30) NOT NULL DEFAULT 'none',
  status room_type_status NOT NULL DEFAULT 'active',
  sort_order int NOT NULL DEFAULT 0,
  created_by uuid REFERENCES employees(employee_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT uq_room_types_code UNIQUE (room_type_code),
  CONSTRAINT uq_room_types_name UNIQUE (room_type_name),
  CONSTRAINT ck_room_types_base_price CHECK (base_price >= 0),
  CONSTRAINT ck_room_types_max_occupancy CHECK (max_occupancy BETWEEN 1 AND 10),
  CONSTRAINT ck_room_types_breakfast_policy CHECK (breakfast_policy IN ('none', 'single', 'double', 'multiple'))
);

CREATE INDEX idx_room_types_status_sort ON room_types (status, sort_order);
```

### 6.2 房间：`rooms`

```sql
CREATE TABLE rooms (
  room_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_type_id uuid NOT NULL REFERENCES room_types(room_type_id),
  room_no varchar(30) NOT NULL,
  building varchar(50),
  floor varchar(20),
  direction varchar(50),
  operational_status room_operational_status NOT NULL DEFAULT 'active',
  clean_status room_clean_status NOT NULL DEFAULT 'clean',
  remark text,
  sort_order int NOT NULL DEFAULT 0,
  created_by uuid REFERENCES employees(employee_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT uq_rooms_room_no UNIQUE (room_no),
  CONSTRAINT uq_rooms_id_type UNIQUE (room_id, room_type_id)
);

CREATE INDEX idx_rooms_room_type_id ON rooms (room_type_id);
CREATE INDEX idx_rooms_operational_clean ON rooms (operational_status, clean_status);
CREATE INDEX idx_rooms_floor ON rooms (floor);
CREATE INDEX idx_rooms_sort ON rooms (sort_order, room_no);
```

## 7. 订单、住客与房间占用

### 7.1 订单主表：`orders`

```sql
CREATE TABLE orders (
  order_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no varchar(32) NOT NULL,
  order_type order_type NOT NULL,
  status order_status NOT NULL,
  source order_source NOT NULL DEFAULT 'walk_in',
  contact_name varchar(80) NOT NULL,
  contact_phone varchar(30),
  guarantee_until timestamptz,
  cancel_reason text,
  cancelled_at timestamptz,
  remark text,
  internal_remark text,
  created_by uuid REFERENCES employees(employee_id),
  updated_by uuid REFERENCES employees(employee_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT uq_orders_order_no UNIQUE (order_no)
);

CREATE INDEX idx_orders_status ON orders (status);
CREATE INDEX idx_orders_type_status ON orders (order_type, status);
CREATE INDEX idx_orders_contact_phone ON orders (contact_phone);
CREATE INDEX idx_orders_created_at ON orders (created_at);
CREATE INDEX idx_orders_source ON orders (source);
```

### 7.2 订单房晚行：`order_rooms`

一条 `order_rooms` 表示一个订单中的一间房需求。多间房预订时插入多条记录，不建议用 `room_count` 聚合保存，否则入住、换房、退房、账务追踪都会变复杂。

```sql
CREATE TABLE order_rooms (
  order_room_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
  room_type_id uuid NOT NULL REFERENCES room_types(room_type_id),
  line_no int NOT NULL DEFAULT 1,
  arrival_date date NOT NULL,
  departure_date date NOT NULL,
  stay_period daterange GENERATED ALWAYS AS (
    daterange(arrival_date, departure_date, '[)')
  ) STORED,
  nightly_rate numeric(12,2) NOT NULL,
  status order_room_status NOT NULL,
  allocation_mode room_allocation_mode NOT NULL DEFAULT 'auto_hold',
  room_no_visible boolean NOT NULL DEFAULT false,
  actual_check_in_at timestamptz,
  actual_check_out_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT uq_order_rooms_order_line UNIQUE (order_id, line_no),
  CONSTRAINT ck_order_rooms_date CHECK (departure_date > arrival_date),
  CONSTRAINT ck_order_rooms_nightly_rate CHECK (nightly_rate >= 0)
);

CREATE INDEX idx_order_rooms_order_id ON order_rooms (order_id);
CREATE INDEX idx_order_rooms_status ON order_rooms (status);
CREATE INDEX idx_order_rooms_room_type_period ON order_rooms USING gist (room_type_id, stay_period);
CREATE INDEX idx_order_rooms_arrival_departure ON order_rooms (arrival_date, departure_date);
```

说明：

- `allocation_mode = 'auto_hold'`：未显式分房，但系统已经在 `room_calendar_holds` 中自动占用一间真实房间。
- `allocation_mode = 'fixed_room'`：前台指定房号，客人或员工可以看到固定房号。
- `room_no_visible = false`：前台界面可以展示为“未分房”，但数据库层仍有真实房间占用，避免超卖。

### 7.3 房间日历占用：`room_calendar_holds`

这是处理日期冲突的核心表。预订、在住、维修、锁房、停用都必须写入此表。

```sql
CREATE TABLE room_calendar_holds (
  hold_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES rooms(room_id),
  hold_type calendar_hold_type NOT NULL,
  hold_status calendar_hold_status NOT NULL DEFAULT 'active',
  order_room_id uuid REFERENCES order_rooms(order_room_id) ON DELETE CASCADE,
  start_date date NOT NULL,
  end_date date NOT NULL,
  hold_period daterange GENERATED ALWAYS AS (
    daterange(start_date, end_date, '[)')
  ) STORED,
  reason varchar(200),
  created_by uuid REFERENCES employees(employee_id),
  released_by uuid REFERENCES employees(employee_id),
  released_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT ck_room_calendar_holds_date CHECK (end_date > start_date),
  CONSTRAINT ck_room_calendar_holds_order_link CHECK (
    (
      hold_type IN ('reservation', 'in_house')
      AND order_room_id IS NOT NULL
    )
    OR
    (
      hold_type IN ('maintenance', 'manual_lock', 'out_of_service')
      AND order_room_id IS NULL
    )
  )
);

ALTER TABLE room_calendar_holds
ADD CONSTRAINT ex_room_calendar_holds_no_overlap
EXCLUDE USING gist (
  room_id WITH =,
  hold_period WITH &&
)
WHERE (hold_status = 'active');

CREATE UNIQUE INDEX ux_room_calendar_holds_active_order_room
ON room_calendar_holds (order_room_id)
WHERE hold_status = 'active' AND order_room_id IS NOT NULL;

CREATE INDEX idx_room_calendar_holds_order_room_id
ON room_calendar_holds (order_room_id);

CREATE INDEX idx_room_calendar_holds_type_status
ON room_calendar_holds (hold_type, hold_status);

CREATE INDEX idx_room_calendar_holds_start_end
ON room_calendar_holds (start_date, end_date);
```

核心约束：

```sql
EXCLUDE USING gist (
  room_id WITH =,
  hold_period WITH &&
)
WHERE (hold_status = 'active');
```

含义：

- 同一 `room_id` 下，任意两个 `active` 占用的日期区间不能重叠。
- `reservation` 和 `in_house` 会互相冲突。
- `maintenance`、`manual_lock`、`out_of_service` 也会和预订、入住互相冲突。
- `completed`、`cancelled`、`released` 记录保留历史，但不再占用库存。

### 7.4 房间占用校验触发器

用于保证订单房型和实际占用房间的房型一致，并禁止占用停用房间。

```sql
CREATE OR REPLACE FUNCTION fn_validate_room_calendar_hold()
RETURNS trigger AS $$
DECLARE
  v_room_type_id uuid;
  v_room_status room_operational_status;
  v_order_room_type_id uuid;
BEGIN
  SELECT room_type_id, operational_status
  INTO v_room_type_id, v_room_status
  FROM rooms
  WHERE room_id = NEW.room_id;

  IF v_room_type_id IS NULL THEN
    RAISE EXCEPTION 'Room % does not exist', NEW.room_id;
  END IF;

  IF NEW.hold_status = 'active' AND v_room_status <> 'active' THEN
    RAISE EXCEPTION 'Room % is not active', NEW.room_id
      USING ERRCODE = '23514';
  END IF;

  IF NEW.hold_type IN ('reservation', 'in_house') THEN
    SELECT room_type_id
    INTO v_order_room_type_id
    FROM order_rooms
    WHERE order_room_id = NEW.order_room_id;

    IF v_order_room_type_id IS NULL THEN
      RAISE EXCEPTION 'Order room % does not exist', NEW.order_room_id;
    END IF;

    IF v_order_room_type_id <> v_room_type_id THEN
      RAISE EXCEPTION 'Room type mismatch. order_room_id=%, room_id=%',
        NEW.order_room_id, NEW.room_id
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_validate_room_calendar_hold
BEFORE INSERT OR UPDATE OF room_id, hold_type, hold_status, order_room_id, start_date, end_date
ON room_calendar_holds
FOR EACH ROW
EXECUTE FUNCTION fn_validate_room_calendar_hold();
```

### 7.5 客人：`guests`

```sql
CREATE TABLE guests (
  guest_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guest_name varchar(80) NOT NULL,
  phone varchar(30),
  doc_type guest_doc_type NOT NULL,
  doc_no varchar(80) NOT NULL,
  gender varchar(20),
  birthday date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT uq_guests_doc UNIQUE (doc_type, doc_no),
  CONSTRAINT ck_guests_gender CHECK (gender IS NULL OR gender IN ('male', 'female', 'unknown'))
);

CREATE INDEX idx_guests_name ON guests (guest_name);
CREATE INDEX idx_guests_phone ON guests (phone);
```

### 7.6 订单住客：`order_guests`

```sql
CREATE TABLE order_guests (
  order_guest_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
  order_room_id uuid REFERENCES order_rooms(order_room_id) ON DELETE CASCADE,
  guest_id uuid NOT NULL REFERENCES guests(guest_id),
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT uq_order_guests_order_guest UNIQUE (order_id, guest_id)
);

CREATE UNIQUE INDEX ux_order_guests_primary_per_order
ON order_guests (order_id)
WHERE is_primary = true;

CREATE INDEX idx_order_guests_order_room_id ON order_guests (order_room_id);
CREATE INDEX idx_order_guests_guest_id ON order_guests (guest_id);
```

### 7.7 每日房价：`order_room_daily_rates`

第一版可以只用 `order_rooms.nightly_rate`，但建议保留每日房价表，便于续住、节假日价、提前退房重算。

```sql
CREATE TABLE order_room_daily_rates (
  daily_rate_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_room_id uuid NOT NULL REFERENCES order_rooms(order_room_id) ON DELETE CASCADE,
  service_date date NOT NULL,
  rate_amount numeric(12,2) NOT NULL,
  remark text,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT uq_order_room_daily_rates_day UNIQUE (order_room_id, service_date),
  CONSTRAINT ck_order_room_daily_rates_amount CHECK (rate_amount >= 0)
);

CREATE INDEX idx_order_room_daily_rates_service_date
ON order_room_daily_rates (service_date);
```

## 8. 账务与收银

### 8.1 账务流水：`ledger_entries`

```sql
CREATE TABLE ledger_entries (
  ledger_entry_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ledger_no varchar(32) NOT NULL,
  order_id uuid NOT NULL REFERENCES orders(order_id),
  order_room_id uuid REFERENCES order_rooms(order_room_id),
  entry_type financial_entry_type NOT NULL,
  charge_type charge_type,
  payment_method payment_method,
  amount numeric(12,2) NOT NULL,
  transaction_no varchar(100),
  status ledger_status NOT NULL DEFAULT 'active',
  voided_entry_id uuid REFERENCES ledger_entries(ledger_entry_id),
  void_reason text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES employees(employee_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT uq_ledger_entries_ledger_no UNIQUE (ledger_no),
  CONSTRAINT ck_ledger_entries_amount CHECK (amount > 0),
  CONSTRAINT ck_ledger_entries_charge_type CHECK (
    (entry_type IN ('charge', 'adjustment') AND charge_type IS NOT NULL)
    OR
    (entry_type NOT IN ('charge', 'adjustment'))
  ),
  CONSTRAINT ck_ledger_entries_payment_method CHECK (
    (entry_type IN ('payment', 'refund', 'deposit', 'deposit_refund') AND payment_method IS NOT NULL)
    OR
    (entry_type NOT IN ('payment', 'refund', 'deposit', 'deposit_refund'))
  )
);

CREATE INDEX idx_ledger_entries_order_id ON ledger_entries (order_id);
CREATE INDEX idx_ledger_entries_order_room_id ON ledger_entries (order_room_id);
CREATE INDEX idx_ledger_entries_type_status ON ledger_entries (entry_type, status);
CREATE INDEX idx_ledger_entries_payment_method ON ledger_entries (payment_method);
CREATE INDEX idx_ledger_entries_occurred_at ON ledger_entries (occurred_at);
CREATE INDEX idx_ledger_entries_created_by ON ledger_entries (created_by);
CREATE INDEX idx_ledger_entries_transaction_no ON ledger_entries (transaction_no);
```

账务方向建议在查询层按类型计算：

```sql
-- 应收费用：charge + adjustment，其中 discount 可作为负向 adjustment 处理，也可单独约定 amount 正数但查询时扣减
-- 已收金额：payment
-- 押金：deposit - deposit_refund
-- 退款：refund
```

如果希望数据库层统一方向，可以额外创建视图 `v_ledger_entries_signed`。

```sql
CREATE VIEW v_ledger_entries_signed AS
SELECT
  le.*,
  CASE
    WHEN le.entry_type IN ('charge', 'deposit') THEN le.amount
    WHEN le.entry_type IN ('payment', 'refund', 'deposit_refund') THEN -le.amount
    WHEN le.entry_type = 'adjustment' AND le.charge_type = 'discount' THEN -le.amount
    WHEN le.entry_type = 'adjustment' THEN le.amount
    ELSE le.amount
  END AS signed_amount
FROM ledger_entries le
WHERE le.status = 'active';
```

### 8.2 班次：`cashier_shifts`

```sql
CREATE TABLE cashier_shifts (
  shift_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES employees(employee_id),
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  opening_cash numeric(12,2) NOT NULL DEFAULT 0,
  closing_cash numeric(12,2),
  remark text,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT ck_cashier_shifts_opening_cash CHECK (opening_cash >= 0),
  CONSTRAINT ck_cashier_shifts_closing_cash CHECK (closing_cash IS NULL OR closing_cash >= 0),
  CONSTRAINT ck_cashier_shifts_time CHECK (closed_at IS NULL OR closed_at >= opened_at)
);

CREATE INDEX idx_cashier_shifts_employee_time ON cashier_shifts (employee_id, opened_at);
```

可在 `ledger_entries` 后续增加 `shift_id uuid REFERENCES cashier_shifts(shift_id)`，或第一版先通过 `created_by + occurred_at` 汇总。

## 9. 审批与日志

### 9.1 审批记录：`approval_requests`

```sql
CREATE TABLE approval_requests (
  approval_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  approval_type varchar(50) NOT NULL,
  target_table varchar(80) NOT NULL,
  target_id uuid NOT NULL,
  requested_by uuid REFERENCES employees(employee_id),
  approved_by uuid REFERENCES employees(employee_id),
  status approval_status NOT NULL DEFAULT 'pending',
  request_reason text,
  approval_comment text,
  requested_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_approval_requests_status ON approval_requests (status);
CREATE INDEX idx_approval_requests_target ON approval_requests (target_table, target_id);
CREATE INDEX idx_approval_requests_requested_by ON approval_requests (requested_by);
```

适用场景：退款、减免、房费调整、挂账退房、已结账订单重开。

### 9.2 操作日志：`operation_logs`

```sql
CREATE TABLE operation_logs (
  operation_log_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operator_id uuid REFERENCES employees(employee_id),
  module_code varchar(50) NOT NULL,
  operation_type varchar(50) NOT NULL,
  target_table varchar(80),
  target_id uuid,
  before_data jsonb,
  after_data jsonb,
  ip_address inet,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_operation_logs_operator_time ON operation_logs (operator_id, created_at);
CREATE INDEX idx_operation_logs_module_time ON operation_logs (module_code, created_at);
CREATE INDEX idx_operation_logs_target ON operation_logs (target_table, target_id);
CREATE INDEX idx_operation_logs_created_at ON operation_logs (created_at);
```

## 10. 房态历史与客房任务

### 10.1 房间状态变更日志：`room_status_logs`

```sql
CREATE TABLE room_status_logs (
  room_status_log_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES rooms(room_id),
  old_operational_status room_operational_status,
  new_operational_status room_operational_status,
  old_clean_status room_clean_status,
  new_clean_status room_clean_status,
  reason text,
  changed_by uuid REFERENCES employees(employee_id),
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_room_status_logs_room_time ON room_status_logs (room_id, changed_at);
CREATE INDEX idx_room_status_logs_changed_by ON room_status_logs (changed_by);
```

### 10.2 客房清扫任务：`housekeeping_tasks`

```sql
CREATE TABLE housekeeping_tasks (
  task_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES rooms(room_id),
  task_status varchar(20) NOT NULL DEFAULT 'pending',
  assigned_to uuid REFERENCES employees(employee_id),
  source_order_id uuid REFERENCES orders(order_id),
  remark text,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  completed_at timestamptz,

  CONSTRAINT ck_housekeeping_tasks_status CHECK (task_status IN ('pending', 'in_progress', 'completed', 'cancelled')),
  CONSTRAINT ck_housekeeping_tasks_time CHECK (
    completed_at IS NULL OR started_at IS NULL OR completed_at >= started_at
  )
);

CREATE INDEX idx_housekeeping_tasks_room_status ON housekeeping_tasks (room_id, task_status);
CREATE INDEX idx_housekeeping_tasks_assigned_to ON housekeeping_tasks (assigned_to);
CREATE INDEX idx_housekeeping_tasks_created_at ON housekeeping_tasks (created_at);
```

## 11. 房间预订日期冲突处理

### 11.1 冲突判断规则

同一房间下，只要两个有效占用区间有交集，就冲突。

```sql
daterange(start_date, end_date, '[)') && daterange(:arrival_date, :departure_date, '[)')
```

示例：

| 已有占用 | 新占用 | 是否冲突 | 原因 |
| --- | --- | --- | --- |
| 06-01 到 06-03 | 06-03 到 06-05 | 否 | 离店日不占用 |
| 06-01 到 06-03 | 06-02 到 06-04 | 是 | 06-02 重叠 |
| 06-01 到 06-03 | 06-01 到 06-02 | 是 | 06-01 重叠 |
| 06-01 到 06-03 | 05-30 到 06-01 | 否 | 06-01 才入住 |

### 11.2 数据库硬约束

核心约束已经在 `room_calendar_holds` 中定义：

```sql
ALTER TABLE room_calendar_holds
ADD CONSTRAINT ex_room_calendar_holds_no_overlap
EXCLUDE USING gist (
  room_id WITH =,
  hold_period WITH &&
)
WHERE (hold_status = 'active');
```

该约束可以直接防住并发场景：

1. 前台 A 和前台 B 同时给 301 房创建 06-01 到 06-03 预订。
2. 两个事务都尝试插入 `room_calendar_holds`。
3. PostgreSQL 排他约束只允许一个事务成功。
4. 另一个事务会收到 `SQLSTATE 23P01 exclusion_violation`。
5. 业务层捕获后提示“该房间已被占用，请刷新房态后重试”。

### 11.3 未分房预订的处理

虽然界面可以展示“未分房”，但数据库层必须占用一间真实房间，否则无法用唯一约束或排他约束防止超卖。

建议写入流程：

1. 创建 `orders`。
2. 为每一间房创建一条 `order_rooms`，`allocation_mode = 'auto_hold'`，`room_no_visible = false`。
3. 系统从目标房型中选择一间可用房。
4. 插入 `room_calendar_holds`，`hold_type = 'reservation'`，`hold_status = 'active'`。
5. 如果插入时发生 `23P01`，说明并发下该房已被抢占，重新选择其他候选房或提示库存不足。

候选房查询示例：

```sql
WITH candidate_room AS (
  SELECT r.room_id
  FROM rooms r
  WHERE r.room_type_id = :room_type_id
    AND r.operational_status = 'active'
    AND NOT EXISTS (
      SELECT 1
      FROM room_calendar_holds h
      WHERE h.room_id = r.room_id
        AND h.hold_status = 'active'
        AND h.hold_period && daterange(:arrival_date, :departure_date, '[)')
    )
  ORDER BY r.sort_order, r.room_no
  LIMIT 1
)
INSERT INTO room_calendar_holds (
  room_id,
  hold_type,
  hold_status,
  order_room_id,
  start_date,
  end_date,
  created_by
)
SELECT
  room_id,
  'reservation',
  'active',
  :order_room_id,
  :arrival_date,
  :departure_date,
  :created_by
FROM candidate_room
RETURNING hold_id, room_id;
```

如果返回 0 行，表示当前房型没有可用房。多间房预订时，对每条 `order_rooms` 重复分配；只要有一间分配失败，整个事务回滚。

### 11.4 指定房号预订

指定房号时，直接插入目标房间占用：

```sql
INSERT INTO room_calendar_holds (
  room_id,
  hold_type,
  hold_status,
  order_room_id,
  start_date,
  end_date,
  created_by
)
VALUES (
  :room_id,
  'reservation',
  'active',
  :order_room_id,
  :arrival_date,
  :departure_date,
  :created_by
);
```

如果该房间已有预订、在住、维修、锁房或停用占用，排他约束会拒绝插入。

### 11.5 预订转入住

预订转入住不新增新的占用区间，而是更新原占用：

```sql
UPDATE room_calendar_holds
SET hold_type = 'in_house',
    updated_at = now()
WHERE order_room_id = :order_room_id
  AND hold_status = 'active'
  AND hold_type = 'reservation';

UPDATE order_rooms
SET status = 'checked_in',
    actual_check_in_at = now(),
    updated_at = now()
WHERE order_room_id = :order_room_id;
```

如果入住时换房，则在同一事务中更新 `room_calendar_holds.room_id`；排他约束会自动校验新房间是否可用。

### 11.6 取消预订

取消预订释放库存，但保留历史：

```sql
UPDATE room_calendar_holds
SET hold_status = 'cancelled',
    released_by = :employee_id,
    released_at = now(),
    updated_at = now()
WHERE order_room_id = :order_room_id
  AND hold_status = 'active';

UPDATE order_rooms
SET status = 'cancelled',
    updated_at = now()
WHERE order_room_id = :order_room_id;
```

### 11.7 退房

退房后房间不再占用未来库存，同时房间变为空脏：

```sql
UPDATE room_calendar_holds
SET hold_status = 'completed',
    released_by = :employee_id,
    released_at = now(),
    updated_at = now()
WHERE order_room_id = :order_room_id
  AND hold_status = 'active'
  AND hold_type = 'in_house';

UPDATE order_rooms
SET status = 'checked_out',
    actual_check_out_at = now(),
    updated_at = now()
WHERE order_room_id = :order_room_id;

UPDATE rooms
SET clean_status = 'dirty',
    updated_at = now()
WHERE room_id = :room_id;
```

### 11.8 维修、锁房、停用

维修、锁房、停用也写入 `room_calendar_holds`：

```sql
INSERT INTO room_calendar_holds (
  room_id,
  hold_type,
  hold_status,
  start_date,
  end_date,
  reason,
  created_by
)
VALUES (
  :room_id,
  'maintenance',
  'active',
  :start_date,
  :end_date,
  :reason,
  :employee_id
);
```

如果维修日期内已有预订或在住，插入会被排他约束拒绝。业务层应提示先调整冲突订单。

## 12. 常用查询

### 12.1 查询某天房态

```sql
SELECT
  r.room_id,
  r.room_no,
  rt.room_type_name,
  r.clean_status,
  h.hold_type,
  h.order_room_id,
  o.order_no,
  o.contact_name,
  orr.status AS order_room_status
FROM rooms r
JOIN room_types rt ON rt.room_type_id = r.room_type_id
LEFT JOIN room_calendar_holds h
  ON h.room_id = r.room_id
 AND h.hold_status = 'active'
 AND h.hold_period && daterange(:target_date, :target_date + 1, '[)')
LEFT JOIN order_rooms orr ON orr.order_room_id = h.order_room_id
LEFT JOIN orders o ON o.order_id = orr.order_id
WHERE r.operational_status = 'active'
ORDER BY r.sort_order, r.room_no;
```

### 12.2 查询房型可用房数

```sql
SELECT
  rt.room_type_id,
  rt.room_type_name,
  COUNT(r.room_id) FILTER (WHERE h.hold_id IS NULL) AS available_rooms,
  COUNT(r.room_id) AS total_active_rooms
FROM room_types rt
JOIN rooms r
  ON r.room_type_id = rt.room_type_id
 AND r.operational_status = 'active'
LEFT JOIN room_calendar_holds h
  ON h.room_id = r.room_id
 AND h.hold_status = 'active'
 AND h.hold_period && daterange(:arrival_date, :departure_date, '[)')
WHERE rt.status = 'active'
GROUP BY rt.room_type_id, rt.room_type_name
ORDER BY rt.room_type_name;
```

### 12.3 查询今日预抵

```sql
SELECT
  o.order_no,
  o.contact_name,
  o.contact_phone,
  orr.order_room_id,
  rt.room_type_name,
  r.room_no,
  orr.arrival_date,
  orr.departure_date
FROM order_rooms orr
JOIN orders o ON o.order_id = orr.order_id
JOIN room_types rt ON rt.room_type_id = orr.room_type_id
JOIN room_calendar_holds h
  ON h.order_room_id = orr.order_room_id
 AND h.hold_status = 'active'
JOIN rooms r ON r.room_id = h.room_id
WHERE orr.status = 'reserved'
  AND orr.arrival_date = CURRENT_DATE
ORDER BY r.room_no;
```

### 12.4 查询订单账单汇总

```sql
SELECT
  o.order_id,
  o.order_no,
  COALESCE(SUM(le.amount) FILTER (
    WHERE le.entry_type = 'charge'
      AND le.status = 'active'
  ), 0) AS total_charge,
  COALESCE(SUM(le.amount) FILTER (
    WHERE le.entry_type = 'payment'
      AND le.status = 'active'
  ), 0) AS total_payment,
  COALESCE(SUM(le.amount) FILTER (
    WHERE le.entry_type = 'deposit'
      AND le.status = 'active'
  ), 0) AS total_deposit,
  COALESCE(SUM(le.amount) FILTER (
    WHERE le.entry_type = 'deposit_refund'
      AND le.status = 'active'
  ), 0) AS total_deposit_refund,
  COALESCE(SUM(le.amount) FILTER (
    WHERE le.entry_type = 'refund'
      AND le.status = 'active'
  ), 0) AS total_refund
FROM orders o
LEFT JOIN ledger_entries le ON le.order_id = o.order_id
WHERE o.order_id = :order_id
GROUP BY o.order_id, o.order_no;
```

## 13. 关键外键关系汇总

| 子表 | 字段 | 父表 | 字段 |
| --- | --- | --- | --- |
| `employee_roles` | `employee_id` | `employees` | `employee_id` |
| `employee_roles` | `role_id` | `roles` | `role_id` |
| `role_permissions` | `role_id` | `roles` | `role_id` |
| `role_permissions` | `permission_code` | `permissions` | `permission_code` |
| `rooms` | `room_type_id` | `room_types` | `room_type_id` |
| `orders` | `created_by` | `employees` | `employee_id` |
| `order_rooms` | `order_id` | `orders` | `order_id` |
| `order_rooms` | `room_type_id` | `room_types` | `room_type_id` |
| `room_calendar_holds` | `room_id` | `rooms` | `room_id` |
| `room_calendar_holds` | `order_room_id` | `order_rooms` | `order_room_id` |
| `order_guests` | `order_id` | `orders` | `order_id` |
| `order_guests` | `order_room_id` | `order_rooms` | `order_room_id` |
| `order_guests` | `guest_id` | `guests` | `guest_id` |
| `ledger_entries` | `order_id` | `orders` | `order_id` |
| `ledger_entries` | `order_room_id` | `order_rooms` | `order_room_id` |
| `operation_logs` | `operator_id` | `employees` | `employee_id` |

## 14. 实施注意事项

- 所有创建预订、换房、续住、维修、锁房操作必须在数据库事务中完成。
- 业务层必须捕获 `SQLSTATE 23P01`，转成可读提示：房间日期已被占用。
- 对未分房预订，不要只记录房型和房数；必须在 `room_calendar_holds` 中占用真实房间，界面上可以隐藏房号。
- 退房、取消预订、解除维修不要删除 `room_calendar_holds`，只更新 `hold_status`，便于审计。
- 订单状态和占用状态应由服务层统一维护，避免只改 `orders.status` 而忘记释放库存。
- 房态看板应以 `rooms + room_calendar_holds + rooms.clean_status` 为准，不建议只依赖订单状态推导。
