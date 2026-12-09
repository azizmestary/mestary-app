// بيانات مشروع Firebase الخاص بك — انسخها من إعدادات المشروع في console.firebase.google.com
// (Project settings → General → Your apps → SDK setup and configuration)
//
// ملاحظة: هذه القيم آمنة للنشر بشكل علني في كود الواجهة الأمامية (client-side) —
// هذا موثّق رسميًا من Firebase. الحماية الفعلية تأتي من "Firestore Security Rules"
// الموضحة في README.md، وليس من إخفاء هذه القيم.

export const firebaseConfig = {
  apiKey: "AIzaSyA8F1truBEaeturlrtF__ATpHVcRyE-xns",
  authDomain: "mestary-barbershop.firebaseapp.com",
  projectId: "mestary-barbershop",
  storageBucket: "mestary-barbershop.firebasestorage.app",
  messagingSenderId: "22722848430",
  appId: "1:22722848430:web:62ef170ddba35dbfdbef3f",
};

// طالما تركت القيم كما هي (الافتراضية)، سيعمل التطبيق محليًا فقط (localStorage)
// بدون أي مزامنة — بمجرد وضع بياناتك الحقيقية هنا، ستُفعَّل المزامنة السحابية تلقائيًا.
export const isFirebaseConfigured =
  !!firebaseConfig.apiKey && firebaseConfig.apiKey !== "YOUR_API_KEY";
