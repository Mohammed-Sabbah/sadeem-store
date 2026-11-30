# سَدِيم (Sadeem) — توثيق واجهات برمجة التطبيقات (API Documentation)

المسار الأساسي (Base Path): `/api`  
ترسل وتستقبل الطلبات عادةً بصيغة `Content-Type: application/json`، باستثناء طلبات رفع الصور التي تستخدم `multipart/form-data`.

المسارات المحددة بـ **Seller** تتطلب حساب تاجر موثق، والمسارات المحددة بـ **Admin** تتطلب صلاحيات مدير المنصة.

---

## Wallet Deposit Workflow (MVP)

All wallet endpoints require authentication. User routes require the `user` role; review routes require the `admin` role.

Every wallet mutation and wallet-backed order payment/refund requires an `Idempotency-Key` header (a unique random value per action, maximum 128 characters), for example `Idempotency-Key: 8e03978e-40d5-43e8-bc93-6894a57f9324`. Retry the same request with the same key after a timeout to receive the original result without applying the balance change again. Reusing a key with a different operation or payload returns `409`; use a new key for a new action. The transaction's `idempotencyKey` field records its creation key; separate operation keys and cached results are stored in the idempotency collection. Order payment and refund service callers must pass this key as `idempotencyKey` and keep the idempotency helper in the same MongoDB session as their surrounding transaction. Because these writes must be atomic, MongoDB must run as a replica set or sharded cluster that supports transactions.

| Method | Endpoint | Role | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/deposits` | User | Submit `amount`, required `transferProvider` (`palestine`, `jawwalpay`, or `palpay`), and a required `proofImage` file (`multipart/form-data`) or image URL (`application/json`). The selected destination is saved on the deposit transaction. |
| `POST` | `/withdrawals` | User | Submit `amount` and `payoutDetails` with `transferProvider` (`palestine`, `jawwalpay`, or `palpay`), `accountNumber`, and `accountName`. |
| `GET` | `/wallet/transactions?type=deposit&status=pending` | Admin | List deposits with the requesting user and proof image. |
| `GET` | `/wallet/transactions/:id` | Admin / owner | View transaction details and proof; users can view only their own transactions. |
| `PATCH` | `/deposits/:id/approve` | Admin | Approve after reviewing the proof. Send `{"proofReviewed": true}` and optionally `{"amount": 12.50}` if correcting the requested amount. |
| `PATCH` | `/deposits/:id/reject` | Admin | Reject a pending deposit, optionally with `rejectReason`. |

New requests start as `pending`. The original submitted amount is retained as `requestedAmount`; an optional corrected `amount` is recorded on approval. Approval marks the transaction `approved` and credits the approved amount to the user's withdrawable balance atomically in a MongoDB transaction. Rejected or already reviewed transactions cannot be approved.

## Driver Payouts

`POST /api/delivery/driver/:id/payouts` is admin-only and requires an `Idempotency-Key` header between 8 and 128 characters. Retrying with the same key and request returns the original payout transaction; reusing the key with a different driver, amount, or admin returns `409`. The amount must be positive, have at most two decimal places, and not exceed the driver's approved earnings balance.

## Orders, Hubs, and Delivery Tasks

The routes in this section use `/api` as their base path and require
authentication unless otherwise noted. Checkout is available to Users,
delivery-task management is available to Admins and Drivers as specified,
and Hub management is Admin-only.

### Checkout and automatic delivery planning

| Method | Endpoint | Role | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/orders/calculate-total` | User | Calculate the checkout total without creating an Order. |
| `POST` | `/orders` | User | Create an OrderGroup and its per-Store Orders; delivery legs are planned by the backend. |

Example checkout request:

```json
{
  "items": [
    {
      "variantId": "64f000000000000000000001",
      "quantity": 1
    }
  ],
  "deliveryAddress": {
    "region": "khan_younis",
    "city": "khan_younis_city",
    "detailedAddress": "Example street, building 12"
  },
  "deliveryPhone": "+970599000000",
  "paymentMethod": "wallet"
}
```

The customer sends product variant IDs and a delivery address; clients do
not send Hub IDs, route regions, or delivery legs. Local-only Orders are
delivered directly from the Store and do not require a Hub. For mixed
external Orders, the backend uses active Hubs only. It chooses the
customer's regional Hub when active; otherwise it selects the last active
Hub at or before the customer's region in the configured route
`gaza → central → khan_younis → rafah`. Regions without active Hubs are
skipped. A Store may be collected directly to the first active Hub on
its route. If there is no eligible active Hub on the destination side,
checkout returns `409`.

All Orders in a mixed OrderGroup share the same final collection Hub.
Their final-delivery legs become ready only after every non-cancelled
Order has arrived there. Final delivery must contain all active Orders in
that OrderGroup; an individual Order cannot bypass the collection Hub.

### Hub management

| Method | Endpoint | Role | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/hubs` | Admin | Create a Hub. New Hubs are active by default. |
| `GET` | `/hubs?regionId=central&isActive=true` | Admin | List Hubs, optionally filtered by region and active status. |
| `GET` | `/hubs/:hubId` | Admin | Get Hub details. |
| `PATCH` | `/hubs/:hubId` | Admin | Update the Hub name or address. |
| `PATCH` | `/hubs/:hubId/status` | Admin | Toggle the Hub's active status; no request body is required. |

Example `POST /api/hubs` request:

```json
{
  "name": "Central Hub",
  "address": {
    "region": "central",
    "city": "deir_albalah",
    "detailedAddress": "Example street, building 5",
    "coordinates": {
      "lat": 31.418,
      "lng": 34.351
    }
  }
}
```

Only active Hubs participate when a new delivery plan is created. A
delivery task also requires each referenced Hub to still be active.
Deactivating a Hub does not rewrite saved plans or automatically reroute
existing Orders.

### Delivery task routes

| Method | Endpoint | Role | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/delivery` | Admin / Driver | List tasks. Drivers see only their assigned tasks. Filters: `status`, `type`, `driverId` (Admin only), `page`, `limit`. |
| `GET` | `/delivery/:id` | Admin / assigned Driver | View task details. |
| `POST` | `/delivery` | Admin | Create an immediately assigned task from Orders' next READY legs. |
| `PATCH` | `/delivery/:id/complete` | Assigned Driver | Submit outcomes for one or more task Orders. |
| `PATCH` | `/delivery/:id/orders/:orderId/items/:variantId/cancel-unavailable` | Assigned Driver | Cancel an unavailable item during an active `COLLECTING` task. |
| `GET` | `/delivery/my-balance` | Driver | Read the authenticated Driver's balance. |
| `GET` | `/delivery/driver/:id/balance` | Admin | Read a Driver's balance. |
| `POST` | `/delivery/driver/:id/payouts` | Admin | Record a Driver payout. Requires `Idempotency-Key`. |

#### Create a task

`POST /api/delivery` accepts only `orderIds` and `driverId`:

```json
{
  "orderIds": [
    "64f000000000000000000001",
    "64f000000000000000000002"
  ],
  "driverId": "64f000000000000000000003"
}
```

`orderIds` must be a non-empty array of unique Order IDs, and `driverId`
must identify an active Driver. The backend chooses each Order's next
READY leg and rejects incompatible legs. Hub stops in the saved plan
were active when the plan was created and must still be active when the
task is created. A task starts as `inprogress`; its type, locations,
leg IDs, and earnings are assigned by the backend.

#### Complete task Orders

`PATCH /api/delivery/:id/complete` accepts one or more task-item outcomes:

```json
{
  "items": [
    {
      "orderId": "64f000000000000000000001",
      "outcome": "succeeded"
    }
  ]
}
```

Each Order must belong to the task and have a pending outcome. Supported
values are `succeeded` and `cancelled`. The task remains `inprogress`
while any item is pending and becomes `completed` when all items have a
terminal outcome. Successful outcomes advance the delivery plan.

For a mixed OrderGroup, completing the preceding Hub leg does not permit
partial final delivery. The backend releases final legs only when all
non-cancelled Orders have reached the same final collection Hub, and a
final-delivery task must include every active Order in the group. The
`cancelled` task outcome is accepted by validation but whole-Order
cancellation during active delivery is currently rejected with `409`.

#### Cancel an unavailable item during collection

`PATCH /api/delivery/:id/orders/:orderId/items/:variantId/cancel-unavailable`
requires:

```json
{
  "cancellationReason": "Out of stock at the store"
}
```

Only the assigned Driver can use this route during an active
`COLLECTING` task. The reason must indicate that the item is unavailable.
The existing cancellation flow restores inventory and handles refunds,
delivery-fee recalculation, and pending Store earnings. If it was the
Order's last active item, that Order and its non-completed legs are
cancelled; other Orders in the OrderGroup continue through their own
plans.

Tasks start in progress; there are no driver acceptance, start,
assignment/reassignment, failed-item retry, or task-level cancellation
routes in this lifecycle. Whole-OrderGroup cancellation remains subject
to its existing restrictions.

---

## 1. الفلسفة المعمارية لمنظومة المنتجات والأصناف (Product Architecture)
تعتمد المنصة على نمذجة عالية الأداء تدمج بين وضعين تشغيليين:
1. **نمط الحفظ الجماعي الذري (Atomic Batch Matrix Mode):** مخصص لاستوديو التاجر (`POST /products` أو `PATCH /products/:id`) لحفظ مصفوفة الخيارات والأصناف دفعة واحدة بمعاملة ذرية (Mongoose Transaction & Automatic Rollback).
2. **نمط الدُفعات (Batch Sub-resource Mode):** جميع عمليات الأصناف تمر عبر `/products/:id/variants` بمصفوفة JSON واحدة (إضافة، تعديل، حذف، أو اعتماد)، مع احتساب تلقائي وفوري لملخص الأسعار والمخزون (`minPrice`, `maxPrice`, `totalStock`, `inStock`).

---

## 2. مسارات المنتجات (Products Endpoints)

| الطريقة | المسار | الصلاحية | الوصف وملخص الطلب |
| :--- | :--- | :--- | :--- |
| `GET` | `/products` | عام (Public) | جلب المنتجات المعتمدة والنشطة مع الترقيم والفلترة والبحث والفرز |
| `GET` | `/products/:id` | عام (Public) | جلب تفاصيل منتج معتمد مع أصنافه غير المحذوفة |
| `GET` | `/products/seller` | تاجر (Seller) | جلب منتجات المتجر الحالي (مع إحصاءات كل صنف) |
| `GET` | `/products/mine` | تاجر (Seller) | مسار بديل لجلب منتجات المتجر الحالي |
| `GET` | `/products/admin` | مدير (Admin) | جلب كافة المنتجات في المنصة (بما فيها المعلقة والموقوفة) |
| `GET` | `/products/admin/:id` | مدير (Admin) | جلب تفاصيل أي منتج للمراجعة الإدارية |
| `POST` | `/products` | تاجر (Seller) | إنشاء منتج جديد (يدعم الأصناف الفردية أو مصفوفة كاملة) |
| `PATCH` | `/products/:id` | تاجر (Seller) | تعديل بيانات المنتج ومصفوفة أصنافه دفعة واحدة |
| `PATCH` | `/products/:id/status` | تاجر (Seller) | تفعيل أو إيقاف المنتج: `{"status": "inActive"}` |
| `PATCH` | `/products/admin/:id/approval` | مدير (Admin) | اعتماد أو رفض المنتج: `{"approveStatus": "approved"}` |
| `DELETE` | `/products/:id` | تاجر/مدير | حذف ناعم للمنتج وكافة أصنافه التابعة |

### معلمات التصفية والاستعلام لـ `GET /products`:
* `page`: رقم الصفحة (افتراضي: 1)
* `limit`: عدد العناصر بالصفحة (افتراضي: 20، حد أقصى: 100)
* `categoryId`: معرف التصنيف
* `storeId`: معرف المتجر
* `minPrice` / `maxPrice`: فلترة نطاق السعر المحسوب والمفهرس
* `inStock`: فلترة توفر المخزون (`true` / `false`)
* `search` أو `q`: بحث نصي في العنوان والوصف
* `sort`: ترتيب النتائج (`newest`, `price-asc`, `price-desc`)

---

### أمثلة طلبات المنتجات:

#### 1. إنشاء منتج بمصفوفة أصناف (Product Studio Batch Matrix):
`POST /api/products`

```json
{
  "title": "فستان السديم الحريري",
  "description": "فستان سهرة من الحرير الطبيعي الفاخر مع تطريز يدوي",
  "categoryId": "64f000000000000000000001",
  "images": [
    "https://example.com/dress-1.jpg",
    "https://example.com/dress-2.jpg"
  ],
  "options": [
    {
      "key": "color",
      "label": "اللون",
      "type": "COLOR",
      "values": ["أسود", "عنابي"]
    },
    {
      "key": "size",
      "label": "المقاس",
      "type": "SIZE",
      "values": ["S", "M"]
    }
  ],
  "variants": [
    {
      "attributes": { "color": "أسود", "size": "S" },
      "image": "https://example.com/dress-black-s.jpg",
      "price": 180,
      "stock": 10
    },
    {
      "attributes": { "color": "أسود", "size": "M" },
      "image": "https://example.com/dress-black-m.jpg",
      "price": 180,
      "stock": 15
    },
    {
      "attributes": { "color": "عنابي", "size": "S" },
      "image": "https://example.com/dress-burgundy-s.jpg",
      "price": 200,
      "stock": 8
    }
  ]
}
```

#### 2. إنشاء منتج بسيط (Simple Single-Variant Product):
`POST /api/products`

```json
{
  "title": "عطر الليل السديمي 100 مل",
  "description": "عطر فاخر برائحة العود المعتق والكهرمان",
  "categoryId": "64f000000000000000000002",
  "images": ["https://example.com/perfume.jpg"],
  "price": 120,
  "stock": 25
}
```

---

## 3. مسارات الأصناف (Variant Sub-resources)

تعمل جميع المسارات التالية بنمط الدُفعات فقط: يرسل الطلب مصفوفة JSON، وتُتحقق جميع العناصر قبل حفظ أي منها. لا توجد مسارات مفردة مثل `/:variantId`.

| الطريقة | المسار | الصلاحية | الوصف |
| :--- | :--- | :--- | :--- |
| `POST` | `/products/:id/variants` | تاجر (Seller) | إضافة صنف واحد أو عدة أصناف |
| `PATCH` | `/products/:id/variants` | تاجر (Seller) | تعديل عدة أصناف؛ كل عنصر يتضمن `variantId` |
| `DELETE` | `/products/:id/variants` | تاجر (Seller) | حذف عدة أصناف ناعماً؛ الأصناف المحذوفة مسبقاً يتم تخطيها |
| `PATCH` | `/products/:id/variants/approval` | مدير (Admin) | مراجعة واعتماد أو رفض عدة أصناف |

### أمثلة طلبات الأصناف:

#### إضافة أصناف جديدة (Create Variants):
`POST /api/products/:id/variants`

```json
[
  {
    "attributes": { "color": "أزرق", "size": "M" },
    "price": 185,
    "stock": 20,
    "image": "https://example.com/dress-blue-m.jpg"
  }
]
```

#### تعديل عدة أصناف (Update Variants):
`PATCH /api/products/:id/variants`

```json
[
  {
    "variantId": "64f000000000000000000001",
    "price": 185,
    "stock": 20,
    "status": "active",
    "attributes": { "color": "أزرق", "size": "M" }
  }
]
```

#### حذف عدة أصناف:
`DELETE /api/products/:id/variants`

```json
["64f000000000000000000001", "64f000000000000000000002"]
```

#### مراجعة عدة أصناف:
`PATCH /api/products/:id/variants/approval`

```json
[
  { "variantId": "64f000000000000000000001", "approveStatus": "approved" },
  { "variantId": "64f000000000000000000002", "approveStatus": "rejected", "reason": "الصورة غير واضحة" }
]
```

### رفع صور المنتجات والأصناف

تستخدم طلبات الصور `multipart/form-data` مع نفس المسارات والصلاحيات:

| المسار | اسم حقل الملف | الحد |
| :--- | :--- | :--- |
| `POST /api/products` و`PATCH /api/products/:id` | `images` (يتكرر لكل صورة) | من صورة واحدة إلى 5 صور عند الإنشاء، وبحد أقصى 5 صور في التعديل |

الصيغ المقبولة هي JPEG وPNG وWebP، بحد أقصى 5 ميغابايت لكل صورة. استبدال صور المنتج عبر التعديل يحدّث قائمة الصور كاملة؛ عدم إرسال ملفات جديدة يحافظ على الصور الحالية.

بالنسبة للأصناف، مسارات `/products/:id/variants` تستقبل مصفوفة JSON فقط ولا تدعم `multipart/form-data` لرفع ملفات الأصناف. أرسل رابط صورة واحداً في الحقل `image` داخل كل عنصر، أو احذفه ليستخدم الخادم صورة المنتج الأولى. عند إنشاء منتج بصنف بسيط، تُستخدم الصورة الأولى للمنتج كصورة الصنف. عدم إرسال صورة عند تعديل الصنف يحافظ على صورته الحالية.

مثال إنشاء منتج باستخدام `FormData`:

```js
const formData = new FormData();
formData.append('title', 'فستان السديم الحريري');
formData.append('categoryId', categoryId);
formData.append('price', '180');
formData.append('stock', '10');
formData.append('images', firstImageFile);
formData.append('images', secondImageFile);

await fetch('/api/products', {
  method: 'POST',
  body: formData,
  credentials: 'include',
});
```

أرسل حقول المنتج النصية ضمن `FormData` أيضاً. لا تضبط ترويسة `Content-Type` يدوياً حتى يضيف المتصفح حدّ `multipart/form-data` تلقائياً. أما الأصناف فتُرسل كمصفوفة JSON عبر طلباتها المخصصة، وصورها كروابط URL.

---

## 4. مسارات الأقسام والتصنيفات (Categories Endpoints)

| الطريقة | المسار | الصلاحية | الوصف |
| :--- | :--- | :--- | :--- |
| `GET` | `/categories` | عام (Public) | جلب قائمة كافة الأقسام النشطة |
| `GET` | `/categories/:slug` | عام (Public) | جلب تفاصيل قسم محدد بالـ Slug |
| `POST` | `/categories` | مدير (Admin) | إنشاء قسم جديد وتحديد خصائصه المسموحة |
| `PATCH` | `/categories/:id` | مدير (Admin) | تعديل بيانات القسم وخصائصه مع فحص التوافقية |
| `DELETE` | `/categories/:id/variant-attributes/:attributeKey` | مدير (Admin) | حذف خاصية مسموحة من القسم بعد التأكد من عدم كسر المنتجات |
| `DELETE` | `/categories/:id` | مدير (Admin) | حذف قسم (يُمنع إذا كان يحتوي على منتجات قائمة) |

### أمثلة طلبات الأقسام:

#### إنشاء قسم جديد:
`POST /api/categories`

```json
{
  "title": "أزياء نسائية فاخرة",
  "icon": "sparkles",
  "variantAttributes": [
    {
      "name": "اللون",
      "key": "color",
      "type": "String"
    },
    {
      "name": "المقاس",
      "key": "size",
      "type": "String"
    }
  ]
}
```

`key` is the stable identifier used in variant `attributes` objects and must be unique within the category. `name` is the user-facing label. `type` is one of `String`, `Number`, or `Boolean` (default `String`); each variant supplies its own value for that key, and the value must match its declared type. For example, a variant may use `"attributes": { "color": "أسود", "size": "M" }`, while a numeric attribute can use `"attributes": { "weight": 1.5 }`.

---

## 5. القيم الثابتة المعتمدة (Enums Reference)

* **حالات الحسابات (ROLE):** `admin`, `seller`, `user`, `courier`
* **حالات النشاط (STATUS):** `active`, `inActive`
* **حالات الاعتماد (APPROVE_STATUS):** `pending`, `approved`, `rejected`
