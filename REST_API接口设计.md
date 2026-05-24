# 单酒店酒店管理系统 REST API 设计

## 1. 文档信息

- API 版本：V1
- 基础路径：`/api/v1`
- 返回格式：JSON
- 鉴权方式：JWT Bearer Token
- 前端技术栈：Next.js
- 数据服务：Supabase PostgreSQL
- 字段命名：统一使用 `camelCase`
- 日期格式：`YYYY-MM-DD`
- 时间格式：ISO 8601，例如 `2026-06-01T10:30:00+08:00`
- 金额格式：数字，保留 2 位小数，例如 `288.00`

## 2. 技术规范

### 2.1 RESTful 约定

| 操作 | HTTP 方法 | 语义 |
| --- | --- | --- |
| 查询列表 | `GET` | 查询资源集合 |
| 查询详情 | `GET` | 查询单个资源 |
| 创建 | `POST` | 创建资源或发起业务动作 |
| 修改 | `PATCH` | 局部更新资源 |
| 删除 | `DELETE` | 删除或软删除资源 |

说明：

- 业务动作使用子资源路径，例如 `POST /stays/{orderRoomId}/extend`。
- 删除房型采用软删除，即将 `status` 改为 `inactive`。
- 写操作建议支持 `Idempotency-Key`，避免重复提交导致重复预订、重复收款、重复退款。
- 与房间日期占用相关的接口必须在数据库事务内完成。

### 2.2 请求头

| Header | 必填 | 说明 |
| --- | --- | --- |
| `Authorization` | 除登录外必填 | `Bearer <jwt>` |
| `Content-Type` | 有请求体时必填 | `application/json` |
| `Idempotency-Key` | 写操作建议必填 | 客户端生成的唯一键，建议 UUID |
| `X-Request-Id` | 否 | 客户端请求追踪 ID，不传则服务端生成 |

示例：

```http
Authorization: Bearer eyJhbGciOi...
Content-Type: application/json
Idempotency-Key: 9c6af0fa-29a7-45d4-9cc2-8a5720ef1448
```

### 2.3 JWT 鉴权

适合 Next.js + Supabase 的实现方式：

- 登录接口通过 Supabase Auth 或自建员工密码校验签发 JWT。
- 前端保存 Supabase access token，不保存 service role key。
- Next.js Route Handler 从 `Authorization` 读取 JWT。
- 服务端调用 `supabase.auth.getUser(jwt)` 校验用户。
- 服务端根据 `employees`、`employee_roles`、`role_permissions` 做业务权限校验。
- 涉及跨表事务、排他约束、复杂库存分配时，建议由 Next.js API 层调用 PostgreSQL RPC 或服务端事务函数完成。

未登录或 Token 无效时返回 `401`；已登录但无权限时返回 `403`。

## 3. 统一返回格式

### 3.1 成功响应

```json
{
  "success": true,
  "data": {},
  "meta": {
    "requestId": "req_01JZ6ZQ9J7HH1A0R4P6E4Y8J2B",
    "timestamp": "2026-05-22T10:30:00+08:00"
  }
}
```

### 3.2 列表响应

```json
{
  "success": true,
  "data": {
    "items": [],
    "pagination": {
      "page": 1,
      "pageSize": 20,
      "total": 120,
      "totalPages": 6,
      "hasNext": true,
      "hasPrev": false
    }
  },
  "meta": {
    "requestId": "req_01JZ6ZQ9J7HH1A0R4P6E4Y8J2B",
    "timestamp": "2026-05-22T10:30:00+08:00"
  }
}
```

### 3.3 错误响应

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "请求参数不合法",
    "details": "departureDate must be later than arrivalDate",
    "fields": [
      {
        "field": "departureDate",
        "message": "离店日期必须晚于到店日期"
      }
    ]
  },
  "meta": {
    "requestId": "req_01JZ6ZQ9J7HH1A0R4P6E4Y8J2B",
    "timestamp": "2026-05-22T10:30:00+08:00"
  }
}
```

## 4. 分页、排序、筛选规范

### 4.1 分页参数

| 参数 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `page` | integer | 否 | `1` | 页码，从 1 开始 |
| `pageSize` | integer | 否 | `20` | 每页数量，最大 100 |

### 4.2 排序参数

| 参数 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `sortBy` | string | 否 | 由接口定义 | 排序字段 |
| `sortOrder` | string | 否 | `desc` | `asc` 或 `desc` |

### 4.3 筛选参数

- 日期区间：统一使用 `startDate`、`endDate`。
- 关键字：统一使用 `keyword`。
- 多状态筛选：使用逗号分隔，例如 `status=reserved,checked_in`。
- 布尔值：使用 `true` 或 `false`。

## 5. 状态码规范

| HTTP 状态码 | 使用场景 |
| --- | --- |
| `200 OK` | 查询成功、修改成功、业务动作成功 |
| `201 Created` | 创建成功 |
| `204 No Content` | 删除或退出登录成功且无返回体 |
| `400 Bad Request` | 参数错误、业务规则不满足 |
| `401 Unauthorized` | 未登录、Token 无效、Token 过期 |
| `403 Forbidden` | 已登录但无权限 |
| `404 Not Found` | 资源不存在 |
| `409 Conflict` | 资源冲突，例如房间日期冲突、重复账号 |
| `422 Unprocessable Entity` | 语义正确但业务状态不允许，例如已取消预订不能入住 |
| `429 Too Many Requests` | 请求过于频繁 |
| `500 Internal Server Error` | 服务端未知错误 |

## 6. 错误码表

| 错误码 | HTTP 状态码 | 说明 |
| --- | --- | --- |
| `AUTH_INVALID_CREDENTIALS` | `401` | 账号或密码错误 |
| `AUTH_TOKEN_MISSING` | `401` | 缺少 Token |
| `AUTH_TOKEN_INVALID` | `401` | Token 无效 |
| `AUTH_TOKEN_EXPIRED` | `401` | Token 已过期 |
| `AUTH_USER_DISABLED` | `403` | 员工账号已停用 |
| `PERMISSION_DENIED` | `403` | 无操作权限 |
| `VALIDATION_ERROR` | `400` | 参数校验失败 |
| `RESOURCE_NOT_FOUND` | `404` | 资源不存在 |
| `RESOURCE_CONFLICT` | `409` | 资源冲突 |
| `DUPLICATE_RESOURCE` | `409` | 唯一键冲突 |
| `IDEMPOTENCY_CONFLICT` | `409` | 幂等键重复但请求体不一致 |
| `ROOM_TYPE_NOT_FOUND` | `404` | 房型不存在 |
| `ROOM_TYPE_INACTIVE` | `422` | 房型已停用 |
| `ROOM_NOT_FOUND` | `404` | 房间不存在 |
| `ROOM_INACTIVE` | `422` | 房间已停用 |
| `ROOM_NOT_CLEAN` | `422` | 房间非空净，不能直接入住 |
| `ROOM_UNAVAILABLE` | `422` | 房间不可用 |
| `ROOM_DATE_CONFLICT` | `409` | 房间日期区间已被占用 |
| `ROOM_TYPE_INVENTORY_SHORTAGE` | `409` | 房型可用库存不足 |
| `RESERVATION_NOT_FOUND` | `404` | 预订不存在 |
| `RESERVATION_ALREADY_CANCELLED` | `422` | 预订已取消 |
| `ORDER_NOT_FOUND` | `404` | 订单不存在 |
| `ORDER_STATUS_INVALID` | `422` | 当前订单状态不允许该操作 |
| `ORDER_DATE_INVALID` | `400` | 入住、离店日期不合法 |
| `PAYMENT_AMOUNT_INVALID` | `400` | 支付金额不合法 |
| `PAYMENT_FAILED` | `422` | 支付记录创建失败 |
| `REFUND_AMOUNT_EXCEEDED` | `422` | 退款金额超过可退金额 |
| `LEDGER_NOT_BALANCED` | `422` | 账务未结清，不能退房 |
| `DB_CONSTRAINT_ERROR` | `409` | 数据库约束冲突 |
| `RATE_LIMITED` | `429` | 请求过于频繁 |
| `INTERNAL_ERROR` | `500` | 服务端未知错误 |

## 7. 通用数据结构

### 7.1 房型对象 `RoomType`

```json
{
  "roomTypeId": "0da05fb2-8886-4c14-88ed-9daacac90f8a",
  "roomTypeCode": "DLX-KING",
  "roomTypeName": "豪华大床房",
  "basePrice": 388.00,
  "maxOccupancy": 2,
  "bedType": "1 张 1.8m 大床",
  "areaSqm": 28.00,
  "breakfastPolicy": "double",
  "status": "active",
  "sortOrder": 10,
  "createdAt": "2026-05-22T10:00:00+08:00",
  "updatedAt": "2026-05-22T10:00:00+08:00"
}
```

### 7.2 房间对象 `Room`

```json
{
  "roomId": "dc4f8407-3a3a-485e-83c1-248b56f3e5ad",
  "roomNo": "301",
  "roomTypeId": "0da05fb2-8886-4c14-88ed-9daacac90f8a",
  "roomTypeName": "豪华大床房",
  "building": "A",
  "floor": "3F",
  "direction": "南",
  "operationalStatus": "active",
  "cleanStatus": "clean",
  "remark": "靠近电梯",
  "sortOrder": 301,
  "createdAt": "2026-05-22T10:00:00+08:00",
  "updatedAt": "2026-05-22T10:00:00+08:00"
}
```

### 7.3 房态对象 `RoomBoardItem`

```json
{
  "roomId": "dc4f8407-3a3a-485e-83c1-248b56f3e5ad",
  "roomNo": "301",
  "roomTypeId": "0da05fb2-8886-4c14-88ed-9daacac90f8a",
  "roomTypeName": "豪华大床房",
  "floor": "3F",
  "cleanStatus": "clean",
  "operationalStatus": "active",
  "hold": {
    "holdId": "199031b0-679d-4f68-9eb9-a755ba69893c",
    "holdType": "reservation",
    "holdStatus": "active",
    "startDate": "2026-06-01",
    "endDate": "2026-06-03",
    "orderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
    "orderNo": "R202605220001",
    "orderRoomId": "d99416d9-7645-4d03-978d-403ffdf0f125",
    "contactName": "张三",
    "contactPhoneMasked": "138****1234"
  },
  "tags": ["reserved", "hasDeposit"]
}
```

### 7.4 订单对象 `Order`

```json
{
  "orderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
  "orderNo": "R202605220001",
  "orderType": "reservation",
  "status": "reserved",
  "source": "phone",
  "contactName": "张三",
  "contactPhone": "13800181234",
  "guaranteeUntil": "2026-06-01T18:00:00+08:00",
  "remark": "需要安静房间",
  "internalRemark": "老客户",
  "rooms": [
    {
      "orderRoomId": "d99416d9-7645-4d03-978d-403ffdf0f125",
      "roomTypeId": "0da05fb2-8886-4c14-88ed-9daacac90f8a",
      "roomTypeName": "豪华大床房",
      "roomId": "dc4f8407-3a3a-485e-83c1-248b56f3e5ad",
      "roomNo": "301",
      "arrivalDate": "2026-06-01",
      "departureDate": "2026-06-03",
      "nightlyRate": 388.00,
      "status": "reserved",
      "allocationMode": "autoHold",
      "roomNoVisible": false
    }
  ],
  "createdAt": "2026-05-22T10:00:00+08:00",
  "updatedAt": "2026-05-22T10:00:00+08:00"
}
```

## 8. API 分类总览

| 分类 | 接口 |
| --- | --- |
| 认证 | 登录、退出登录、获取当前用户 |
| 房型 | 创建房型、获取房型列表、修改房型、删除房型 |
| 房间 | 获取房态列表、修改房态、房间详情 |
| 预订 | 创建预订、查询预订、修改预订、取消预订 |
| 入住 | 办理入住、续住、换房、退房 |
| 支付 | 创建支付、查询账单、退款 |
| 报表 | 今日营业额、入住率、房态统计 |

## 9. 认证 API

### 9.1 登录

| 项 | 内容 |
| --- | --- |
| 路径 | `POST /api/v1/auth/login` |
| 鉴权 | 否 |
| 权限 | 无 |
| 状态码 | `200` |

#### 请求参数

```json
{
  "loginName": "frontdesk01",
  "password": "Password123!",
  "rememberMe": true
}
```

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `loginName` | string | 是 | 员工登录账号 |
| `password` | string | 是 | 密码 |
| `rememberMe` | boolean | 否 | 是否延长会话 |

#### 示例请求

```http
POST /api/v1/auth/login
Content-Type: application/json

{
  "loginName": "frontdesk01",
  "password": "Password123!",
  "rememberMe": true
}
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGciOi...",
    "refreshToken": "eyJhbGciOi...",
    "expiresIn": 3600,
    "tokenType": "Bearer",
    "user": {
      "employeeId": "964de913-f7fd-4c76-8fa0-d45e021bca89",
      "employeeName": "李前台",
      "loginName": "frontdesk01",
      "status": "active",
      "roles": [
        {
          "roleId": "827d3f66-a944-44f2-bcd1-5dc45908f1e3",
          "roleName": "前台员工"
        }
      ],
      "permissions": [
        "room_board.view",
        "reservation.create",
        "checkin.create",
        "checkout.create",
        "cashier.payment"
      ],
      "passwordResetRequired": false
    }
  },
  "meta": {
    "requestId": "req_login_001",
    "timestamp": "2026-05-22T10:30:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `AUTH_INVALID_CREDENTIALS` | `401` | 账号或密码错误 |
| `AUTH_USER_DISABLED` | `403` | 员工已停用 |
| `VALIDATION_ERROR` | `400` | 参数缺失 |
| `RATE_LIMITED` | `429` | 登录失败次数过多 |

### 9.2 退出登录

| 项 | 内容 |
| --- | --- |
| 路径 | `POST /api/v1/auth/logout` |
| 鉴权 | 是 |
| 权限 | 登录用户 |
| 状态码 | `204` |

#### 请求参数

无请求体。

#### 示例请求

```http
POST /api/v1/auth/logout
Authorization: Bearer eyJhbGciOi...
```

#### 示例返回

无返回体。

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `AUTH_TOKEN_MISSING` | `401` | 未传 Token |
| `AUTH_TOKEN_INVALID` | `401` | Token 无效 |

### 9.3 获取当前用户

| 项 | 内容 |
| --- | --- |
| 路径 | `GET /api/v1/auth/me` |
| 鉴权 | 是 |
| 权限 | 登录用户 |
| 状态码 | `200` |

#### 请求参数

无。

#### 示例请求

```http
GET /api/v1/auth/me
Authorization: Bearer eyJhbGciOi...
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "employeeId": "964de913-f7fd-4c76-8fa0-d45e021bca89",
    "employeeName": "李前台",
    "loginName": "frontdesk01",
    "phone": "13800180000",
    "status": "active",
    "lastLoginAt": "2026-05-22T09:00:00+08:00",
    "roles": [
      {
        "roleId": "827d3f66-a944-44f2-bcd1-5dc45908f1e3",
        "roleName": "前台员工"
      }
    ],
    "permissions": [
      "room_board.view",
      "reservation.create",
      "checkin.create",
      "checkout.create",
      "cashier.payment"
    ]
  },
  "meta": {
    "requestId": "req_me_001",
    "timestamp": "2026-05-22T10:30:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `AUTH_TOKEN_MISSING` | `401` | 未传 Token |
| `AUTH_TOKEN_INVALID` | `401` | Token 无效 |
| `AUTH_USER_DISABLED` | `403` | 员工已停用 |

## 10. 房型 API

### 10.1 创建房型

| 项 | 内容 |
| --- | --- |
| 路径 | `POST /api/v1/room-types` |
| 鉴权 | 是 |
| 权限 | `room_type.manage` |
| 状态码 | `201` |

#### 请求参数

```json
{
  "roomTypeCode": "DLX-KING",
  "roomTypeName": "豪华大床房",
  "basePrice": 388.00,
  "maxOccupancy": 2,
  "bedType": "1 张 1.8m 大床",
  "areaSqm": 28.00,
  "breakfastPolicy": "double",
  "sortOrder": 10
}
```

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `roomTypeCode` | string | 否 | 房型编码，唯一 |
| `roomTypeName` | string | 是 | 房型名称，唯一 |
| `basePrice` | number | 是 | 基础房价，不能小于 0 |
| `maxOccupancy` | integer | 是 | 可住人数，1-10 |
| `bedType` | string | 否 | 床型说明 |
| `areaSqm` | number | 否 | 面积 |
| `breakfastPolicy` | string | 否 | `none`、`single`、`double`、`multiple` |
| `sortOrder` | integer | 否 | 排序 |

#### 示例请求

```http
POST /api/v1/room-types
Authorization: Bearer eyJhbGciOi...
Content-Type: application/json
Idempotency-Key: 8dc3c82c-e546-4e94-a495-21d2a43db25f

{
  "roomTypeCode": "DLX-KING",
  "roomTypeName": "豪华大床房",
  "basePrice": 388.00,
  "maxOccupancy": 2,
  "bedType": "1 张 1.8m 大床",
  "areaSqm": 28.00,
  "breakfastPolicy": "double",
  "sortOrder": 10
}
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "roomTypeId": "0da05fb2-8886-4c14-88ed-9daacac90f8a",
    "roomTypeCode": "DLX-KING",
    "roomTypeName": "豪华大床房",
    "basePrice": 388.00,
    "maxOccupancy": 2,
    "bedType": "1 张 1.8m 大床",
    "areaSqm": 28.00,
    "breakfastPolicy": "double",
    "status": "active",
    "sortOrder": 10,
    "createdAt": "2026-05-22T10:30:00+08:00",
    "updatedAt": "2026-05-22T10:30:00+08:00"
  },
  "meta": {
    "requestId": "req_room_type_create_001",
    "timestamp": "2026-05-22T10:30:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `PERMISSION_DENIED` | `403` | 无房型管理权限 |
| `VALIDATION_ERROR` | `400` | 参数错误 |
| `DUPLICATE_RESOURCE` | `409` | 房型名称或编码重复 |

### 10.2 获取房型列表

| 项 | 内容 |
| --- | --- |
| 路径 | `GET /api/v1/room-types` |
| 鉴权 | 是 |
| 权限 | `room_type.view` |
| 状态码 | `200` |

#### 查询参数

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `status` | string | 否 | `active`、`inactive` |
| `keyword` | string | 否 | 房型名称或编码 |
| `page` | integer | 否 | 页码 |
| `pageSize` | integer | 否 | 每页数量 |
| `sortBy` | string | 否 | `sortOrder`、`basePrice`、`createdAt` |
| `sortOrder` | string | 否 | `asc`、`desc` |

#### 示例请求

```http
GET /api/v1/room-types?status=active&page=1&pageSize=20&sortBy=sortOrder&sortOrder=asc
Authorization: Bearer eyJhbGciOi...
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "roomTypeId": "0da05fb2-8886-4c14-88ed-9daacac90f8a",
        "roomTypeCode": "DLX-KING",
        "roomTypeName": "豪华大床房",
        "basePrice": 388.00,
        "maxOccupancy": 2,
        "bedType": "1 张 1.8m 大床",
        "areaSqm": 28.00,
        "breakfastPolicy": "double",
        "status": "active",
        "sortOrder": 10,
        "roomCount": 12
      }
    ],
    "pagination": {
      "page": 1,
      "pageSize": 20,
      "total": 1,
      "totalPages": 1,
      "hasNext": false,
      "hasPrev": false
    }
  },
  "meta": {
    "requestId": "req_room_type_list_001",
    "timestamp": "2026-05-22T10:30:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `PERMISSION_DENIED` | `403` | 无查看权限 |
| `VALIDATION_ERROR` | `400` | 分页或排序参数非法 |

### 10.3 修改房型

| 项 | 内容 |
| --- | --- |
| 路径 | `PATCH /api/v1/room-types/{roomTypeId}` |
| 鉴权 | 是 |
| 权限 | `room_type.manage` |
| 状态码 | `200` |

#### 路径参数

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `roomTypeId` | uuid | 是 | 房型 ID |

#### 请求参数

```json
{
  "roomTypeName": "行政大床房",
  "basePrice": 428.00,
  "maxOccupancy": 2,
  "bedType": "1 张 1.8m 大床",
  "areaSqm": 30.00,
  "breakfastPolicy": "double",
  "status": "active",
  "sortOrder": 20
}
```

所有字段均可选，至少传一个可修改字段。

#### 示例请求

```http
PATCH /api/v1/room-types/0da05fb2-8886-4c14-88ed-9daacac90f8a
Authorization: Bearer eyJhbGciOi...
Content-Type: application/json

{
  "basePrice": 428.00,
  "sortOrder": 20
}
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "roomTypeId": "0da05fb2-8886-4c14-88ed-9daacac90f8a",
    "roomTypeCode": "DLX-KING",
    "roomTypeName": "豪华大床房",
    "basePrice": 428.00,
    "maxOccupancy": 2,
    "bedType": "1 张 1.8m 大床",
    "areaSqm": 28.00,
    "breakfastPolicy": "double",
    "status": "active",
    "sortOrder": 20,
    "updatedAt": "2026-05-22T10:40:00+08:00"
  },
  "meta": {
    "requestId": "req_room_type_update_001",
    "timestamp": "2026-05-22T10:40:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `ROOM_TYPE_NOT_FOUND` | `404` | 房型不存在 |
| `PERMISSION_DENIED` | `403` | 无管理权限 |
| `VALIDATION_ERROR` | `400` | 参数错误 |
| `DUPLICATE_RESOURCE` | `409` | 房型名称或编码重复 |

### 10.4 删除房型

| 项 | 内容 |
| --- | --- |
| 路径 | `DELETE /api/v1/room-types/{roomTypeId}` |
| 鉴权 | 是 |
| 权限 | `room_type.manage` |
| 状态码 | `200` |

说明：删除房型为软删除，实际更新 `status = inactive`。若存在启用房间或未来有效订单，默认不允许删除。

#### 查询参数

| 参数 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `force` | boolean | 否 | `false` | 是否强制停用。强制停用不影响历史订单，但仍不能影响有效未来订单 |

#### 示例请求

```http
DELETE /api/v1/room-types/0da05fb2-8886-4c14-88ed-9daacac90f8a
Authorization: Bearer eyJhbGciOi...
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "roomTypeId": "0da05fb2-8886-4c14-88ed-9daacac90f8a",
    "status": "inactive",
    "deletedAt": "2026-05-22T10:50:00+08:00"
  },
  "meta": {
    "requestId": "req_room_type_delete_001",
    "timestamp": "2026-05-22T10:50:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `ROOM_TYPE_NOT_FOUND` | `404` | 房型不存在 |
| `RESOURCE_CONFLICT` | `409` | 存在启用房间或未来有效订单 |
| `PERMISSION_DENIED` | `403` | 无管理权限 |

## 11. 房间 API

### 11.1 获取房态列表

| 项 | 内容 |
| --- | --- |
| 路径 | `GET /api/v1/rooms/board` |
| 鉴权 | 是 |
| 权限 | `room_board.view` |
| 状态码 | `200` |

#### 查询参数

| 参数 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `date` | date | 否 | 今天 | 看板日期 |
| `roomTypeId` | uuid | 否 | 无 | 房型筛选 |
| `floor` | string | 否 | 无 | 楼层筛选 |
| `holdType` | string | 否 | 无 | `reservation`、`in_house`、`maintenance`、`manual_lock` |
| `cleanStatus` | string | 否 | 无 | `clean`、`dirty`、`cleaning` |
| `keyword` | string | 否 | 无 | 房号搜索 |

#### 示例请求

```http
GET /api/v1/rooms/board?date=2026-06-01&roomTypeId=0da05fb2-8886-4c14-88ed-9daacac90f8a
Authorization: Bearer eyJhbGciOi...
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "date": "2026-06-01",
    "summary": {
      "totalRooms": 50,
      "availableRooms": 28,
      "reservedRooms": 10,
      "inHouseRooms": 8,
      "dirtyRooms": 3,
      "maintenanceRooms": 1,
      "lockedRooms": 0
    },
    "items": [
      {
        "roomId": "dc4f8407-3a3a-485e-83c1-248b56f3e5ad",
        "roomNo": "301",
        "roomTypeId": "0da05fb2-8886-4c14-88ed-9daacac90f8a",
        "roomTypeName": "豪华大床房",
        "floor": "3F",
        "operationalStatus": "active",
        "cleanStatus": "clean",
        "hold": {
          "holdId": "199031b0-679d-4f68-9eb9-a755ba69893c",
          "holdType": "reservation",
          "holdStatus": "active",
          "startDate": "2026-06-01",
          "endDate": "2026-06-03",
          "orderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
          "orderNo": "R202605220001",
          "orderRoomId": "d99416d9-7645-4d03-978d-403ffdf0f125",
          "contactName": "张三",
          "contactPhoneMasked": "138****1234"
        },
        "availableActions": [
          "viewReservation",
          "checkIn"
        ]
      }
    ]
  },
  "meta": {
    "requestId": "req_room_board_001",
    "timestamp": "2026-05-22T10:30:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `PERMISSION_DENIED` | `403` | 无房态看板权限 |
| `VALIDATION_ERROR` | `400` | 日期或筛选参数非法 |

### 11.2 修改房态

| 项 | 内容 |
| --- | --- |
| 路径 | `PATCH /api/v1/rooms/{roomId}/status` |
| 鉴权 | 是 |
| 权限 | `room.status.update` |
| 状态码 | `200` |

#### 路径参数

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `roomId` | uuid | 是 | 房间 ID |

#### 请求参数

```json
{
  "action": "setMaintenance",
  "cleanStatus": "dirty",
  "operationalStatus": "active",
  "startDate": "2026-06-01",
  "endDate": "2026-06-03",
  "reason": "空调维修"
}
```

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `action` | string | 是 | `setClean`、`setDirty`、`setCleaning`、`setMaintenance`、`releaseMaintenance`、`setLock`、`releaseLock`、`setInactive`、`setActive` |
| `cleanStatus` | string | 视动作 | 清扫状态 |
| `operationalStatus` | string | 视动作 | 运营状态 |
| `startDate` | date | 维修/锁房必填 | 占用开始日期 |
| `endDate` | date | 维修/锁房必填 | 占用结束日期 |
| `reason` | string | 维修/锁房/停用必填 | 原因 |

#### 示例请求

```http
PATCH /api/v1/rooms/dc4f8407-3a3a-485e-83c1-248b56f3e5ad/status
Authorization: Bearer eyJhbGciOi...
Content-Type: application/json
Idempotency-Key: f2d4f4f6-c968-464e-ab7d-ac0af3b9876a

{
  "action": "setMaintenance",
  "startDate": "2026-06-01",
  "endDate": "2026-06-03",
  "reason": "空调维修"
}
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "roomId": "dc4f8407-3a3a-485e-83c1-248b56f3e5ad",
    "roomNo": "301",
    "operationalStatus": "active",
    "cleanStatus": "clean",
    "hold": {
      "holdId": "54d00b45-8b1f-48bf-af6e-d26a17003eee",
      "holdType": "maintenance",
      "holdStatus": "active",
      "startDate": "2026-06-01",
      "endDate": "2026-06-03",
      "reason": "空调维修"
    },
    "updatedAt": "2026-05-22T10:30:00+08:00"
  },
  "meta": {
    "requestId": "req_room_status_001",
    "timestamp": "2026-05-22T10:30:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `ROOM_NOT_FOUND` | `404` | 房间不存在 |
| `ROOM_DATE_CONFLICT` | `409` | 维修/锁房日期与预订或入住冲突 |
| `ORDER_DATE_INVALID` | `400` | 日期不合法 |
| `PERMISSION_DENIED` | `403` | 无权限 |

### 11.3 房间详情

| 项 | 内容 |
| --- | --- |
| 路径 | `GET /api/v1/rooms/{roomId}` |
| 鉴权 | 是 |
| 权限 | `room.view` |
| 状态码 | `200` |

#### 查询参数

| 参数 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `includeFutureHolds` | boolean | 否 | `true` | 是否返回未来占用 |

#### 示例请求

```http
GET /api/v1/rooms/dc4f8407-3a3a-485e-83c1-248b56f3e5ad?includeFutureHolds=true
Authorization: Bearer eyJhbGciOi...
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "roomId": "dc4f8407-3a3a-485e-83c1-248b56f3e5ad",
    "roomNo": "301",
    "roomTypeId": "0da05fb2-8886-4c14-88ed-9daacac90f8a",
    "roomTypeName": "豪华大床房",
    "building": "A",
    "floor": "3F",
    "direction": "南",
    "operationalStatus": "active",
    "cleanStatus": "clean",
    "remark": "靠近电梯",
    "futureHolds": [
      {
        "holdId": "199031b0-679d-4f68-9eb9-a755ba69893c",
        "holdType": "reservation",
        "startDate": "2026-06-01",
        "endDate": "2026-06-03",
        "orderNo": "R202605220001",
        "contactName": "张三"
      }
    ],
    "createdAt": "2026-05-22T10:00:00+08:00",
    "updatedAt": "2026-05-22T10:30:00+08:00"
  },
  "meta": {
    "requestId": "req_room_detail_001",
    "timestamp": "2026-05-22T10:30:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `ROOM_NOT_FOUND` | `404` | 房间不存在 |
| `PERMISSION_DENIED` | `403` | 无查看权限 |

## 12. 预订 API

### 12.1 创建预订

| 项 | 内容 |
| --- | --- |
| 路径 | `POST /api/v1/reservations` |
| 鉴权 | 是 |
| 权限 | `reservation.create` |
| 状态码 | `201` |

#### 请求参数

```json
{
  "contactName": "张三",
  "contactPhone": "13800181234",
  "source": "phone",
  "guaranteeUntil": "2026-06-01T18:00:00+08:00",
  "remark": "需要安静房间",
  "internalRemark": "老客户",
  "rooms": [
    {
      "roomTypeId": "0da05fb2-8886-4c14-88ed-9daacac90f8a",
      "roomId": null,
      "arrivalDate": "2026-06-01",
      "departureDate": "2026-06-03",
      "nightlyRate": 388.00,
      "roomNoVisible": false
    }
  ],
  "deposit": {
    "amount": 200.00,
    "paymentMethod": "wechat",
    "transactionNo": "wx202605220001",
    "remark": "预收订金"
  }
}
```

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `contactName` | string | 是 | 预订人姓名 |
| `contactPhone` | string | 是 | 预订人手机号 |
| `source` | string | 是 | `phone`、`wechat`、`otaManual`、`corporate`、`other` |
| `guaranteeUntil` | datetime | 否 | 保留到时间 |
| `remark` | string | 否 | 客人备注 |
| `internalRemark` | string | 否 | 内部备注 |
| `rooms` | array | 是 | 预订房间行，至少 1 条 |
| `rooms[].roomTypeId` | uuid | 是 | 房型 ID |
| `rooms[].roomId` | uuid/null | 否 | 指定房号。不传则系统自动占房但前台隐藏 |
| `rooms[].arrivalDate` | date | 是 | 到店日期 |
| `rooms[].departureDate` | date | 是 | 离店日期，必须晚于到店日期 |
| `rooms[].nightlyRate` | number | 是 | 每晚房价 |
| `rooms[].roomNoVisible` | boolean | 否 | 是否显示已分配房号 |
| `deposit.amount` | number | 否 | 订金金额 |
| `deposit.paymentMethod` | string | 订金大于 0 时必填 | 支付方式 |
| `deposit.transactionNo` | string | 否 | 支付流水号 |
| `deposit.remark` | string | 否 | 订金备注 |

#### 示例请求

```http
POST /api/v1/reservations
Authorization: Bearer eyJhbGciOi...
Content-Type: application/json
Idempotency-Key: 5a4d9f18-7a15-4a99-b957-4712d2012740

{
  "contactName": "张三",
  "contactPhone": "13800181234",
  "source": "phone",
  "guaranteeUntil": "2026-06-01T18:00:00+08:00",
  "remark": "需要安静房间",
  "rooms": [
    {
      "roomTypeId": "0da05fb2-8886-4c14-88ed-9daacac90f8a",
      "arrivalDate": "2026-06-01",
      "departureDate": "2026-06-03",
      "nightlyRate": 388.00,
      "roomNoVisible": false
    }
  ],
  "deposit": {
    "amount": 200.00,
    "paymentMethod": "wechat",
    "transactionNo": "wx202605220001"
  }
}
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "orderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
    "orderNo": "R202605220001",
    "orderType": "reservation",
    "status": "reserved",
    "source": "phone",
    "contactName": "张三",
    "contactPhone": "13800181234",
    "guaranteeUntil": "2026-06-01T18:00:00+08:00",
    "rooms": [
      {
        "orderRoomId": "d99416d9-7645-4d03-978d-403ffdf0f125",
        "roomTypeId": "0da05fb2-8886-4c14-88ed-9daacac90f8a",
        "roomTypeName": "豪华大床房",
        "roomId": "dc4f8407-3a3a-485e-83c1-248b56f3e5ad",
        "roomNo": null,
        "arrivalDate": "2026-06-01",
        "departureDate": "2026-06-03",
        "nightlyRate": 388.00,
        "status": "reserved",
        "allocationMode": "autoHold",
        "roomNoVisible": false
      }
    ],
    "billSummary": {
      "totalCharge": 776.00,
      "totalDeposit": 200.00,
      "totalPaid": 0.00,
      "balanceDue": 576.00
    },
    "createdAt": "2026-05-22T10:30:00+08:00"
  },
  "meta": {
    "requestId": "req_reservation_create_001",
    "timestamp": "2026-05-22T10:30:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `VALIDATION_ERROR` | `400` | 参数缺失或格式错误 |
| `ORDER_DATE_INVALID` | `400` | 离店日期不晚于到店日期 |
| `ROOM_TYPE_NOT_FOUND` | `404` | 房型不存在 |
| `ROOM_TYPE_INACTIVE` | `422` | 房型已停用 |
| `ROOM_DATE_CONFLICT` | `409` | 指定房间日期冲突 |
| `ROOM_TYPE_INVENTORY_SHORTAGE` | `409` | 未指定房号时该房型库存不足 |
| `PAYMENT_AMOUNT_INVALID` | `400` | 订金金额不合法 |
| `PERMISSION_DENIED` | `403` | 无创建预订权限 |

### 12.2 查询预订列表

| 项 | 内容 |
| --- | --- |
| 路径 | `GET /api/v1/reservations` |
| 鉴权 | 是 |
| 权限 | `reservation.view` |
| 状态码 | `200` |

#### 查询参数

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `status` | string | 否 | `reserved,cancelled,no_show,checked_in` |
| `arrivalStartDate` | date | 否 | 到店开始日期 |
| `arrivalEndDate` | date | 否 | 到店结束日期 |
| `departureStartDate` | date | 否 | 离店开始日期 |
| `departureEndDate` | date | 否 | 离店结束日期 |
| `roomTypeId` | uuid | 否 | 房型 ID |
| `keyword` | string | 否 | 姓名、手机号、订单号 |
| `page` | integer | 否 | 页码 |
| `pageSize` | integer | 否 | 每页数量 |

#### 示例请求

```http
GET /api/v1/reservations?status=reserved&arrivalStartDate=2026-06-01&arrivalEndDate=2026-06-07&page=1&pageSize=20
Authorization: Bearer eyJhbGciOi...
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "orderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
        "orderNo": "R202605220001",
        "status": "reserved",
        "source": "phone",
        "contactName": "张三",
        "contactPhoneMasked": "138****1234",
        "arrivalDate": "2026-06-01",
        "departureDate": "2026-06-03",
        "roomCount": 1,
        "roomTypeNames": ["豪华大床房"],
        "totalAmount": 776.00,
        "depositAmount": 200.00,
        "createdAt": "2026-05-22T10:30:00+08:00"
      }
    ],
    "pagination": {
      "page": 1,
      "pageSize": 20,
      "total": 1,
      "totalPages": 1,
      "hasNext": false,
      "hasPrev": false
    }
  },
  "meta": {
    "requestId": "req_reservation_list_001",
    "timestamp": "2026-05-22T10:30:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `VALIDATION_ERROR` | `400` | 查询参数非法 |
| `PERMISSION_DENIED` | `403` | 无查看预订权限 |

### 12.3 查询预订详情

| 项 | 内容 |
| --- | --- |
| 路径 | `GET /api/v1/reservations/{orderId}` |
| 鉴权 | 是 |
| 权限 | `reservation.view` |
| 状态码 | `200` |

#### 示例请求

```http
GET /api/v1/reservations/64f22a67-8804-4f3a-a03c-8bbd535968a5
Authorization: Bearer eyJhbGciOi...
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "orderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
    "orderNo": "R202605220001",
    "orderType": "reservation",
    "status": "reserved",
    "source": "phone",
    "contactName": "张三",
    "contactPhone": "13800181234",
    "guaranteeUntil": "2026-06-01T18:00:00+08:00",
    "remark": "需要安静房间",
    "internalRemark": "老客户",
    "rooms": [
      {
        "orderRoomId": "d99416d9-7645-4d03-978d-403ffdf0f125",
        "roomTypeId": "0da05fb2-8886-4c14-88ed-9daacac90f8a",
        "roomTypeName": "豪华大床房",
        "roomId": "dc4f8407-3a3a-485e-83c1-248b56f3e5ad",
        "roomNo": "301",
        "arrivalDate": "2026-06-01",
        "departureDate": "2026-06-03",
        "nightlyRate": 388.00,
        "status": "reserved",
        "allocationMode": "autoHold",
        "roomNoVisible": false
      }
    ],
    "billSummary": {
      "totalCharge": 776.00,
      "totalPayment": 0.00,
      "totalDeposit": 200.00,
      "totalRefund": 0.00,
      "balanceDue": 576.00,
      "refundableAmount": 200.00
    },
    "createdAt": "2026-05-22T10:30:00+08:00",
    "updatedAt": "2026-05-22T10:30:00+08:00"
  },
  "meta": {
    "requestId": "req_reservation_detail_001",
    "timestamp": "2026-05-22T10:30:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `RESERVATION_NOT_FOUND` | `404` | 预订不存在 |
| `PERMISSION_DENIED` | `403` | 无查看权限 |

### 12.4 修改预订

| 项 | 内容 |
| --- | --- |
| 路径 | `PATCH /api/v1/reservations/{orderId}` |
| 鉴权 | 是 |
| 权限 | `reservation.update` |
| 状态码 | `200` |

#### 请求参数

```json
{
  "contactName": "张三",
  "contactPhone": "13800181234",
  "guaranteeUntil": "2026-06-01T20:00:00+08:00",
  "remark": "改为高楼层",
  "internalRemark": "电话确认过",
  "rooms": [
    {
      "orderRoomId": "d99416d9-7645-4d03-978d-403ffdf0f125",
      "roomTypeId": "0da05fb2-8886-4c14-88ed-9daacac90f8a",
      "roomId": "dc4f8407-3a3a-485e-83c1-248b56f3e5ad",
      "arrivalDate": "2026-06-02",
      "departureDate": "2026-06-04",
      "nightlyRate": 388.00,
      "roomNoVisible": true
    }
  ]
}
```

说明：

- 修改日期、房型、指定房号时，必须重新校验 `room_calendar_holds`。
- 若新日期与其他占用冲突，返回 `ROOM_DATE_CONFLICT` 或 `ROOM_TYPE_INVENTORY_SHORTAGE`。
- 已入住、已取消、已退房订单不能按预订接口修改。

#### 示例请求

```http
PATCH /api/v1/reservations/64f22a67-8804-4f3a-a03c-8bbd535968a5
Authorization: Bearer eyJhbGciOi...
Content-Type: application/json
Idempotency-Key: fa432d01-d918-4ea5-bbf2-b2c53d571fd2

{
  "guaranteeUntil": "2026-06-01T20:00:00+08:00",
  "remark": "改为高楼层"
}
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "orderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
    "orderNo": "R202605220001",
    "status": "reserved",
    "guaranteeUntil": "2026-06-01T20:00:00+08:00",
    "remark": "改为高楼层",
    "updatedAt": "2026-05-22T10:45:00+08:00"
  },
  "meta": {
    "requestId": "req_reservation_update_001",
    "timestamp": "2026-05-22T10:45:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `RESERVATION_NOT_FOUND` | `404` | 预订不存在 |
| `ORDER_STATUS_INVALID` | `422` | 当前状态不允许修改 |
| `ROOM_DATE_CONFLICT` | `409` | 新房间或新日期冲突 |
| `ROOM_TYPE_INVENTORY_SHORTAGE` | `409` | 房型库存不足 |
| `VALIDATION_ERROR` | `400` | 参数错误 |
| `PERMISSION_DENIED` | `403` | 无修改权限 |

### 12.5 取消预订

| 项 | 内容 |
| --- | --- |
| 路径 | `POST /api/v1/reservations/{orderId}/cancel` |
| 鉴权 | 是 |
| 权限 | `reservation.cancel` |
| 状态码 | `200` |

#### 请求参数

```json
{
  "cancelReason": "客人行程取消",
  "depositHandling": "refund",
  "refund": {
    "amount": 200.00,
    "paymentMethod": "wechat",
    "transactionNo": "wxrefund202605220001",
    "remark": "退还订金"
  }
}
```

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `cancelReason` | string | 是 | 取消原因 |
| `depositHandling` | string | 否 | `refund`、`keepAsPenalty`、`keepInAccount` |
| `refund.amount` | number | 退订金时必填 | 退款金额 |
| `refund.paymentMethod` | string | 退订金时必填 | 退款方式 |
| `refund.transactionNo` | string | 否 | 退款流水 |
| `refund.remark` | string | 否 | 备注 |

#### 示例请求

```http
POST /api/v1/reservations/64f22a67-8804-4f3a-a03c-8bbd535968a5/cancel
Authorization: Bearer eyJhbGciOi...
Content-Type: application/json
Idempotency-Key: 279674d9-a3fa-47e0-82d9-ccf86acc328d

{
  "cancelReason": "客人行程取消",
  "depositHandling": "refund",
  "refund": {
    "amount": 200.00,
    "paymentMethod": "wechat",
    "transactionNo": "wxrefund202605220001"
  }
}
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "orderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
    "orderNo": "R202605220001",
    "status": "cancelled",
    "cancelReason": "客人行程取消",
    "cancelledAt": "2026-05-22T11:00:00+08:00",
    "releasedHolds": [
      {
        "holdId": "199031b0-679d-4f68-9eb9-a755ba69893c",
        "holdStatus": "cancelled"
      }
    ],
    "refundLedgerEntryId": "57f3239d-8a28-4099-9e8b-ad8ee51a531e"
  },
  "meta": {
    "requestId": "req_reservation_cancel_001",
    "timestamp": "2026-05-22T11:00:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `RESERVATION_NOT_FOUND` | `404` | 预订不存在 |
| `RESERVATION_ALREADY_CANCELLED` | `422` | 预订已取消 |
| `ORDER_STATUS_INVALID` | `422` | 已入住或已退房不能取消 |
| `REFUND_AMOUNT_EXCEEDED` | `422` | 退款超过可退金额 |
| `PERMISSION_DENIED` | `403` | 无取消或退款权限 |

## 13. 入住 API

### 13.1 办理入住

| 项 | 内容 |
| --- | --- |
| 路径 | `POST /api/v1/check-ins` |
| 鉴权 | 是 |
| 权限 | `checkin.create` |
| 状态码 | `201` |

#### 请求参数

```json
{
  "reservationOrderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
  "orderRoomId": "d99416d9-7645-4d03-978d-403ffdf0f125",
  "roomId": "dc4f8407-3a3a-485e-83c1-248b56f3e5ad",
  "arrivalDate": "2026-06-01",
  "departureDate": "2026-06-03",
  "nightlyRate": 388.00,
  "guests": [
    {
      "guestName": "张三",
      "phone": "13800181234",
      "docType": "idCard",
      "docNo": "310101199001011234",
      "isPrimary": true
    }
  ],
  "deposit": {
    "amount": 300.00,
    "paymentMethod": "cash",
    "remark": "入住押金"
  },
  "payment": {
    "amount": 576.00,
    "paymentMethod": "wechat",
    "transactionNo": "wxpay202606010001"
  },
  "allowDirtyRoom": false,
  "remark": "客人已到店"
}
```

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `reservationOrderId` | uuid | 否 | 预订转入住时传 |
| `orderRoomId` | uuid | 预订转入住时必填 | 预订单房间行 |
| `roomId` | uuid | 是 | 入住房间 |
| `arrivalDate` | date | 直接入住必填 | 入住日期 |
| `departureDate` | date | 是 | 离店日期 |
| `nightlyRate` | number | 直接入住必填 | 每晚房价 |
| `guests` | array | 是 | 住客信息，至少 1 人 |
| `guests[].guestName` | string | 是 | 姓名 |
| `guests[].phone` | string | 否 | 手机号 |
| `guests[].docType` | string | 是 | `idCard`、`passport`、`other` |
| `guests[].docNo` | string | 是 | 证件号 |
| `guests[].isPrimary` | boolean | 是 | 是否主住客 |
| `deposit` | object | 否 | 押金 |
| `payment` | object | 否 | 房费收款 |
| `allowDirtyRoom` | boolean | 否 | 是否允许空脏房入住，需要权限 |
| `remark` | string | 否 | 备注 |

#### 示例请求

```http
POST /api/v1/check-ins
Authorization: Bearer eyJhbGciOi...
Content-Type: application/json
Idempotency-Key: e949c97d-5120-4599-baa7-f0512bbfd9cd

{
  "reservationOrderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
  "orderRoomId": "d99416d9-7645-4d03-978d-403ffdf0f125",
  "roomId": "dc4f8407-3a3a-485e-83c1-248b56f3e5ad",
  "departureDate": "2026-06-03",
  "guests": [
    {
      "guestName": "张三",
      "phone": "13800181234",
      "docType": "idCard",
      "docNo": "310101199001011234",
      "isPrimary": true
    }
  ],
  "deposit": {
    "amount": 300.00,
    "paymentMethod": "cash"
  }
}
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "orderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
    "orderNo": "R202605220001",
    "status": "checked_in",
    "orderRoomId": "d99416d9-7645-4d03-978d-403ffdf0f125",
    "roomId": "dc4f8407-3a3a-485e-83c1-248b56f3e5ad",
    "roomNo": "301",
    "actualCheckInAt": "2026-06-01T15:20:00+08:00",
    "guests": [
      {
        "guestId": "d8b6bf69-40b1-4d04-b406-4e66b256487e",
        "guestName": "张三",
        "docType": "idCard",
        "docNoMasked": "310101********1234",
        "isPrimary": true
      }
    ],
    "billSummary": {
      "totalCharge": 776.00,
      "totalPayment": 0.00,
      "totalDeposit": 500.00,
      "balanceDue": 276.00
    }
  },
  "meta": {
    "requestId": "req_checkin_001",
    "timestamp": "2026-06-01T15:20:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `RESERVATION_NOT_FOUND` | `404` | 预订不存在 |
| `ORDER_STATUS_INVALID` | `422` | 已取消、已入住或已退房 |
| `ROOM_NOT_FOUND` | `404` | 房间不存在 |
| `ROOM_INACTIVE` | `422` | 房间停用 |
| `ROOM_NOT_CLEAN` | `422` | 房间为空脏且未授权 |
| `ROOM_DATE_CONFLICT` | `409` | 房间日期冲突 |
| `VALIDATION_ERROR` | `400` | 住客或日期参数错误 |
| `PERMISSION_DENIED` | `403` | 无入住权限 |

### 13.2 续住

| 项 | 内容 |
| --- | --- |
| 路径 | `POST /api/v1/stays/{orderRoomId}/extend` |
| 鉴权 | 是 |
| 权限 | `stay.extend` |
| 状态码 | `200` |

#### 请求参数

```json
{
  "newDepartureDate": "2026-06-05",
  "nightlyRate": 388.00,
  "collectPaymentNow": true,
  "payment": {
    "amount": 776.00,
    "paymentMethod": "wechat",
    "transactionNo": "wxpay202606030001"
  },
  "remark": "客人续住两晚"
}
```

#### 示例请求

```http
POST /api/v1/stays/d99416d9-7645-4d03-978d-403ffdf0f125/extend
Authorization: Bearer eyJhbGciOi...
Content-Type: application/json
Idempotency-Key: b91b7994-52e7-4a8d-8b04-471a027e9e06

{
  "newDepartureDate": "2026-06-05",
  "nightlyRate": 388.00,
  "collectPaymentNow": true,
  "payment": {
    "amount": 776.00,
    "paymentMethod": "wechat",
    "transactionNo": "wxpay202606030001"
  },
  "remark": "客人续住两晚"
}
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "orderRoomId": "d99416d9-7645-4d03-978d-403ffdf0f125",
    "orderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
    "oldDepartureDate": "2026-06-03",
    "newDepartureDate": "2026-06-05",
    "addedNights": 2,
    "addedRoomFee": 776.00,
    "hold": {
      "holdId": "199031b0-679d-4f68-9eb9-a755ba69893c",
      "startDate": "2026-06-01",
      "endDate": "2026-06-05"
    },
    "billSummary": {
      "totalCharge": 1552.00,
      "totalPayment": 776.00,
      "totalDeposit": 500.00,
      "balanceDue": 276.00
    }
  },
  "meta": {
    "requestId": "req_stay_extend_001",
    "timestamp": "2026-06-03T11:00:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `ORDER_NOT_FOUND` | `404` | 在住订单不存在 |
| `ORDER_STATUS_INVALID` | `422` | 非在住状态不能续住 |
| `ORDER_DATE_INVALID` | `400` | 新离店日期不晚于原离店日期 |
| `ROOM_DATE_CONFLICT` | `409` | 续住期间房间已有后续占用 |
| `PERMISSION_DENIED` | `403` | 无续住权限 |

### 13.3 换房

| 项 | 内容 |
| --- | --- |
| 路径 | `POST /api/v1/stays/{orderRoomId}/change-room` |
| 鉴权 | 是 |
| 权限 | `stay.change_room` |
| 状态码 | `200` |

#### 请求参数

```json
{
  "newRoomId": "e3a2bf05-2c45-4217-8fc6-f997551d7170",
  "newNightlyRate": 428.00,
  "changeAt": "2026-06-02T10:00:00+08:00",
  "reason": "客人要求远离电梯",
  "allowDirtyRoom": false
}
```

#### 示例请求

```http
POST /api/v1/stays/d99416d9-7645-4d03-978d-403ffdf0f125/change-room
Authorization: Bearer eyJhbGciOi...
Content-Type: application/json
Idempotency-Key: d892f4c1-3a59-43c2-a2d1-dad40bf1fdc8

{
  "newRoomId": "e3a2bf05-2c45-4217-8fc6-f997551d7170",
  "newNightlyRate": 428.00,
  "changeAt": "2026-06-02T10:00:00+08:00",
  "reason": "客人要求远离电梯",
  "allowDirtyRoom": false
}
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "orderRoomId": "d99416d9-7645-4d03-978d-403ffdf0f125",
    "oldRoom": {
      "roomId": "dc4f8407-3a3a-485e-83c1-248b56f3e5ad",
      "roomNo": "301",
      "cleanStatus": "dirty"
    },
    "newRoom": {
      "roomId": "e3a2bf05-2c45-4217-8fc6-f997551d7170",
      "roomNo": "305",
      "cleanStatus": "clean"
    },
    "newNightlyRate": 428.00,
    "changeAt": "2026-06-02T10:00:00+08:00",
    "reason": "客人要求远离电梯"
  },
  "meta": {
    "requestId": "req_change_room_001",
    "timestamp": "2026-06-02T10:00:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `ORDER_NOT_FOUND` | `404` | 在住记录不存在 |
| `ORDER_STATUS_INVALID` | `422` | 非在住状态不能换房 |
| `ROOM_NOT_FOUND` | `404` | 新房间不存在 |
| `ROOM_NOT_CLEAN` | `422` | 新房间空脏且未授权 |
| `ROOM_DATE_CONFLICT` | `409` | 新房间入住区间冲突 |
| `PERMISSION_DENIED` | `403` | 无换房或调价权限 |

### 13.4 退房

| 项 | 内容 |
| --- | --- |
| 路径 | `POST /api/v1/stays/{orderRoomId}/checkout` |
| 鉴权 | 是 |
| 权限 | `checkout.create` |
| 状态码 | `200` |

#### 请求参数

```json
{
  "actualCheckOutAt": "2026-06-03T11:30:00+08:00",
  "extraCharges": [
    {
      "chargeType": "damage",
      "amount": 50.00,
      "remark": "毛巾赔偿"
    }
  ],
  "payment": {
    "amount": 326.00,
    "paymentMethod": "alipay",
    "transactionNo": "alipay202606030001"
  },
  "depositRefund": {
    "amount": 500.00,
    "paymentMethod": "cash",
    "remark": "退还押金"
  },
  "allowOnAccount": false,
  "remark": "正常退房"
}
```

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `actualCheckOutAt` | datetime | 否 | 实际退房时间，默认当前时间 |
| `extraCharges` | array | 否 | 退房时补录费用 |
| `payment` | object | 应补金额大于 0 时必填 | 补收款 |
| `depositRefund` | object | 应退押金时必填 | 押金退款 |
| `allowOnAccount` | boolean | 否 | 是否允许挂账，需要权限 |
| `remark` | string | 否 | 退房备注 |

#### 示例请求

```http
POST /api/v1/stays/d99416d9-7645-4d03-978d-403ffdf0f125/checkout
Authorization: Bearer eyJhbGciOi...
Content-Type: application/json
Idempotency-Key: 2a52484f-0442-4281-9254-9801352d4a83

{
  "actualCheckOutAt": "2026-06-03T11:30:00+08:00",
  "extraCharges": [
    {
      "chargeType": "damage",
      "amount": 50.00,
      "remark": "毛巾赔偿"
    }
  ],
  "payment": {
    "amount": 326.00,
    "paymentMethod": "alipay",
    "transactionNo": "alipay202606030001"
  },
  "depositRefund": {
    "amount": 500.00,
    "paymentMethod": "cash"
  },
  "remark": "正常退房"
}
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "orderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
    "orderNo": "R202605220001",
    "orderStatus": "closed",
    "orderRoomId": "d99416d9-7645-4d03-978d-403ffdf0f125",
    "orderRoomStatus": "checked_out",
    "actualCheckOutAt": "2026-06-03T11:30:00+08:00",
    "room": {
      "roomId": "dc4f8407-3a3a-485e-83c1-248b56f3e5ad",
      "roomNo": "301",
      "cleanStatus": "dirty"
    },
    "billSummary": {
      "totalCharge": 826.00,
      "totalPayment": 326.00,
      "totalDeposit": 500.00,
      "totalDepositRefund": 500.00,
      "balanceDue": 0.00,
      "refundableAmount": 0.00
    }
  },
  "meta": {
    "requestId": "req_checkout_001",
    "timestamp": "2026-06-03T11:30:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `ORDER_NOT_FOUND` | `404` | 在住记录不存在 |
| `ORDER_STATUS_INVALID` | `422` | 非在住状态不能退房 |
| `LEDGER_NOT_BALANCED` | `422` | 账务未结清且不允许挂账 |
| `PAYMENT_AMOUNT_INVALID` | `400` | 收款或退款金额错误 |
| `REFUND_AMOUNT_EXCEEDED` | `422` | 退款超过可退金额 |
| `PERMISSION_DENIED` | `403` | 无退房、退款、挂账权限 |

## 14. 支付 API

### 14.1 创建支付

| 项 | 内容 |
| --- | --- |
| 路径 | `POST /api/v1/payments` |
| 鉴权 | 是 |
| 权限 | `cashier.payment` |
| 状态码 | `201` |

#### 请求参数

```json
{
  "orderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
  "orderRoomId": "d99416d9-7645-4d03-978d-403ffdf0f125",
  "paymentType": "payment",
  "amount": 576.00,
  "paymentMethod": "wechat",
  "transactionNo": "wxpay202606010001",
  "remark": "补收房费"
}
```

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `orderId` | uuid | 是 | 订单 ID |
| `orderRoomId` | uuid | 否 | 订单房间行 ID |
| `paymentType` | string | 是 | `payment`、`deposit` |
| `amount` | number | 是 | 金额，必须大于 0 |
| `paymentMethod` | string | 是 | `cash`、`wechat`、`alipay`、`bankCard`、`bankTransfer`、`otaCollect`、`onAccount` |
| `transactionNo` | string | 否 | 外部交易流水号 |
| `remark` | string | 否 | 备注 |

#### 示例请求

```http
POST /api/v1/payments
Authorization: Bearer eyJhbGciOi...
Content-Type: application/json
Idempotency-Key: 973ff5af-0ba9-4b27-8ec0-89d66c5df95a

{
  "orderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
  "paymentType": "payment",
  "amount": 576.00,
  "paymentMethod": "wechat",
  "transactionNo": "wxpay202606010001",
  "remark": "补收房费"
}
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "ledgerEntryId": "1cf6b47a-ad02-4a40-906a-9d37e1e5f4a8",
    "ledgerNo": "L202606010001",
    "orderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
    "entryType": "payment",
    "amount": 576.00,
    "paymentMethod": "wechat",
    "transactionNo": "wxpay202606010001",
    "status": "active",
    "occurredAt": "2026-06-01T15:30:00+08:00",
    "billSummary": {
      "totalCharge": 776.00,
      "totalPayment": 576.00,
      "totalDeposit": 200.00,
      "balanceDue": 0.00
    }
  },
  "meta": {
    "requestId": "req_payment_create_001",
    "timestamp": "2026-06-01T15:30:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `ORDER_NOT_FOUND` | `404` | 订单不存在 |
| `ORDER_STATUS_INVALID` | `422` | 订单状态不允许收款 |
| `PAYMENT_AMOUNT_INVALID` | `400` | 金额小于等于 0 |
| `DUPLICATE_RESOURCE` | `409` | 交易流水号重复 |
| `PERMISSION_DENIED` | `403` | 无收款权限 |

### 14.2 查询账单

| 项 | 内容 |
| --- | --- |
| 路径 | `GET /api/v1/orders/{orderId}/bill` |
| 鉴权 | 是 |
| 权限 | `cashier.view` |
| 状态码 | `200` |

#### 查询参数

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `includeVoided` | boolean | 否 | 是否包含作废流水 |

#### 示例请求

```http
GET /api/v1/orders/64f22a67-8804-4f3a-a03c-8bbd535968a5/bill?includeVoided=false
Authorization: Bearer eyJhbGciOi...
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "orderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
    "orderNo": "R202605220001",
    "summary": {
      "roomFee": 776.00,
      "otherCharges": 50.00,
      "discount": 0.00,
      "totalCharge": 826.00,
      "totalPayment": 326.00,
      "totalDeposit": 500.00,
      "totalRefund": 0.00,
      "totalDepositRefund": 500.00,
      "balanceDue": 0.00,
      "refundableAmount": 0.00
    },
    "entries": [
      {
        "ledgerEntryId": "a30e79b9-1565-4421-8064-c318690a9ff0",
        "ledgerNo": "L202606010001",
        "entryType": "charge",
        "chargeType": "roomFee",
        "amount": 776.00,
        "paymentMethod": null,
        "transactionNo": null,
        "status": "active",
        "remark": "房费 2 晚",
        "occurredAt": "2026-06-01T15:20:00+08:00",
        "createdByName": "李前台"
      },
      {
        "ledgerEntryId": "1cf6b47a-ad02-4a40-906a-9d37e1e5f4a8",
        "ledgerNo": "L202606010002",
        "entryType": "payment",
        "chargeType": null,
        "amount": 326.00,
        "paymentMethod": "alipay",
        "transactionNo": "alipay202606030001",
        "status": "active",
        "remark": "退房补收",
        "occurredAt": "2026-06-03T11:30:00+08:00",
        "createdByName": "李前台"
      }
    ]
  },
  "meta": {
    "requestId": "req_bill_001",
    "timestamp": "2026-06-03T11:35:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `ORDER_NOT_FOUND` | `404` | 订单不存在 |
| `PERMISSION_DENIED` | `403` | 无账单查看权限 |

### 14.3 退款

| 项 | 内容 |
| --- | --- |
| 路径 | `POST /api/v1/refunds` |
| 鉴权 | 是 |
| 权限 | `cashier.refund` |
| 状态码 | `201` |

#### 请求参数

```json
{
  "orderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
  "refundType": "depositRefund",
  "amount": 200.00,
  "paymentMethod": "wechat",
  "transactionNo": "wxrefund202606030001",
  "reason": "退还押金",
  "remark": "原路退回"
}
```

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `orderId` | uuid | 是 | 订单 ID |
| `refundType` | string | 是 | `refund`、`depositRefund` |
| `amount` | number | 是 | 退款金额 |
| `paymentMethod` | string | 是 | 退款方式 |
| `transactionNo` | string | 否 | 退款流水 |
| `reason` | string | 是 | 退款原因 |
| `remark` | string | 否 | 备注 |

#### 示例请求

```http
POST /api/v1/refunds
Authorization: Bearer eyJhbGciOi...
Content-Type: application/json
Idempotency-Key: 854e0adf-efdd-4931-bc2e-d12f3d0c6b43

{
  "orderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
  "refundType": "depositRefund",
  "amount": 200.00,
  "paymentMethod": "wechat",
  "transactionNo": "wxrefund202606030001",
  "reason": "退还押金",
  "remark": "原路退回"
}
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "ledgerEntryId": "57f3239d-8a28-4099-9e8b-ad8ee51a531e",
    "ledgerNo": "L202606030003",
    "orderId": "64f22a67-8804-4f3a-a03c-8bbd535968a5",
    "entryType": "depositRefund",
    "amount": 200.00,
    "paymentMethod": "wechat",
    "transactionNo": "wxrefund202606030001",
    "status": "active",
    "reason": "退还押金",
    "occurredAt": "2026-06-03T11:40:00+08:00",
    "billSummary": {
      "totalCharge": 776.00,
      "totalPayment": 576.00,
      "totalDeposit": 200.00,
      "totalDepositRefund": 200.00,
      "balanceDue": 0.00,
      "refundableAmount": 0.00
    }
  },
  "meta": {
    "requestId": "req_refund_001",
    "timestamp": "2026-06-03T11:40:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `ORDER_NOT_FOUND` | `404` | 订单不存在 |
| `PAYMENT_AMOUNT_INVALID` | `400` | 退款金额小于等于 0 |
| `REFUND_AMOUNT_EXCEEDED` | `422` | 退款超过可退金额 |
| `ORDER_STATUS_INVALID` | `422` | 当前订单状态不允许退款 |
| `DUPLICATE_RESOURCE` | `409` | 退款流水号重复 |
| `PERMISSION_DENIED` | `403` | 无退款权限 |

## 15. 报表 API

### 15.1 今日营业额

| 项 | 内容 |
| --- | --- |
| 路径 | `GET /api/v1/reports/revenue/today` |
| 鉴权 | 是 |
| 权限 | `report.revenue.view` |
| 状态码 | `200` |

#### 查询参数

| 参数 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `businessDate` | date | 否 | 今天 | 营业日期 |
| `metric` | string | 否 | `actualReceived` | `actualReceived`、`netRevenue`、`chargeRevenue` |

#### 示例请求

```http
GET /api/v1/reports/revenue/today?businessDate=2026-06-03&metric=actualReceived
Authorization: Bearer eyJhbGciOi...
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "businessDate": "2026-06-03",
    "metric": "actualReceived",
    "summary": {
      "totalRevenue": 12880.00,
      "totalPayment": 13280.00,
      "totalRefund": 400.00,
      "totalDeposit": 3000.00,
      "totalDepositRefund": 2600.00,
      "orderCount": 38,
      "checkedInCount": 12,
      "checkedOutCount": 15
    },
    "byPaymentMethod": [
      {
        "paymentMethod": "wechat",
        "amount": 6800.00,
        "count": 20
      },
      {
        "paymentMethod": "alipay",
        "amount": 4200.00,
        "count": 12
      },
      {
        "paymentMethod": "cash",
        "amount": 1880.00,
        "count": 6
      }
    ]
  },
  "meta": {
    "requestId": "req_report_revenue_today_001",
    "timestamp": "2026-06-03T23:00:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `VALIDATION_ERROR` | `400` | 日期或统计口径非法 |
| `PERMISSION_DENIED` | `403` | 无营业额报表权限 |

### 15.2 入住率

| 项 | 内容 |
| --- | --- |
| 路径 | `GET /api/v1/reports/occupancy-rate` |
| 鉴权 | 是 |
| 权限 | `report.occupancy.view` |
| 状态码 | `200` |

#### 查询参数

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `startDate` | date | 是 | 开始日期 |
| `endDate` | date | 是 | 结束日期，包含该日期 |
| `roomTypeId` | uuid | 否 | 房型筛选 |

#### 示例请求

```http
GET /api/v1/reports/occupancy-rate?startDate=2026-06-01&endDate=2026-06-07
Authorization: Bearer eyJhbGciOi...
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "startDate": "2026-06-01",
    "endDate": "2026-06-07",
    "summary": {
      "totalRoomNights": 350,
      "occupiedRoomNights": 238,
      "maintenanceRoomNights": 7,
      "availableRoomNights": 343,
      "occupancyRate": 0.6939
    },
    "daily": [
      {
        "date": "2026-06-01",
        "totalRooms": 50,
        "occupiedRooms": 32,
        "maintenanceRooms": 1,
        "availableRooms": 49,
        "occupancyRate": 0.6531
      },
      {
        "date": "2026-06-02",
        "totalRooms": 50,
        "occupiedRooms": 36,
        "maintenanceRooms": 1,
        "availableRooms": 49,
        "occupancyRate": 0.7347
      }
    ],
    "byRoomType": [
      {
        "roomTypeId": "0da05fb2-8886-4c14-88ed-9daacac90f8a",
        "roomTypeName": "豪华大床房",
        "totalRoomNights": 84,
        "occupiedRoomNights": 62,
        "occupancyRate": 0.7381
      }
    ]
  },
  "meta": {
    "requestId": "req_report_occupancy_001",
    "timestamp": "2026-06-07T23:00:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `VALIDATION_ERROR` | `400` | 日期范围不合法 |
| `ROOM_TYPE_NOT_FOUND` | `404` | 房型不存在 |
| `PERMISSION_DENIED` | `403` | 无入住率报表权限 |

### 15.3 房态统计

| 项 | 内容 |
| --- | --- |
| 路径 | `GET /api/v1/reports/room-status-summary` |
| 鉴权 | 是 |
| 权限 | `report.room_status.view` |
| 状态码 | `200` |

#### 查询参数

| 参数 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `date` | date | 否 | 今天 | 统计日期 |
| `roomTypeId` | uuid | 否 | 无 | 房型筛选 |

#### 示例请求

```http
GET /api/v1/reports/room-status-summary?date=2026-06-03
Authorization: Bearer eyJhbGciOi...
```

#### 示例返回

```json
{
  "success": true,
  "data": {
    "date": "2026-06-03",
    "summary": {
      "totalRooms": 50,
      "activeRooms": 49,
      "inactiveRooms": 1,
      "availableCleanRooms": 25,
      "availableDirtyRooms": 3,
      "reservedRooms": 8,
      "inHouseRooms": 12,
      "maintenanceRooms": 1,
      "lockedRooms": 0,
      "cleaningRooms": 1
    },
    "byRoomType": [
      {
        "roomTypeId": "0da05fb2-8886-4c14-88ed-9daacac90f8a",
        "roomTypeName": "豪华大床房",
        "totalRooms": 12,
        "availableCleanRooms": 5,
        "availableDirtyRooms": 1,
        "reservedRooms": 3,
        "inHouseRooms": 3,
        "maintenanceRooms": 0,
        "lockedRooms": 0
      }
    ]
  },
  "meta": {
    "requestId": "req_report_room_status_001",
    "timestamp": "2026-06-03T18:00:00+08:00"
  }
}
```

#### 错误情况

| 错误码 | HTTP 状态码 | 场景 |
| --- | --- | --- |
| `VALIDATION_ERROR` | `400` | 日期参数非法 |
| `ROOM_TYPE_NOT_FOUND` | `404` | 房型不存在 |
| `PERMISSION_DENIED` | `403` | 无房态统计权限 |

## 16. 房间日期冲突处理规范

### 16.1 API 层必须捕获的数据库错误

PostgreSQL `room_calendar_holds` 使用如下排他约束：

```sql
EXCLUDE USING gist (
  room_id WITH =,
  hold_period WITH &&
)
WHERE (hold_status = 'active');
```

当预订、入住、续住、换房、维修、锁房触发日期重叠时，数据库会抛出：

```text
SQLSTATE 23P01 exclusion_violation
```

API 必须转换为：

```json
{
  "success": false,
  "error": {
    "code": "ROOM_DATE_CONFLICT",
    "message": "房间日期区间已被占用",
    "details": "Room 301 is occupied from 2026-06-01 to 2026-06-03",
    "fields": [
      {
        "field": "roomId",
        "message": "该房间在所选日期不可用"
      }
    ]
  },
  "meta": {
    "requestId": "req_conflict_001",
    "timestamp": "2026-05-22T10:30:00+08:00"
  }
}
```

HTTP 状态码：`409 Conflict`。

### 16.2 自动分房预订的并发规则

当创建未指定房号的预订时：

1. 服务端查询目标房型可用房间。
2. 为每个 `orderRoom` 选择一个真实 `roomId`。
3. 插入 `room_calendar_holds`。
4. 如果插入发生 `ROOM_DATE_CONFLICT`，服务端可重试选择下一间可用房。
5. 若无候选房，返回 `ROOM_TYPE_INVENTORY_SHORTAGE`。

错误示例：

```json
{
  "success": false,
  "error": {
    "code": "ROOM_TYPE_INVENTORY_SHORTAGE",
    "message": "房型可用库存不足",
    "details": "No available room for roomTypeId=0da05fb2-8886-4c14-88ed-9daacac90f8a from 2026-06-01 to 2026-06-03",
    "fields": [
      {
        "field": "rooms[0].roomTypeId",
        "message": "该房型在所选日期已无可用房"
      }
    ]
  },
  "meta": {
    "requestId": "req_inventory_shortage_001",
    "timestamp": "2026-05-22T10:30:00+08:00"
  }
}
```

HTTP 状态码：`409 Conflict`。

### 16.3 日期边界

所有住宿日期采用 `[arrivalDate, departureDate)` 规则：

- 入住日占用。
- 离店日不占用。
- `2026-06-01` 入住、`2026-06-03` 离店，占用 `06-01` 和 `06-02` 两个夜晚。
- 新订单 `2026-06-03` 入住同一房间不冲突。

## 17. Supabase 实现建议

### 17.1 Next.js Route Handler 分层

建议目录：

```text
app/api/v1/auth/login/route.ts
app/api/v1/auth/logout/route.ts
app/api/v1/auth/me/route.ts
app/api/v1/room-types/route.ts
app/api/v1/room-types/[roomTypeId]/route.ts
app/api/v1/rooms/board/route.ts
app/api/v1/rooms/[roomId]/route.ts
app/api/v1/rooms/[roomId]/status/route.ts
app/api/v1/reservations/route.ts
app/api/v1/reservations/[orderId]/route.ts
app/api/v1/reservations/[orderId]/cancel/route.ts
app/api/v1/check-ins/route.ts
app/api/v1/stays/[orderRoomId]/extend/route.ts
app/api/v1/stays/[orderRoomId]/change-room/route.ts
app/api/v1/stays/[orderRoomId]/checkout/route.ts
app/api/v1/payments/route.ts
app/api/v1/orders/[orderId]/bill/route.ts
app/api/v1/refunds/route.ts
app/api/v1/reports/revenue/today/route.ts
app/api/v1/reports/occupancy-rate/route.ts
app/api/v1/reports/room-status-summary/route.ts
```

### 17.2 推荐服务端职责

- `auth middleware`：解析 JWT、获取当前员工、加载权限。
- `permission guard`：按接口检查权限点。
- `validation layer`：使用 Zod 校验请求体和查询参数。
- `service layer`：封装业务事务。
- `repository layer`：封装 Supabase 查询或 RPC 调用。
- `error mapper`：将 PostgreSQL 错误码映射为统一错误码。

### 17.3 PostgreSQL 错误映射

| PostgreSQL 错误 | API 错误码 | HTTP 状态码 |
| --- | --- | --- |
| `23P01 exclusion_violation` | `ROOM_DATE_CONFLICT` | `409` |
| `23505 unique_violation` | `DUPLICATE_RESOURCE` | `409` |
| `23503 foreign_key_violation` | `RESOURCE_NOT_FOUND` | `404` |
| `23514 check_violation` | `VALIDATION_ERROR` | `400` |
| `42501 insufficient_privilege` | `PERMISSION_DENIED` | `403` |

### 17.4 幂等键建议

对以下接口强烈建议启用 `Idempotency-Key`：

- `POST /reservations`
- `POST /reservations/{orderId}/cancel`
- `POST /check-ins`
- `POST /stays/{orderRoomId}/extend`
- `POST /stays/{orderRoomId}/change-room`
- `POST /stays/{orderRoomId}/checkout`
- `POST /payments`
- `POST /refunds`
- `PATCH /rooms/{roomId}/status`

幂等记录建议表结构：

```sql
CREATE TABLE api_idempotency_keys (
  idempotency_key varchar(100) PRIMARY KEY,
  request_hash varchar(128) NOT NULL,
  response_status int NOT NULL,
  response_body jsonb NOT NULL,
  created_by uuid REFERENCES employees(employee_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE INDEX idx_api_idempotency_keys_expires_at
ON api_idempotency_keys (expires_at);
```

规则：

- 同一个用户、同一个 `Idempotency-Key`、相同请求体，直接返回第一次响应。
- 同一个用户、同一个 `Idempotency-Key`、不同请求体，返回 `IDEMPOTENCY_CONFLICT`。
- 建议保留 24 小时。

## 18. 权限点建议

| 接口 | 建议权限点 |
| --- | --- |
| `GET /auth/me` | 登录用户 |
| `POST /room-types` | `room_type.manage` |
| `GET /room-types` | `room_type.view` |
| `PATCH /room-types/{roomTypeId}` | `room_type.manage` |
| `DELETE /room-types/{roomTypeId}` | `room_type.manage` |
| `GET /rooms/board` | `room_board.view` |
| `PATCH /rooms/{roomId}/status` | `room.status.update` |
| `GET /rooms/{roomId}` | `room.view` |
| `POST /reservations` | `reservation.create` |
| `GET /reservations` | `reservation.view` |
| `GET /reservations/{orderId}` | `reservation.view` |
| `PATCH /reservations/{orderId}` | `reservation.update` |
| `POST /reservations/{orderId}/cancel` | `reservation.cancel` |
| `POST /check-ins` | `checkin.create` |
| `POST /stays/{orderRoomId}/extend` | `stay.extend` |
| `POST /stays/{orderRoomId}/change-room` | `stay.change_room` |
| `POST /stays/{orderRoomId}/checkout` | `checkout.create` |
| `POST /payments` | `cashier.payment` |
| `GET /orders/{orderId}/bill` | `cashier.view` |
| `POST /refunds` | `cashier.refund` |
| `GET /reports/revenue/today` | `report.revenue.view` |
| `GET /reports/occupancy-rate` | `report.occupancy.view` |
| `GET /reports/room-status-summary` | `report.room_status.view` |

## 19. 字段命名映射

API 使用 `camelCase`，数据库使用 `snake_case`。

| API 字段 | 数据库字段 |
| --- | --- |
| `roomTypeId` | `room_type_id` |
| `roomTypeName` | `room_type_name` |
| `basePrice` | `base_price` |
| `maxOccupancy` | `max_occupancy` |
| `roomId` | `room_id` |
| `roomNo` | `room_no` |
| `operationalStatus` | `operational_status` |
| `cleanStatus` | `clean_status` |
| `orderId` | `order_id` |
| `orderNo` | `order_no` |
| `orderRoomId` | `order_room_id` |
| `arrivalDate` | `arrival_date` |
| `departureDate` | `departure_date` |
| `nightlyRate` | `nightly_rate` |
| `paymentMethod` | `payment_method` |
| `transactionNo` | `transaction_no` |
| `ledgerEntryId` | `ledger_entry_id` |
| `ledgerNo` | `ledger_no` |
| `createdAt` | `created_at` |
| `updatedAt` | `updated_at` |

## 20. 上线验收标准

- 所有接口返回格式必须符合统一 envelope。
- 所有受保护接口未传 JWT 时返回 `AUTH_TOKEN_MISSING`。
- 无权限调用接口时返回 `PERMISSION_DENIED`。
- 列表接口必须支持统一分页结构。
- 创建预订、入住、续住、换房、维修、锁房必须能正确返回 `ROOM_DATE_CONFLICT`。
- 并发创建同一房间、同一日期预订时，只允许一个请求成功。
- 未指定房号预订在库存不足时返回 `ROOM_TYPE_INVENTORY_SHORTAGE`。
- 支付、退款、退房接口重复提交时不会生成重复流水。
- 金额字段不得用字符串返回。
- 所有敏感字段按权限脱敏，例如手机号、证件号。
