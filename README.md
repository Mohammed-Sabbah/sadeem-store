# سَدِيم (Sadeem) — سوق محلي موثوق (المحافظة الوسطى)

> منصة تجارة إلكترونية متعددة التجار في قطاع غزة. قبول المتاجر يبدأ من الوسطى، والتوصيل للزبائن في جميع المحافظات. الأجرة المؤقتة 10 شيكل، والدفع مسبق دون كاش أو معاينة قبل الدفع. التنفيذ الميداني والتصميم النهائي قيد التحليل.

القرارات وحالة تنفيذها في [مرجع المشروع](docs/PROJECT_REFERENCE.md). اقرأه مع [تعليمات العمل](AGENTS.md) قبل التعديل. بعض التفاصيل أدناه تاريخية؛ المرجع يحدد التعارضات المعروفة.

---

## 📁 هيكلية المشروع (Monorepo Structure)

```text
Sadeem-store/
├── frontend/             # Next.js 16 (Turbopack) + React 19 + Tailwind CSS v4
│   ├── app/              # App Router (Home, Cart, Checkout, PDP, Auth, Merchant Join)
│   ├── components/       # UI Components & AppShell
│   ├── context/          # AuthContext & CartContext
│   ├── features/auth/    # React Hook Form + Zod Schemas + Custom Hooks
│   ├── shared/lib/       # Core API Client (Silent Token Refresh via HttpOnly Cookies)
│   └── next.config.ts    # API Proxy Rewrites to Backend
│
├── backend/              # Node.js + Express.js + MongoDB (Mongoose)
│   ├── config/ / constants/            # الإعدادات والثوابت
│   ├── controllers/ / routes/          # حدود HTTP والمسارات
│   ├── middleware/                    # المصادقة والأمان
│   ├── models/ / schemas/             # البيانات والتحقق من المدخلات
│   ├── services/ / utils/             # منطق العمليات والأدوات المشتركة
│   ├── app.js / index.js              # تهيئة التطبيق والتشغيل
│   └── package.json
│
└── README.md
```

---

## 🚀 تشغيل المشروع محلياً

### 1. تشغيل الباك إند (Express API)
```bash
cd backend
npm install
npm run dev
# يعمل الخادم على http://localhost:5000
```

### 2. تشغيل الفرونت إند (Next.js)
```bash
cd frontend
npm install
npm run dev
# يعمل الموقع على http://localhost:3000
```

---

## 🔐 دورة الأمان والـ Auth
1. **HttpOnly Cookies:** تخزين رموز `token` (صلاحية 15 دقيقة) و `refreshToken` (صلاحية 30 يوماً) في كوكيز محمية لا يمكن قراءتها من الجافاسكريبت لحماية المحفظة الرقمية.
2. **التجديد الصامت (Silent Token Refresh):** يقوم ملف `frontend/shared/lib/coreApi.ts` بتجديد التوكن تلقائياً عند انتهاء صلاحيته دون مقاطعة الزبون.
3. **كشف سرقة الجلسة (Reuse Detection):** إذا استُخدم رمز تجديد ملغي، تُبطل جميع جلسات الحساب فوراً.
4. **حماية التخمين (Rate Limiting):** مسارات الدخول والتسجيل محمية من محاولات التخمين وهجمات Brute-force.

---

## 🏬 دورة تسجيل واعتماد التجار (Merchant Approval Flow)
* يسجل التاجر عبر صفحة `/merchant/join` متضمنة اسم المتجر، المالك، الهاتف، المدينة، والتصنيف.
* يتم إنشاء حساب التاجر بحالة **`pending_approval`** ولا يستطيع الدخول كتاجر فاعل قبل موافقة الإدارة.
* تعتمد الإدارة المتجر عبر لوحة التحكم من خلال مسار `PATCH /api/merchants/:id/approve` فتتحول الحالة إلى `active` ويصبح المتجر موثقاً.

## 🛍️ المنتجات والتصنيفات والخيارات
* يدير التاجر منتجاته من `/merchant/dashboard`. عند الإنشاء يحفظ المنتج مع خيار أساسي للسعر والمخزون؛ خصائص الخيار تبقى فارغة للمنتج المفرد.
* تدار أسماء خصائص الخيارات والقيم المسموحة لكل تصنيف من `/admin/categories`. لا يقبل الخادم قيمة أو خاصية غير معرفة للتصنيف، ويرفض تغيير خصائص تصنيف إذا كان ذلك سيبطل خيارات منتجات موجودة.
* يجب ضبط خصائص الخيار الأساسي قبل إضافة خيارات أخرى. بعد وجود خيارات ذات خصائص، لا يمكن تغيير تصنيف المنتج.
* تراجع الإدارة المنتجات وخياراتها كلٌّ على حدة من `/admin/products`. لا تظهر المنتجات وخياراتها في صفحات السوق إلا بعد اعتمادها وتفعيلها.
* المسارات الأساسية: `GET /api/products` و`GET /api/products/:id` للعرض العام؛ `GET /api/products/seller` و`POST /api/products` و`PATCH /api/products/:id` لإدارة التاجر؛ ومسارات `/api/products/:id/variants` لتحديث الخيارات. تعديل الاعتماد محصور بالإدارة عبر `/api/products/admin/...`.
