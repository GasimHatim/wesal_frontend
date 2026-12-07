# وصال – الواجهة الأمامية (Frontend)

واجهة ويب ثابتة بالكامل (HTML / CSS / Vanilla JS) لا تحتوي على أي أسرار أو كلمات مرور أو إعدادات قاعدة بيانات.

## التشغيل المحلي المستقل

يمكنك تشغيل مجلد `frontend/` بأي خادم ملفات ثابتة:

```bash
npx serve .
# أو باستخدام Python
python -m http.server 5173
```

## ربط الواجهة بخادم Backend منفصل

عند استضافة الواجهة بشكل منفصل (مثل Vercel أو Netlify أو GitHub Pages) عن خادم الـ API:

1. افتح [app.js](./app.js) وعدّل السطر الأول:
   ```js
   const API_BASE = (window.WESAL_API_BASE || 'https://your-backend.example.com').replace(/\/+$/, '');
   ```
   أو اضبط `window.WESAL_API_BASE` قبل تحميل `app.js`.
2. في الخادم الخلفي (`backend/.env`)، تأكد من تضمين رابط الواجهة في `ALLOWED_ORIGINS` (أو `*`).

## النشر الثابت

- **Vercel / Netlify**: اختر `frontend` كمجلد النشر (Publish directory) دون أي خطوة بناء (Build command فارغ).
- **GitHub Pages**: ارفع محتويات `frontend/` مباشرة؛ الروابط النسبية (`./styles.css` و`./app.js`) تعمل تلقائياً حتى ضمن المسارات الفرعية.
