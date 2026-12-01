# خادم المزامنة السحابية — عقار

Worker صغير على Cloudflare يحفظ نسخة بياناتك في قاعدة D1، ويحميها بمفتاح سري (لا يعتمد على المتصفح).

## النشر

```bash
# إنشاء قاعدة D1 (مرة واحدة)
wrangler d1 create iqar-sync

# تهيئة الجداول
wrangler d1 execute iqar-sync --remote --file=schema.sql

# نشر العامل
wrangler deploy
```

بعد النشر انسخ رابط العامل (`https://iqar-sync.<subdomain>.workers.dev`) وضعه في الثابت `SYNC_ENDPOINT` داخل `../assets/cloud.js`.

## الواجهة

| الطلب | الوصف |
| --- | --- |
| `GET /health` | فحص الخدمة |
| `POST /vault` | إنشاء خزنة جديدة، يعيد `vaultId` و`key` و`syncCode` |
| `GET /vault/:id` | قراءة البيانات (يتطلب `Authorization: Bearer <key>`) |
| `PUT /vault/:id` | حفظ البيانات (يتطلب المفتاح) |

البيانات مشفّرة أثناء النقل عبر HTTPS، ومحمية بمفتاح عشوائي 48 حرفاً. لا يوجد تسجيل دخول بالبريد — المفتاح هو كلمة المرور.

## التكلفة

Cloudflare Workers وD1 لهما خطة مجانية سخية تكفي الاستخدام الشخصي بفارق كبير.
