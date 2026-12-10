import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  LayoutGrid, CalendarClock, Users, Scissors, Package, ShoppingCart,
  Receipt, TrendingUp, Settings as SettingsIcon, Plus, X, Search,
  Trash2, Pencil, AlertTriangle, Star, Wallet, Check, DollarSign,
  Gift, Globe, LogOut, Building2, FileSpreadsheet, Printer, ArrowRight, ArrowLeft,
  Bell, MessageCircle, User
} from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid,
  BarChart, Bar, PieChart, Pie, Cell
} from "recharts";
import * as XLSX from "xlsx";
import QRCode from "qrcode";
import { doc, getDoc, setDoc, onSnapshot, collection, deleteDoc } from "firebase/firestore";
import { signInAnonymously, signInWithEmailAndPassword, sendPasswordResetEmail, signOut as fbSignOut } from "firebase/auth";
import { db as firestoreDb, auth, createStaffAuthUser } from "./firebase";
import { isFirebaseConfigured } from "./firebaseConfig";

/* ============================= THEME ============================= */
const FONT_LINK = "https://fonts.googleapis.com/css2?family=Cairo:wght@500;700;800;900&family=Tajawal:wght@400;500;700&display=swap";

const COLORS = {
  bg: "#0A0A0A", surface: "#161616", surface2: "#1F1F1F", border: "#2E2A26",
  gold: "#F2871F", copper: "#E85D04", text: "#F5F1E8", muted: "#9A9086",
  success: "#6B8F71", danger: "#C0392B",
};

const uid = () => Math.random().toString(36).slice(2, 10);
const todayISO = () => new Date().toISOString().slice(0, 10);
const fmtMoney = (n, cur = "MAD") => `${(Number(n) || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${cur}`;
const daysBetween = (isoA, isoB) => Math.floor((new Date(isoB) - new Date(isoA)) / 86400000);
function hashPass(str) {
  str = String(str || "");
  let h1 = 0xdeadbeef ^ str.length, h2 = 0x41c6ce57 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}
function buildDefaultAccounts(db) {
  const accs = [
    { id: uid(), name: "المالك", identifier: "owner@mestary.com", passwordHash: hashPass("admin123"), role: "owner", employeeId: null, branchId: null },
    { id: uid(), name: "المدير", identifier: "manager@mestary.com", passwordHash: hashPass("manager123"), role: "manager", employeeId: null, branchId: null },
    { id: uid(), name: "الكاشير", identifier: "cashier@mestary.com", passwordHash: hashPass("cashier123"), role: "cashier", employeeId: null, branchId: (db.branches && db.branches[0]?.id) || null },
  ];
  (db.employees || []).forEach((e) => {
    accs.push({ id: uid(), name: e.name, identifier: e.phone || `barber-${e.id}`, passwordHash: hashPass("1234"), role: "barber", employeeId: e.id, branchId: e.branchId });
  });
  return accs;
}
function getDueReminders(db, today) {
  return db.customers
    .map((c) => {
      const lastSale = db.sales.filter((s) => s.customerId === c.id).map((s) => s.date).sort().pop();
      const lastVisit = c.lastVisit || lastSale || null;
      const daysSince = lastVisit ? daysBetween(lastVisit, today) : null;
      const sinceReminded = c.lastReminded ? daysBetween(c.lastReminded, today) : Infinity;
      return { ...c, lastVisit, daysSince };
    })
    .filter((c) => c.daysSince !== null && c.daysSince >= 7 && (c.lastReminded ? daysBetween(c.lastReminded, today) >= 7 : true))
    .sort((a, b) => b.daysSince - a.daysSince);
}

/* ============================= I18N ============================= */
const DICT = {
  dashboard: { ar: "لوحة التحكم", en: "Dashboard", fr: "Tableau de bord" },
  appointments: { ar: "المواعيد", en: "Appointments", fr: "Rendez-vous" },
  customers: { ar: "الزبائن", en: "Customers", fr: "Clients" },
  employees: { ar: "الموظفون", en: "Staff", fr: "Personnel" },
  services: { ar: "الخدمات", en: "Services", fr: "Services" },
  products: { ar: "المنتجات والمخزون", en: "Products & Stock", fr: "Produits & Stock" },
  pos: { ar: "نقطة البيع", en: "Point of Sale", fr: "Caisse" },
  expenses: { ar: "المصاريف", en: "Expenses", fr: "Dépenses" },
  reports: { ar: "التقارير", en: "Reports", fr: "Rapports" },
  loyalty: { ar: "برنامج الولاء", en: "Loyalty", fr: "Fidélité" },
  settings: { ar: "الإعدادات", en: "Settings", fr: "Paramètres" },
  tagline: { ar: "للعناية بالرجال", en: "Manage Your Barbershop. Grow Your Business.", fr: "Gérez votre salon. Développez votre activité." },
  allBranches: { ar: "كل الفروع", en: "All Branches", fr: "Toutes les succursales" },
  branch: { ar: "الفرع", en: "Branch", fr: "Succursale" },
  branches: { ar: "الفروع", en: "Branches", fr: "Succursales" },
  staffMode: { ar: "وضع الإدارة", en: "Staff Panel", fr: "Espace équipe" },
  bookingMode: { ar: "حجز الزبائن", en: "Customer Booking", fr: "Réservation client" },
  backToAdmin: { ar: "العودة للوحة الإدارة", en: "Back to Admin", fr: "Retour à l'admin" },
  logout: { ar: "تسجيل الخروج", en: "Log out", fr: "Déconnexion" },
  loginTitle: { ar: "تسجيل الدخول", en: "Sign in", fr: "Connexion" },
  chooseRole: { ar: "اختر دورك للمتابعة", en: "Choose your role to continue", fr: "Choisissez votre rôle" },
  enterAsRole: { ar: "دخول", en: "Enter", fr: "Entrer" },
  owner: { ar: "المالك", en: "Owner", fr: "Propriétaire" },
  manager: { ar: "مدير", en: "Manager", fr: "Gérant" },
  barber: { ar: "حلاق", en: "Barber", fr: "Coiffeur" },
  cashier: { ar: "أمين الصندوق", en: "Cashier", fr: "Caissier" },
  save: { ar: "حفظ", en: "Save", fr: "Enregistrer" },
  cancel: { ar: "إلغاء", en: "Cancel", fr: "Annuler" },
  close: { ar: "إغلاق", en: "Close", fr: "Fermer" },
  edit: { ar: "تعديل", en: "Edit", fr: "Modifier" },
  delete: { ar: "حذف", en: "Delete", fr: "Supprimer" },
  search: { ar: "بحث", en: "Search", fr: "Rechercher" },
  newAppointment: { ar: "موعد جديد", en: "New Appointment", fr: "Nouveau RDV" },
  newCustomer: { ar: "زبون جديد", en: "New Customer", fr: "Nouveau client" },
  newSale: { ar: "بيع جديد", en: "New Sale", fr: "Nouvelle vente" },
  newProduct: { ar: "منتج جديد", en: "New Product", fr: "Nouveau produit" },
  newExpense: { ar: "مصروف جديد", en: "New Expense", fr: "Nouvelle dépense" },
  newService: { ar: "خدمة جديدة", en: "New Service", fr: "Nouveau service" },
  newEmployee: { ar: "موظف جديد", en: "New Staff", fr: "Nouveau membre" },
  exportExcel: { ar: "تصدير Excel", en: "Export Excel", fr: "Exporter Excel" },
  exportPdf: { ar: "تصدير PDF", en: "Export PDF", fr: "Exporter PDF" },
  checkout: { ar: "إتمام البيع وإصدار الفاتورة", en: "Checkout & Print Receipt", fr: "Payer & imprimer" },
  name: { ar: "الاسم", en: "Name", fr: "Nom" },
  phone: { ar: "الهاتف", en: "Phone", fr: "Téléphone" },
  email: { ar: "البريد الإلكتروني", en: "Email", fr: "E-mail" },
  notes: { ar: "ملاحظات", en: "Notes", fr: "Notes" },
  price: { ar: "السعر", en: "Price", fr: "Prix" },
  duration: { ar: "المدة (دقيقة)", en: "Duration (min)", fr: "Durée (min)" },
  commission: { ar: "نسبة العمولة %", en: "Commission %", fr: "Commission %" },
  category: { ar: "الفئة", en: "Category", fr: "Catégorie" },
  buyPrice: { ar: "سعر الشراء", en: "Buy Price", fr: "Prix d'achat" },
  sellPrice: { ar: "سعر البيع", en: "Sell Price", fr: "Prix de vente" },
  qty: { ar: "الكمية", en: "Quantity", fr: "Quantité" },
  minQty: { ar: "الحد الأدنى", en: "Min Stock", fr: "Stock min" },
  supplier: { ar: "المورد", en: "Supplier", fr: "Fournisseur" },
  date: { ar: "التاريخ", en: "Date", fr: "Date" },
  time: { ar: "الوقت", en: "Time", fr: "Heure" },
  status: { ar: "الحالة", en: "Status", fr: "Statut" },
  customer: { ar: "الزبون", en: "Customer", fr: "Client" },
  employee: { ar: "الموظف", en: "Staff", fr: "Employé" },
  barberLabel: { ar: "الحلاق", en: "Barber", fr: "Coiffeur" },
  service: { ar: "الخدمة", en: "Service", fr: "Service" },
  product: { ar: "المنتج", en: "Product", fr: "Produit" },
  discount: { ar: "الخصم", en: "Discount", fr: "Remise" },
  paymentMethod: { ar: "طريقة الدفع", en: "Payment Method", fr: "Mode de paiement" },
  total: { ar: "الإجمالي", en: "Total", fr: "Total" },
  favoriteBarber: { ar: "الحلاق المفضل", en: "Favorite Barber", fr: "Coiffeur préféré" },
  role: { ar: "الوظيفة", en: "Role", fr: "Poste" },
  address: { ar: "العنوان", en: "Address", fr: "Adresse" },
  currency: { ar: "العملة", en: "Currency", fr: "Devise" },
  shopName: { ar: "اسم الصالون", en: "Shop Name", fr: "Nom du salon" },
  todaySales: { ar: "مبيعات اليوم", en: "Today's Sales", fr: "Ventes du jour" },
  todayAppointments: { ar: "مواعيد اليوم", en: "Today's Appointments", fr: "RDV du jour" },
  todayCustomers: { ar: "زبائن اليوم", en: "Today's Customers", fr: "Clients du jour" },
  completedServices: { ar: "خدمات منجزة", en: "Completed Services", fr: "Services terminés" },
  totalExpenses: { ar: "إجمالي المصاريف", en: "Total Expenses", fr: "Dépenses totales" },
  netProfit: { ar: "صافي الأرباح", en: "Net Profit", fr: "Bénéfice net" },
  lowStock: { ar: "مخزون منخفض", en: "Low Stock", fr: "Stock faible" },
  presentStaff: { ar: "عمال حاضرون الآن", en: "Staff Present", fr: "Personnel présent" },
  noData: { ar: "لا توجد بيانات بعد", en: "No data yet", fr: "Aucune donnée" },
  loadingData: { ar: "جارِ تحميل البيانات...", en: "Loading data...", fr: "Chargement..." },
  restricted: { ar: "🔒 غير متاح لصلاحيتك", en: "🔒 Restricted for your role", fr: "🔒 Accès restreint" },
  points: { ar: "نقطة", en: "pts", fr: "pts" },
  tier: { ar: "المستوى", en: "Tier", fr: "Niveau" },
  bronze: { ar: "برونزي", en: "Bronze", fr: "Bronze" },
  silver: { ar: "فضي", en: "Silver", fr: "Argent" },
  gold: { ar: "ذهبي", en: "Gold", fr: "Or" },
  loyaltyRule: { ar: "10 نقاط لكل زيارة + نقطة لكل 10 من الإنفاق. كل 100 نقطة = قسيمة خصم.", en: "10 pts per visit + 1 pt per 10 spent. 100 pts = a discount voucher.", fr: "10 pts par visite + 1 pt par tranche de 10 dépensés. 100 pts = un bon de réduction." },
  redeem: { ar: "استبدال 100 نقطة بخصم", en: "Redeem 100 pts for a discount", fr: "Échanger 100 pts contre une remise" },
  myAppointments: { ar: "مواعيدي", en: "My Appointments", fr: "Mes rendez-vous" },
  enterPhone: { ar: "أدخل رقم هاتفك", en: "Enter your phone number", fr: "Entrez votre téléphone" },
  chooseService: { ar: "اختر الخدمة", en: "Choose a Service", fr: "Choisir un service" },
  chooseBarber: { ar: "اختر الحلاق", en: "Choose your Barber", fr: "Choisir un coiffeur" },
  anyBarber: { ar: "أي حلاق متاح", en: "Any available barber", fr: "N'importe quel coiffeur" },
  chooseDate: { ar: "اختر التاريخ", en: "Choose Date", fr: "Choisir la date" },
  chooseTime: { ar: "اختر الوقت", en: "Choose a Time", fr: "Choisir l'heure" },
  confirmBooking: { ar: "تأكيد الحجز", en: "Confirm Booking", fr: "Confirmer" },
  bookingSuccess: { ar: "تم حجز موعدك بنجاح!", en: "Your appointment is booked!", fr: "Rendez-vous confirmé !" },
  noSlots: { ar: "لا توجد أوقات متاحة في هذا اليوم", en: "No available slots this day", fr: "Aucun créneau disponible" },
  cancelAppt: { ar: "إلغاء الموعد", en: "Cancel", fr: "Annuler" },
  welcomeBooking: { ar: "احجز موعدك الآن", en: "Book Your Appointment", fr: "Réservez votre créneau" },
  yourName: { ar: "اسمك", en: "Your Name", fr: "Votre nom" },
  businessHours: { ar: "أوقات العمل", en: "Business Hours", fr: "Heures d'ouverture" },
  openTime: { ar: "وقت الفتح", en: "Opening Time", fr: "Ouverture" },
  closeTime: { ar: "وقت الإغلاق", en: "Closing Time", fr: "Fermeture" },
  language: { ar: "اللغة", en: "Language", fr: "Langue" },
  income: { ar: "الدخل", en: "Income", fr: "Revenus" },
  today: { ar: "اليوم", en: "Today", fr: "Aujourd'hui" },
  thisMonth: { ar: "هذا الشهر", en: "This Month", fr: "Ce mois-ci" },
  shopTotal: { ar: "إجمالي المحل", en: "Shop Total", fr: "Total du salon" },
  perEmployee: { ar: "التفصيل حسب الموظف", en: "Breakdown by Staff", fr: "Détail par employé" },
  reminders: { ar: "تذكير الزبائن", en: "Customer Reminders", fr: "Rappels clients" },
  remindersDesc: { ar: "الزبائن الذين مرّ أكثر من 7 أيام على آخر زيارة لهم، ولم يُذكَّروا هذا الأسبوع.", en: "Customers whose last visit was over 7 days ago and haven't been reminded this week.", fr: "Clients dont la dernière visite remonte à plus de 7 jours et non rappelés cette semaine." },
  daysAgo: { ar: "يوم مضى", en: "days ago", fr: "jours" },
  neverVisited: { ar: "لم تُسجَّل زيارة بعد", en: "No visit on record", fr: "Aucune visite enregistrée" },
  sendWhatsapp: { ar: "إرسال عبر واتساب", en: "Send via WhatsApp", fr: "Envoyer via WhatsApp" },
  sendSms: { ar: "إرسال SMS", en: "Send SMS", fr: "Envoyer un SMS" },
  campaigns: { ar: "الترحيب والحملات", en: "Welcome & Campaigns" },
  campaignsDesc: { ar: "أرسل رسالة ترحيب وتذكير بالصالون لكل زبائنك وجهات اتصالك عبر واتساب، رقمًا برقم.", en: "Send a welcome and reminder message to all your customers and contacts on WhatsApp, one by one." },
  audienceLeft: { ar: "لم يتلقوا الترحيب بعد", en: "Not welcomed yet" },
  welcomedCount: { ar: "تم الترحيب بهم", en: "Welcomed" },
  pasteContacts: { ar: "إضافة أرقام (سطر لكل شخص: الاسم والرقم)", en: "Add numbers (one per line: name and number)" },
  addContacts: { ar: "إضافة", en: "Add" },
  pickContacts: { ar: "اختيار من جهات الاتصال", en: "Pick from contacts" },
  qrTitle: { ar: "ملصق QR للمارّين أمام الصالون", en: "QR poster for passers-by" },
  qrDesc: { ar: "ضعه على باب الصالون. من يمسحه يسجّل اسمه ورقمه بموافقته، ثم يفتح محادثة واتساب معكم.", en: "Put it on your shop door. Anyone who scans it signs up with consent and opens a WhatsApp chat with you." },
  downloadQr: { ar: "تحميل الصورة", en: "Download image" },
  campaignNote: { ar: "أرسل فقط لمن تعاملت معه أو وافق على التواصل. لا يوجد إرسال تلقائي ولا تتبّع لموقع أي شخص.", en: "Only message people you've dealt with or who agreed to be contacted. Nothing is sent automatically and no one's location is tracked." },
  wlTitle: { ar: "أهلًا بك", en: "Welcome" },
  yourPhone: { ar: "رقم هاتفك", en: "Your phone number" },
  consentText: { ar: "أوافق أن يتواصل معي الصالون عبر واتساب بعروضه وتذكيراته", en: "I agree to be contacted by the salon on WhatsApp with offers and reminders" },
  joinBtn: { ar: "انضم الآن", en: "Join now" },
  wlThanks: { ar: "شكرًا لك، تم تسجيلك ✓", en: "Thank you, you're registered ✓" },
  chatWithUs: { ar: "تحدث معنا عبر واتساب", en: "Chat with us on WhatsApp" },
  wrongRole: { ar: "هذا الحساب ليس بهذه الصلاحية، اختر الدور الصحيح", en: "This account doesn't have the selected role" },
  dataMgmt: { ar: "إدارة البيانات (بداية من الصفر)", en: "Data management (start fresh)" },
  resetOps: { ar: "تصفير بيانات التشغيل", en: "Clear operations data" },
  resetOpsDesc: { ar: "يحذف الزبائن والمواعيد والمبيعات والمصاريف، ويُبقي الموظفين والخدمات والمنتجات.", en: "Deletes customers, appointments, sales and expenses. Keeps staff, services and products." },
  resetAll: { ar: "تصفير كل شيء (بداية نظيفة)", en: "Clear everything (clean start)" },
  resetAllDesc: { ar: "يحذف كل البيانات التجريبية: الزبائن والموظفين والخدمات والمنتجات والمبيعات، ويُبقي فرعًا واحدًا.", en: "Deletes all demo data: customers, staff, services, products and sales. Keeps one branch." },
  resetAcc: { ar: "تصفير الحسابات", en: "Reset accounts" },
  resetAccDesc: { ar: "يحذف كل حسابات الدخول ويُبقي حسابك الحالي فقط.", en: "Deletes all login accounts and keeps only your current one." },
  resetBtn: { ar: "تصفير", en: "Reset" },
  confirmAgain: { ar: "اضغط للتأكيد", en: "Press to confirm" },
  messageStyle: { ar: "أسلوب الرسالة", en: "Message style", fr: "Style du message" },
  styleFriendly: { ar: "ودّي", en: "Friendly", fr: "Amical" },
  styleVip: { ar: "عميل مميز", en: "VIP", fr: "VIP" },
  styleShort: { ar: "مختصر", en: "Short", fr: "Court" },
  offerLabel: { ar: "عرض خاص (اختياري)", en: "Special offer (optional)", fr: "Offre spéciale (facultatif)" },
  offerPlaceholder: { ar: "مثال: خصم 10% هذا الأسبوع", en: "e.g. 10% off this week", fr: "ex. -10% cette semaine" },
  previewLabel: { ar: "معاينة الرسالة", en: "Message preview", fr: "Aperçu du message" },
  sendNext: { ar: "إرسال للتالي", en: "Send to next", fr: "Envoyer au suivant" },
  copyMessage: { ar: "نسخ الرسالة", en: "Copy message", fr: "Copier le message" },
  copied: { ar: "تم النسخ ✓", en: "Copied ✓", fr: "Copié ✓" },
  bookingLink: { ar: "رابط الحجز (يظهر في رسائل التذكير)", en: "Booking link (shown in reminders)", fr: "Lien de réservation (affiché dans les rappels)" },
  countryCode: { ar: "مفتاح الدولة (للواتساب)", en: "Country code (for WhatsApp)", fr: "Indicatif pays (pour WhatsApp)" },
  markReminded: { ar: "تم التذكير", en: "Mark Reminded", fr: "Marquer comme rappelé" },
  noOneDue: { ar: "لا يوجد زبائن بحاجة إلى تذكير حاليًا 🎉", en: "No customers due for a reminder right now 🎉", fr: "Aucun client à rappeler pour le moment 🎉" },
  remindersNote: { ar: "ملاحظة: هذه رسائل جاهزة يفتحها الموظف بضغطة واحدة على واتساب أو الرسائل النصية — إرسال تلقائي بالكامل إلى هاتف الزبون يتطلب ربط خدمة رسائل خارجية (مثل واتساب بزنس أو Twilio) لا تتوفر داخل هذا التطبيق.", en: "Note: these are ready-to-send messages a staff member opens with one tap in WhatsApp or SMS. Fully automatic delivery to the customer's phone requires connecting an external messaging service (e.g. WhatsApp Business or Twilio), which isn't available inside this app.", fr: "Remarque : ce sont des messages prêts à envoyer qu'un employé ouvre en un clic via WhatsApp ou SMS. Un envoi entièrement automatique nécessite un service externe (WhatsApp Business, Twilio, etc.), non disponible ici." },
  dueThisWeek: { ar: "زبون بحاجة لتذكير هذا الأسبوع", en: "customers due for a reminder this week", fr: "clients à rappeler cette semaine" },
  login: { ar: "تسجيل الدخول", en: "Login", fr: "Connexion" },
  emailOrPhone: { ar: "البريد الإلكتروني أو رقم الهاتف", en: "Email or phone number", fr: "E-mail ou numéro de téléphone" },
  password: { ar: "كلمة المرور", en: "Password", fr: "Mot de passe" },
  loginError: { ar: "بيانات الدخول غير صحيحة", en: "Incorrect login details", fr: "Identifiants incorrects" },
  firstTime: { ar: "أول مرة؟ بيانات الدخول الافتراضية للمالك", en: "First time? Default owner login", fr: "Première fois ? Identifiants par défaut" },
  accounts: { ar: "حسابات الدخول", en: "Login Accounts", fr: "Comptes de connexion" },
  account: { ar: "حساب", en: "Account", fr: "Compte" },
  newAccount: { ar: "حساب جديد", en: "New Account", fr: "Nouveau compte" },
  linkedEmployee: { ar: "الموظف المرتبط", en: "Linked Employee", fr: "Employé lié" },
  newPassword: { ar: "كلمة مرور جديدة (اتركها فارغة للإبقاء عليها)", en: "New password (leave blank to keep current)", fr: "Nouveau mot de passe (laisser vide pour conserver)" },
  cannotDeleteLastOwner: { ar: "لا يمكن حذف آخر حساب مالك", en: "Can't delete the last owner account", fr: "Impossible de supprimer le dernier compte propriétaire" },
  forgotPassword: { ar: "نسيت كلمة المرور؟", en: "Forgot password?", fr: "Mot de passe oublié ?" },
  resetEmailSent: { ar: "تم إرسال رابط استرجاع كلمة المرور إلى بريدك الإلكتروني ✓", en: "A password reset link has been sent to your email ✓", fr: "Un lien de réinitialisation a été envoyé à votre e-mail ✓" },
  enterEmailFirst: { ar: "أدخل بريدك الإلكتروني أولاً", en: "Enter your email first", fr: "Entrez d'abord votre e-mail" },
  noRoleLinked: { ar: "هذا الحساب غير مرتبط بأي صلاحية داخل التطبيق — تواصل مع المالك", en: "This account has no role linked inside the app — contact the owner", fr: "Ce compte n'a aucun rôle lié dans l'application — contactez le propriétaire" },
  
  accountCreated: { ar: "تم إنشاء الحساب ✓", en: "Account created ✓", fr: "Compte créé ✓" },
  cannotResetOtherPassword: { ar: "لا يمكن تعيين كلمة مرور لموظف آخر مباشرة — سيصله رابط استرجاع عند الحاجة عبر بريده", en: "You can't set another staff member's password directly — they'll get a reset link via their own email when needed", fr: "Vous ne pouvez pas définir le mot de passe d'un autre employé directement — il recevra un lien de réinitialisation via son e-mail" },
  removeAccountNote: { ar: "الحذف يوقف وصول هذا الحساب للتطبيق فورًا. لحذفه نهائيًا من Firebase أيضًا، احذفه يدويًا من Firebase Console → Authentication.", en: "Removing stops this account's app access immediately. To fully delete it from Firebase too, remove it manually via Firebase Console → Authentication.", fr: "La suppression bloque immédiatement l'accès de ce compte à l'application. Pour le supprimer complètement de Firebase, retirez-le manuellement via Firebase Console → Authentication." },
  passwordTooShort: { ar: "كلمة المرور يجب أن تكون 6 أحرف على الأقل", en: "Password must be at least 6 characters", fr: "Le mot de passe doit contenir au moins 6 caractères" },
  emailInUse: { ar: "هذا البريد الإلكتروني مستعمل بالفعل", en: "This email is already in use", fr: "Cet e-mail est déjà utilisé" },
  roleLabel: { ar: "الصلاحية", en: "Role", fr: "Rôle" },
  profile: { ar: "ملفي الشخصي", en: "My Profile", fr: "Mon profil" },
  uploadPhoto: { ar: "رفع صورة", en: "Upload Photo", fr: "Ajouter une photo" },
  changePhoto: { ar: "تغيير الصورة", en: "Change Photo", fr: "Changer la photo" },
  generalInfo: { ar: "المعلومات العامة", en: "General Information", fr: "Informations générales" },
  jobTitle: { ar: "المسمى الوظيفي", en: "Job Title", fr: "Titre du poste" },
  memberSince: { ar: "تاريخ الانضمام", en: "Joined On", fr: "Date d'adhésion" },
  myIncome: { ar: "دخلي", en: "My Income", fr: "Mes revenus" },
  appointmentsCount: { ar: "عدد المواعيد", en: "Appointments", fr: "Rendez-vous" },
  salesCount: { ar: "عدد العمليات", en: "Sales", fr: "Ventes" },
};
function useT(lang) {
  return useCallback((k) => (DICT[k] ? DICT[k][lang] || DICT[k].ar : k), [lang]);
}
const WEEKDAYS = {
  ar: ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"],
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  fr: ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"],
};
const STATUS_KEYS = {
  "في الانتظار": { ar: "في الانتظار", en: "Pending", fr: "En attente" },
  "مؤكد": { ar: "مؤكد", en: "Confirmed", fr: "Confirmé" },
  "مكتمل": { ar: "مكتمل", en: "Completed", fr: "Terminé" },
  "ملغى": { ar: "ملغى", en: "Cancelled", fr: "Annulé" },
  "لم يحضر": { ar: "لم يحضر", en: "No-show", fr: "Absent" },
};
const tStatus = (s, lang) => STATUS_KEYS[s]?.[lang] || s;

/* ============================= ROLES ============================= */
const ROLE_NAV = {
  owner: ["dashboard", "appointments", "customers", "employees", "services", "products", "pos", "expenses", "reports", "income", "reminders", "campaigns", "loyalty", "settings"],
  manager: ["dashboard", "appointments", "customers", "employees", "services", "products", "pos", "expenses", "reports", "income", "reminders", "campaigns", "loyalty", "settings"],
  barber: ["profile", "dashboard", "appointments", "customers", "pos"],
  cashier: ["dashboard", "appointments", "customers", "pos", "reminders"],
};
const canSeeFinance = (role) => role === "owner" || role === "manager";
const canManageBranches = (role) => role === "owner";

/* ============================= SEED DATA ============================= */
function seedData() {
  const branches = [
    { id: "br1", name: "الفرع الرئيسي — المعاريف", address: "الدار البيضاء" },
    { id: "br2", name: "فرع أكدال", address: "الرباط" },
  ];
  const services = [
    { id: uid(), name: "قص شعر", price: 60, duration: 30, commission: 30, active: true },
    { id: uid(), name: "تهذيب لحية", price: 40, duration: 20, commission: 30, active: true },
    { id: uid(), name: "قص + لحية", price: 90, duration: 45, commission: 35, active: true },
    { id: uid(), name: "قص أطفال", price: 45, duration: 25, commission: 25, active: true },
    { id: uid(), name: "حلاقة كاملة", price: 50, duration: 20, commission: 25, active: true },
  ];
  const employees = [
    { id: uid(), name: "يوسف العلوي", role: "حلاق رئيسي", phone: "0611223344", commissionRate: 35, startDate: "2023-02-01", status: "حاضر", branchId: "br1" },
    { id: uid(), name: "كريم بنعلي", role: "حلاق", phone: "0622334455", commissionRate: 30, startDate: "2023-08-15", status: "حاضر", branchId: "br1" },
    { id: uid(), name: "سعيد أمين", role: "حلاق مبتدئ", phone: "0633445566", commissionRate: 25, startDate: "2024-05-10", status: "غائب", branchId: "br2" },
  ];
  const customers = [
    { id: uid(), name: "أحمد الفاسي", phone: "0699887766", email: "", notes: "", favoriteBarber: employees[0].id, visits: 12, totalSpent: 980, points: 210 },
    { id: uid(), name: "مهدي زروال", phone: "0677665544", email: "", notes: "يفضل قص كلاسيكي", favoriteBarber: employees[1].id, visits: 5, totalSpent: 410, points: 91 },
    { id: uid(), name: "رضا التازي", phone: "0655443322", email: "", notes: "", favoriteBarber: employees[0].id, visits: 20, totalSpent: 1640, points: 364 },
  ];
  const products = [
    { id: uid(), name: "شمع شعر", category: "عناية بالشعر", buyPrice: 25, sellPrice: 50, qty: 14, minQty: 5, supplier: "مورد الأناقة", branchId: "br1" },
    { id: uid(), name: "زيت لحية", category: "عناية باللحية", buyPrice: 20, sellPrice: 45, qty: 3, minQty: 5, supplier: "مورد الأناقة", branchId: "br1" },
    { id: uid(), name: "شامبو رجالي", category: "عناية بالشعر", buyPrice: 18, sellPrice: 38, qty: 22, minQty: 6, supplier: "بيوتي سبلاي", branchId: "br2" },
  ];
  const suppliers = [
    { id: uid(), name: "مورد الأناقة", phone: "0522334455", email: "", address: "الدار البيضاء", totalPurchases: 3200, paid: 2800 },
    { id: uid(), name: "بيوتي سبلاي", phone: "0511223344", email: "", address: "الرباط", totalPurchases: 1500, paid: 1500 },
  ];
  const appointments = [
    { id: uid(), customerId: customers[0].id, employeeId: employees[0].id, serviceId: services[0].id, date: todayISO(), time: "10:00", status: "مؤكد", branchId: "br1" },
    { id: uid(), customerId: customers[1].id, employeeId: employees[1].id, serviceId: services[2].id, date: todayISO(), time: "11:30", status: "في الانتظار", branchId: "br1" },
    { id: uid(), customerId: customers[2].id, employeeId: employees[0].id, serviceId: services[1].id, date: todayISO(), time: "14:00", status: "مؤكد", branchId: "br1" },
  ];
  const sales = [
    { id: uid(), date: todayISO(), customerId: customers[0].id, employeeId: employees[0].id, branchId: "br1", items: [{ type: "service", refId: services[0].id, name: "قص شعر", price: 60, qty: 1 }], discount: 0, payment: "نقدًا", total: 60 },
    { id: uid(), date: todayISO(), customerId: customers[2].id, employeeId: employees[1].id, branchId: "br1", items: [{ type: "service", refId: services[2].id, name: "قص + لحية", price: 90, qty: 1 }, { type: "product", refId: products[0].id, name: "شمع شعر", price: 50, qty: 1 }], discount: 10, payment: "بطاقة", total: 130 },
  ];
  const expenses = [
    { id: uid(), date: todayISO(), category: "إيجار", amount: 3000, notes: "", branchId: "br1" },
    { id: uid(), date: todayISO(), category: "كهرباء وماء", amount: 350, notes: "", branchId: "br1" },
  ];
  const accounts = buildDefaultAccounts({ employees, branches });
  return { branches, services, employees, customers, products, suppliers, appointments, sales, expenses, purchases: [], accounts };
}

/* ============================= STORAGE HOOK ============================= */
// Always local to this device/browser only — used for the login session, which must
// NEVER sync across devices via the cloud (that would silently log other devices in
// as whoever last signed in anywhere). Business data (below) uses usePersistentState,
// which does sync when Firebase is configured.
function useLocalOnlyState(key, initial) {
  const [state, setState] = useState(() => {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : initial;
    } catch (e) { return initial; }
  });
  useEffect(() => {
    try { window.localStorage.setItem(key, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ }
  }, [state, key]);
  return [state, setState, true];
}

// Tiny status bus so the UI can show whether data is reaching the cloud.
const syncBus = { listeners: new Set(), status: "local" };
function setSync(status) { syncBus.status = status; syncBus.listeners.forEach((f) => f(status)); }
function useSyncStatus() {
  const [st, setSt] = useState(syncBus.status);
  useEffect(() => { syncBus.listeners.add(setSt); return () => syncBus.listeners.delete(setSt); }, []);
  return st;
}
function SyncBanner() {
  const st = useSyncStatus();
  if (!String(st).startsWith("error")) return null;
  return (
    <div dir="rtl" className="mb-4 p-3 rounded-xl text-xs font-bold" style={{ background: "#2A1714", border: `1px solid ${COLORS.danger}`, color: COLORS.text }}>
      ⚠️ تعذّر الحفظ في السحابة ({String(st).slice(6)}). بياناتك محفوظة على هذا الجهاز فقط. راجع قواعد Firestore وتفعيل Anonymous في Firebase (README القسم 5 و6).
    </div>
  );
}
function readCache(key, initial) {
  try { const raw = window.localStorage.getItem(key); return raw ? JSON.parse(raw) : initial; } catch (e) { return initial; }
}

function usePersistentState(key, initial) {
  const [state, setState] = useState(() => readCache(key, initial));
  const [loaded, setLoaded] = useState(!isFirebaseConfigured);
  const skipNextWrite = useRef(false);
  const dirty = useRef(false);

  // Always keep a local copy: edits survive a page refresh even if the cloud is unreachable.
  useEffect(() => {
    try { window.localStorage.setItem(key, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ }
  }, [state, key]);

  useEffect(() => {
    if (!isFirebaseConfigured) { setSync("local"); return; }
    let unsub = () => {};
    let cancelled = false;
    (async () => {
      try {
        if (auth.authStateReady) await auth.authStateReady();
        if (!auth.currentUser) await signInAnonymously(auth);
      } catch (e) { console.error("Firebase auth error:", e); setSync("error:" + (e.code || "auth")); }
      if (cancelled) return;
      unsub = onSnapshot(
        doc(firestoreDb, "mestary", key),
        (snap) => {
          if (cancelled) return;
          setLoaded(true);
          setSync("cloud");
          // ignore echoes of our own pending edits so they can't overwrite newer typing
          if (!snap.exists() || snap.metadata.hasPendingWrites || dirty.current) return;
          skipNextWrite.current = true;
          setState(snap.data().value);
        },
        (err) => { console.error("Firestore sync error:", err); setSync("error:" + (err.code || "sync")); setLoaded(true); }
      );
    })();
    return () => { cancelled = true; unsub(); };
  }, [key]);

  useEffect(() => {
    if (!isFirebaseConfigured || !loaded) return;
    if (skipNextWrite.current) { skipNextWrite.current = false; return; }
    dirty.current = true;
    const t = setTimeout(() => {
      setDoc(doc(firestoreDb, "mestary", key), { value: state, updatedAt: Date.now() })
        .then(() => setSync("cloud"))
        .catch((e) => { console.error("Firestore write error:", e); setSync("error:" + (e.code || "write")); })
        .finally(() => { dirty.current = false; });
    }, 600);
    return () => clearTimeout(t);
  }, [state, loaded, key]);

  return [state, setState, loaded];
}

/* ============================= UI PRIMITIVES ============================= */
const Card = ({ children, className = "", style = {} }) => (
  <div className={`rounded-2xl ${className}`} style={{ background: COLORS.surface, border: `1px solid ${COLORS.border}`, ...style }}>{children}</div>
);
const Stripe = ({ className = "" }) => (
  <div className={`h-[3px] rounded-full ${className}`} style={{ background: `linear-gradient(90deg, ${COLORS.gold}, ${COLORS.copper}, transparent)` }} />
);
/* App icon mark: orange tile with the "me" monogram in black, matching the official lockup */
const BrandMark = ({ size = 44, className = "" }) => (
  <div
    className={`flex items-center justify-center shrink-0 ${className}`}
    style={{
      width: size, height: size, borderRadius: size * 0.24,
      background: `linear-gradient(145deg, ${COLORS.gold} 0%, ${COLORS.copper} 100%)`,
      boxShadow: `inset 0 1px 0 rgba(255,255,255,0.25)`,
    }}
  >
    <span
      style={{
        fontFamily: "Cairo", fontWeight: 800, textTransform: "lowercase",
        fontSize: size * 0.46, lineHeight: 1, letterSpacing: "-0.02em",
        color: "#0A0A0A",
      }}
    >
      me
    </span>
  </div>
);
/* Stylized brand wordmark, matching the official "black on orange" Mestary logotype */
const BrandWordmark = ({ name = "Mestary", size = 28, showSub = false, variant = "chip", className = "" }) => {
  const label = String(name).toLowerCase();
  if (variant === "inline") {
    return (
      <div className={className}>
        <div
          style={{
            fontFamily: "Cairo", fontWeight: 800, textTransform: "lowercase",
            fontSize: size, lineHeight: 1, letterSpacing: "-0.01em", color: COLORS.gold,
          }}
        >
          {label}
        </div>
      </div>
    );
  }
  return (
    <div
      className={`inline-flex flex-col items-center ${className}`}
      style={{
        background: `linear-gradient(145deg, ${COLORS.gold} 0%, ${COLORS.copper} 100%)`,
        borderRadius: size * 0.22, padding: `${size * 0.32}px ${size * 0.6}px`,
      }}
    >
      <div
        style={{
          fontFamily: "Cairo", fontWeight: 800, textTransform: "lowercase",
          fontSize: size, lineHeight: 1, letterSpacing: "-0.01em", color: "#0A0A0A",
        }}
      >
        {label}
      </div>
      {showSub && (
        <div
          className="mt-1.5"
          style={{ fontFamily: "Cairo", fontWeight: 700, fontSize: size * 0.22, letterSpacing: "0.3em", color: "#0A0A0A" }}
        >
          BARBERSHOP
        </div>
      )}
    </div>
  );
};
const Pill = ({ children, tone = "muted" }) => {
  const map = { muted: { bg: "#2A2721", fg: COLORS.muted }, success: { bg: "#1E2A20", fg: COLORS.success }, danger: { bg: "#2A1E1A", fg: COLORS.danger }, gold: { bg: "#2A2417", fg: COLORS.gold } };
  const c = map[tone] || map.muted;
  return <span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{ background: c.bg, color: c.fg }}>{children}</span>;
};
const Btn = ({ children, onClick, variant = "primary", className = "", type = "button", disabled }) => {
  const base = "px-4 py-2.5 rounded-xl font-bold text-sm transition-all flex items-center gap-2 justify-center disabled:opacity-40 disabled:cursor-not-allowed";
  const styles = {
    primary: { background: `linear-gradient(135deg, ${COLORS.gold}, ${COLORS.copper})`, color: "#181310" },
    ghost: { background: COLORS.surface2, color: COLORS.text, border: `1px solid ${COLORS.border}` },
    danger: { background: "#3A2018", color: "#E39280", border: `1px solid #5A2E22` },
  };
  return <button type={type} onClick={onClick} disabled={disabled} className={`${base} ${className}`} style={styles[variant]}>{children}</button>;
};
const Field = ({ label, children }) => (
  <label className="flex flex-col gap-1.5 text-sm">
    <span className="font-bold" style={{ color: COLORS.muted }}>{label}</span>
    {children}
  </label>
);
const inputStyle = { background: COLORS.surface2, border: `1px solid ${COLORS.border}`, color: COLORS.text };
const inputClass = "px-3 py-2.5 rounded-xl text-sm outline-none focus:ring-2 w-full";

function Modal({ title, onClose, children, wide }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.6)" }} onClick={onClose}>
      <div className={`w-full ${wide ? "max-w-2xl" : "max-w-md"} max-h-[88vh] overflow-y-auto rounded-2xl p-6`} style={{ background: COLORS.surface, border: `1px solid ${COLORS.border}` }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-black" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{title}</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg" style={{ background: COLORS.surface2 }}><X size={16} color={COLORS.muted} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
function StatCard({ icon: Icon, label, value, tone = "gold", sub, locked }) {
  const toneColor = tone === "danger" ? COLORS.danger : tone === "success" ? COLORS.success : COLORS.gold;
  return (
    <Card className="p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="p-2.5 rounded-xl" style={{ background: "#2A2417" }}><Icon size={18} color={toneColor} /></div>
        {sub && <Pill tone={tone === "danger" ? "danger" : "muted"}>{sub}</Pill>}
      </div>
      <div>
        <div className="text-2xl font-black" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{locked ? "•••" : value}</div>
        <div className="text-xs font-bold mt-1" style={{ color: COLORS.muted }}>{label}</div>
      </div>
    </Card>
  );
}
function EmptyRow({ text }) { return <div className="text-sm py-6 text-center" style={{ color: COLORS.muted }}>{text}</div>; }
function StatusPill({ status, lang }) {
  const tone = status === "مؤكد" ? "gold" : status === "مكتمل" ? "success" : status === "ملغى" || status === "لم يحضر" ? "danger" : "muted";
  return <Pill tone={tone}>{tStatus(status, lang)}</Pill>;
}
function PageHeader({ title, action }) {
  return (
    <div>
    <SyncBanner />
    <div className="flex items-start justify-between mb-6 flex-wrap gap-3">
      <div><h1 className="text-2xl font-black" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{title}</h1><Stripe className="mt-2 w-16" /></div>
      {action}
    </div>
    </div>
  );
}

/* ============================= NAV DEF ============================= */
const NAV_ICONS = { dashboard: LayoutGrid, appointments: CalendarClock, customers: Users, employees: Scissors, services: Star, products: Package, pos: ShoppingCart, expenses: Wallet, reports: TrendingUp, income: DollarSign, reminders: Bell, campaigns: MessageCircle, loyalty: Gift, settings: SettingsIcon, profile: User };

/* ============================= APP ROOT ============================= */
export default function BarberPro({ forceBookingMode = false, forceWelcomeMode = false }) {
  const [db, setDb, loaded] = usePersistentState("barberpro:db:v2", seedData());
  const [settings, setSettings, settingsLoaded] = usePersistentState("barberpro:settings:v2", {
    shopName: "Mestary", currency: "MAD", phone: "0522000000", address: "الدار البيضاء، المغرب",
    lang: "ar", businessHours: { open: "09:00", close: "20:00", breakStart: "13:00", breakEnd: "14:00", workDays: [1, 2, 3, 4, 5, 6] },
  });
  const [auth, setAuth, authLoaded] = useLocalOnlyState("barberpro:auth:v2", null);
  const [mode, setMode] = useState(forceWelcomeMode ? "welcome" : forceBookingMode ? "booking" : "staff"); // staff | booking
  const [page, setPage] = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [branchFilter, setBranchFilter] = useState("all");

  const t = useT(settings.lang);
  const dir = settings.lang === "ar" ? "rtl" : "ltr";

  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet"; link.href = FONT_LINK; document.head.appendChild(link);
    return () => document.head.removeChild(link);
  }, []);

  useEffect(() => {
    if (auth && !canManageBranches(auth.role) && auth.branchId) setBranchFilter(auth.branchId);
  }, [auth]);

  useEffect(() => {
    if (loaded && (!db.accounts || db.accounts.length === 0)) {
      patch("accounts", () => buildDefaultAccounts(db));
    }
  }, [loaded]);

  const patch = useCallback((key, updater) => setDb((prev) => ({ ...prev, [key]: updater(prev[key]) })), [setDb]);

  if (!loaded || !settingsLoaded || !authLoaded) {
    return (
      <div className="h-screen w-full flex items-center justify-center" style={{ background: COLORS.bg }} dir="rtl">
        <div className="flex flex-col items-center gap-3 animate-pulse">
          <BrandMark size={56} />
          <BrandWordmark size={30} />
        </div>
      </div>
    );
  }

  if (mode === "welcome") {
    return <WelcomePortal db={db} settings={settings} patch={patch} />;
  }
  if (mode === "booking") {
    return <BookingPortal db={db} settings={settings} patch={patch} setSettings={setSettings} onExit={forceBookingMode ? null : () => setMode("staff")} />;
  }

  if (!auth) {
    const handleLogin = (payload) => { setAuth(payload); setPage(payload.role === "barber" ? "profile" : "dashboard"); };
    return <LoginScreen db={db} settings={settings} setSettings={setSettings} onLogin={handleLogin} onBooking={() => setMode("booking")} />;
  }

  const allowedPages = ROLE_NAV[auth.role] || [];
  const cur = settings.currency;
  const branchScoped = (list) => (branchFilter === "all" ? list : list.filter((x) => x.branchId === branchFilter));

  return (
    <div dir={dir} className="w-full min-h-screen flex" style={{ background: COLORS.bg, fontFamily: "Tajawal, sans-serif" }}>
      <aside className={`fixed lg:static z-40 top-0 bottom-0 ${dir === "rtl" ? "right-0" : "left-0"} w-72 shrink-0 flex flex-col p-5 transition-transform duration-300 ${sidebarOpen ? "translate-x-0" : (dir === "rtl" ? "translate-x-full lg:translate-x-0" : "-translate-x-full lg:translate-x-0")}`}
        style={{ background: COLORS.surface, borderInlineStart: `1px solid ${COLORS.border}` }}>
        <div className="mb-4 flex items-center gap-3">
          <BrandMark size={40} />
          <div>
            <BrandWordmark name={settings.shopName} size={20} variant="inline" />
            <Stripe className="mt-1.5 w-20" />
          </div>
        </div>
        <div className="text-[10px] -mt-2 mb-3 font-bold tracking-wide" style={{ color: COLORS.muted }}>{t("tagline").toUpperCase()}</div>

        {canManageBranches(auth.role) ? (
          <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="mb-3 px-3 py-2 rounded-xl text-xs font-bold" style={inputStyle}>
            <option value="all">{t("allBranches")}</option>
            {db.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        ) : (
          <div className="mb-3 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2" style={{ background: COLORS.surface2, color: COLORS.muted }}>
            <Building2 size={13} /> {db.branches.find((b) => b.id === auth.branchId)?.name || "—"}
          </div>
        )}

        <nav className="flex flex-col gap-1 overflow-y-auto">
          {allowedPages.map((key) => {
            const Icon = NAV_ICONS[key]; const active = page === key;
            return (
              <button key={key} onClick={() => { setPage(key); setSidebarOpen(false); }} className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all relative"
                style={{ background: active ? COLORS.surface2 : "transparent", color: active ? COLORS.gold : COLORS.muted }}>
                {active && <span className={`absolute ${dir === "rtl" ? "right-0" : "left-0"} top-1.5 bottom-1.5 w-1 rounded-full`} style={{ background: `linear-gradient(180deg, ${COLORS.gold}, ${COLORS.copper})` }} />}
                <Icon size={17} />{t(key)}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto pt-4 flex flex-col gap-2" style={{ borderTop: `1px solid ${COLORS.border}` }}>
          <select value={settings.lang} onChange={(e) => setSettings({ ...settings, lang: e.target.value })} className="px-3 py-2 rounded-xl text-xs font-bold flex items-center" style={inputStyle}>
            <option value="ar">العربية</option><option value="en">English</option><option value="fr">Français</option>
          </select>
          <Btn variant="ghost" className="!text-xs" onClick={() => setMode("booking")}><CalendarClock size={14} />{t("bookingMode")}</Btn>
          <div className="flex items-center justify-between px-1 pt-1">
            <div className="text-xs font-bold" style={{ color: COLORS.text }}>{auth.name} <span style={{ color: COLORS.muted }}>· {t(auth.role)}</span></div>
            <button onClick={() => { setAuth(null); if (isFirebaseConfigured) fbSignOut(auth).catch(() => {}); }} className="p-1.5 rounded-lg" style={{ background: COLORS.surface2 }}><LogOut size={14} color={COLORS.muted} /></button>
          </div>
        </div>
      </aside>

      {sidebarOpen && <div className="fixed inset-0 bg-black/60 z-30 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      <main className="flex-1 min-w-0 p-4 md:p-8">
        <div className="flex items-center justify-between mb-6 lg:hidden">
          <div className="flex items-center gap-2">
            <BrandMark size={32} />
            <BrandWordmark name={settings.shopName} size={20} variant="inline" />
          </div>
          <button onClick={() => setSidebarOpen(true)} className="p-2 rounded-lg" style={{ background: COLORS.surface }}><LayoutGrid size={18} color={COLORS.text} /></button>
        </div>

        {page === "dashboard" && allowedPages.includes("dashboard") && <Dashboard db={db} settings={settings} setPage={setPage} auth={auth} branchScoped={branchScoped} t={t} />}
        {page === "appointments" && allowedPages.includes("appointments") && <AppointmentsPage db={db} patch={patch} cur={cur} auth={auth} branchFilter={branchFilter} branchScoped={branchScoped} t={t} lang={settings.lang} />}
        {page === "customers" && allowedPages.includes("customers") && <CustomersPage db={db} patch={patch} cur={cur} t={t} />}
        {page === "employees" && allowedPages.includes("employees") && <EmployeesPage db={db} patch={patch} cur={cur} auth={auth} branchScoped={branchScoped} t={t} />}
        {page === "services" && allowedPages.includes("services") && <ServicesPage db={db} patch={patch} cur={cur} t={t} />}
        {page === "products" && allowedPages.includes("products") && <ProductsPage db={db} patch={patch} cur={cur} auth={auth} branchScoped={branchScoped} t={t} />}
        {page === "pos" && allowedPages.includes("pos") && <PosPage db={db} patch={patch} cur={cur} auth={auth} t={t} />}
        {page === "expenses" && allowedPages.includes("expenses") && <ExpensesPage db={db} patch={patch} cur={cur} auth={auth} branchScoped={branchScoped} t={t} />}
        {page === "reports" && allowedPages.includes("reports") && <ReportsPage db={db} cur={cur} branchScoped={branchScoped} t={t} lang={settings.lang} shopName={settings.shopName} />}
        {page === "profile" && allowedPages.includes("profile") && <MyProfilePage db={db} patch={patch} auth={auth} cur={cur} t={t} />}
        {page === "income" && allowedPages.includes("income") && <IncomePage db={db} cur={cur} branchScoped={branchScoped} t={t} />}
        {page === "campaigns" && allowedPages.includes("campaigns") && <CampaignsPage db={db} patch={patch} settings={settings} t={t} />}
        {page === "reminders" && allowedPages.includes("reminders") && <RemindersPage db={db} patch={patch} settings={settings} t={t} />}
        {page === "loyalty" && allowedPages.includes("loyalty") && <LoyaltyPage db={db} patch={patch} cur={cur} t={t} />}
        {page === "settings" && allowedPages.includes("settings") && <SettingsPage settings={settings} setSettings={setSettings} db={db} patch={patch} auth={auth} t={t} />}
      </main>
    </div>
  );
}

/* ============================= LOGIN SCREEN ============================= */
function LoginScreen({ db, settings, setSettings, onLogin, onBooking }) {
  const t = useT(settings.lang);
  const dir = settings.lang === "ar" ? "rtl" : "ltr";
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState("owner");

  const submitLocal = () => {
    const idn = identifier.trim().toLowerCase();
    const acc = (db.accounts || []).find((a) => (a.identifier || "").trim().toLowerCase() === idn);
    if (!idn || !acc || acc.passwordHash !== hashPass(password)) {
      setError(t("loginError"));
      return;
    }
    if (acc.role !== role) { setError(t("wrongRole")); return; }
    setError("");
    const emp = acc.employeeId ? db.employees.find((e) => e.id === acc.employeeId) : null;
    onLogin({ role: acc.role, name: acc.name, employeeId: acc.employeeId || null, branchId: emp ? emp.branchId : (acc.branchId ?? null), accountId: acc.id });
  };

 const submitFirebase = async () => {
    setError("");
    setInfo("");
    setBusy(true);
    try {
      const email = identifier.trim();
      const cred = await signInWithEmailAndPassword(auth, email, password);

      let snap;
      try {
        snap = await getDoc(doc(firestoreDb, "staff", cred.user.uid));
      } catch (firstErr) {
        const msg = String(firstErr?.message || "").toLowerCase();
        if (firstErr?.code === "unavailable" || msg.includes("offline")) {
          await new Promise((r) => setTimeout(r, 900));
          snap = await getDoc(doc(firestoreDb, "staff", cred.user.uid));
        } else {
          throw firstErr;
        }
      }

      if (!snap.exists()) {
        setError(t("noRoleLinked"));
        await fbSignOut(auth);
        return;
      }

      const staff = snap.data() || {};
      if (staff.role && role && staff.role !== role) {
        setError(t("wrongRole"));
        await fbSignOut(auth);
        return;
      }

      const emp = staff.employeeId
        ? (db.employees || []).find((e) => e.id === staff.employeeId)
        : null;

      onLogin({
        role: staff.role || role,
        name: staff.name || email,
        employeeId: staff.employeeId || null,
        branchId: staff.branchId || emp?.branchId || null,
        uid: cred.user.uid,
      });
    } catch (e) {
      console.error("Login error details:", e);
      const code = e?.code || "";
      const msg = String(e?.message || "").toLowerCase();

      if (
        code === "auth/invalid-credential" ||
        code === "auth/wrong-password" ||
        code === "auth/user-not-found" ||
        code === "auth/invalid-email"
      ) {
        setError(t("loginError"));
      } else if (code === "auth/too-many-requests") {
        setError("تمت محاولات كثيرة، يرجى الانتظار قليلاً ثم إعادة المحاولة.");
      } else if (code === "permission-denied") {
        setError("تم تسجيل الدخول لكن لا توجد صلاحية قراءة بيانات الموظف (staff) في Firestore.");
      } else if (code === "unavailable" || msg.includes("offline")) {
        setError("تعذر الاتصال بقاعدة بيانات Firestore حالياً، تحقق من الشبكة ثم أعد المحاولة.");
      } else {
        setError(e?.message || t("loginError"));
      }
    } finally {
      setBusy(false);
    }
  };
  };

  const submit = () => { if (busy) return; isFirebaseConfigured ? submitFirebase() : submitLocal(); };

  const forgotPassword = async () => {
    if (!identifier.trim()) { setError(t("enterEmailFirst")); return; }
    setError(""); setInfo(""); setBusy(true);
    try {
      await sendPasswordResetEmail(auth, identifier.trim());
      setInfo(t("resetEmailSent"));
    } catch (e) {
      setError(t("loginError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div dir={dir} className="min-h-screen flex items-center justify-center p-4" style={{ background: COLORS.bg, fontFamily: "Tajawal, sans-serif" }}>
      <div className="w-full max-w-md">
        <div className="text-center mb-6 flex flex-col items-center">
          <BrandMark size={64} className="mb-3" />
          <BrandWordmark name={settings.shopName} size={34} showSub />
          <div className="text-xs mt-3 font-bold" style={{ color: COLORS.muted }}>{t("tagline")}</div>
        </div>
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="font-black" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("login")}</div>
            <select value={settings.lang} onChange={(e) => setSettings({ ...settings, lang: e.target.value })} className="px-2 py-1.5 rounded-lg text-xs font-bold" style={inputStyle}>
              <option value="ar">AR</option><option value="en">EN</option><option value="fr">FR</option>
            </select>
          </div>
          <div className="flex flex-col gap-3">
            <div>
              <div className="text-xs font-bold mb-2" style={{ color: COLORS.muted }}>{t("chooseRole")}</div>
              <div className="grid grid-cols-4 gap-2">
                {["owner", "manager", "barber", "cashier"].map((r) => (
                  <button key={r} type="button" onClick={() => { setRole(r); setError(""); }} className="py-2 rounded-xl text-xs font-black" style={{ background: role === r ? "#2A2417" : COLORS.surface2, border: `1px solid ${role === r ? COLORS.gold : COLORS.border}`, color: role === r ? COLORS.gold : COLORS.text }}>{t(r)}</button>
                ))}
              </div>
            </div>
            <Field label={isFirebaseConfigured ? t("email") : t("emailOrPhone")}>
              <input className={inputClass} style={inputStyle} value={identifier} onChange={(e) => setIdentifier(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} placeholder={!isFirebaseConfigured && role !== "barber" ? `${role}@mestary.com` : "name@example.com"} />
            </Field>
            <Field label={t("password")}>
              <input type="password" className={inputClass} style={inputStyle} value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} placeholder="••••••••" />
            </Field>
            {error && <div className="text-xs font-bold" style={{ color: COLORS.danger }}>{error}</div>}
            {info && <div className="text-xs font-bold" style={{ color: COLORS.success }}>{info}</div>}
            <Btn className="w-full mt-1" onClick={submit} disabled={busy}><Check size={15} /> {t("login")}</Btn>
            {isFirebaseConfigured && (
              <button onClick={forgotPassword} disabled={busy} className="text-xs font-bold text-center underline" style={{ color: COLORS.muted }}>{t("forgotPassword")}</button>
            )}
          </div>
          <button onClick={() => setShowHint((s) => !s)} className="w-full text-center text-[11px] mt-4 underline" style={{ color: COLORS.muted }}>{t("firstTime")}</button>
          {showHint && (
            <div className="mt-2 p-3 rounded-xl text-[11px] leading-6 font-mono" style={{ background: COLORS.surface2, color: COLORS.muted }}>

            </div>
          )}
          <button onClick={onBooking} className="w-full text-center text-xs font-bold mt-4 underline" style={{ color: COLORS.muted }}>{t("bookingMode")} →</button>
        </Card>
      </div>
    </div>
  );
}

/* ============================= DASHBOARD ============================= */
function Dashboard({ db, settings, setPage, auth, branchScoped, t }) {
  const cur = settings.currency;
  const today = todayISO();
  const fin = canSeeFinance(auth.role);
  const employees = branchScoped(db.employees);
  const products = branchScoped(db.products);
  const empIds = new Set(employees.map((e) => e.id));
  let sales = db.sales.filter((s) => empIds.has(s.employeeId));
  let expensesAll = db.expenses.filter((e) => empIds.size ? branchScoped(db.expenses).includes(e) : true);
  expensesAll = branchScoped(db.expenses);
  let appts = db.appointments.filter((a) => empIds.has(a.employeeId));
  if (auth.role === "barber") { sales = sales.filter((s) => s.employeeId === auth.employeeId); appts = appts.filter((a) => a.employeeId === auth.employeeId); }

  const todaySales = sales.filter((s) => s.date === today);
  const todayRevenue = todaySales.reduce((a, s) => a + s.total, 0);
  const todayExpenses = expensesAll.filter((e) => e.date === today).reduce((a, e) => a + e.amount, 0);
  const todayAppointments = appts.filter((a) => a.date === today);
  const completedServices = todaySales.reduce((a, s) => a + s.items.filter((i) => i.type === "service").length, 0);
  const lowStock = products.filter((p) => p.qty <= p.minQty);
  const presentEmployees = employees.filter((e) => e.status === "حاضر");
  const netProfit = todayRevenue - todayExpenses;

  const barberStats = employees.map((emp) => ({ name: emp.name.split(" ")[0], revenue: db.sales.filter((s) => s.employeeId === emp.id).reduce((a, s) => a + s.total, 0) }))
    .sort((a, b) => b.revenue - a.revenue);

  const serviceCounts = {};
  sales.forEach((s) => s.items.forEach((i) => { if (i.type === "service") serviceCounts[i.name] = (serviceCounts[i.name] || 0) + i.qty; }));
  const topServices = Object.entries(serviceCounts).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 5);

  const last7 = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i));
    const iso = d.toISOString().slice(0, 10);
    const rev = sales.filter((s) => s.date === iso).reduce((a, s) => a + s.total, 0);
    return { day: WEEKDAYS[settings.lang][d.getDay()], rev };
  });

  const PIE_COLORS = [COLORS.gold, COLORS.copper, "#8A6D3B", "#5A4A2E", "#3A3226"];
  const dueReminders = ROLE_NAV[auth.role].includes("reminders") ? getDueReminders(db, today) : [];

  return (
    <div>
      <PageHeader title={t("dashboard")} action={
        <div className="flex gap-2 flex-wrap">
          {ROLE_NAV[auth.role].includes("appointments") && <Btn onClick={() => setPage("appointments")}><Plus size={15} />{t("newAppointment")}</Btn>}
          {ROLE_NAV[auth.role].includes("pos") && <Btn variant="ghost" onClick={() => setPage("pos")}><ShoppingCart size={15} />{t("newSale")}</Btn>}
        </div>
      } />
      {dueReminders.length > 0 && (
        <button onClick={() => setPage("reminders")} className="w-full text-right mb-6">
          <Card className="p-4 flex items-center justify-between" style={{ borderColor: COLORS.copper }}>
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl" style={{ background: "#2A2417" }}><Bell size={16} color={COLORS.gold} /></div>
              <span className="text-sm font-bold" style={{ color: COLORS.text }}>{dueReminders.length} {t("dueThisWeek")}</span>
            </div>
            <ArrowLeft size={16} color={COLORS.muted} />
          </Card>
        </button>
      )}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 mb-6">
        <StatCard icon={DollarSign} label={t("todaySales")} value={fmtMoney(todayRevenue, cur)} />
        <StatCard icon={CalendarClock} label={t("todayAppointments")} value={todayAppointments.length} />
        <StatCard icon={Users} label={t("todayCustomers")} value={new Set(todaySales.map((s) => s.customerId)).size} />
        <StatCard icon={Check} label={t("completedServices")} value={completedServices} />
        {fin && <StatCard icon={Wallet} label={t("totalExpenses")} value={fmtMoney(todayExpenses, cur)} tone="danger" />}
        {fin && <StatCard icon={TrendingUp} label={t("netProfit")} value={fmtMoney(netProfit, cur)} tone="success" />}
        <StatCard icon={AlertTriangle} label={t("lowStock")} value={lowStock.length} tone={lowStock.length ? "danger" : "success"} />
        <StatCard icon={Scissors} label={t("presentStaff")} value={`${presentEmployees.length}/${employees.length}`} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-6">
        <Card className="p-5 xl:col-span-2">
          <div className="font-black mb-4" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("todaySales")} — 7d</div>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={last7}>
              <defs><linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={COLORS.gold} stopOpacity={0.5} /><stop offset="100%" stopColor={COLORS.gold} stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke={COLORS.border} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="day" stroke={COLORS.muted} fontSize={12} tickLine={false} axisLine={false} />
              <YAxis stroke={COLORS.muted} fontSize={12} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ background: COLORS.surface2, border: `1px solid ${COLORS.border}`, borderRadius: 12, color: COLORS.text }} />
              <Area type="monotone" dataKey="rev" stroke={COLORS.gold} strokeWidth={2} fill="url(#revGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </Card>
        <Card className="p-5">
          <div className="font-black mb-4" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("service")}</div>
          {topServices.length === 0 ? <EmptyRow text={t("noData")} /> : (
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={topServices} dataKey="value" nameKey="name" innerRadius={45} outerRadius={75} paddingAngle={3}>
                  {topServices.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ background: COLORS.surface2, border: `1px solid ${COLORS.border}`, borderRadius: 12, color: COLORS.text }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="p-5 xl:col-span-2">
          <div className="font-black mb-3" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("todayAppointments")}</div>
          <div className="flex flex-col gap-2">
            {todayAppointments.length === 0 && <EmptyRow text={t("noData")} />}
            {todayAppointments.map((a) => {
              const c = db.customers.find((x) => x.id === a.customerId);
              const e = db.employees.find((x) => x.id === a.employeeId);
              const s = db.services.find((x) => x.id === a.serviceId);
              return (
                <div key={a.id} className="flex items-center justify-between p-3 rounded-xl" style={{ background: COLORS.surface2 }}>
                  <div className="flex items-center gap-3">
                    <div className="text-sm font-black w-14" style={{ color: COLORS.gold }}>{a.time}</div>
                    <div><div className="text-sm font-bold" style={{ color: COLORS.text }}>{c?.name} — {s?.name}</div><div className="text-xs" style={{ color: COLORS.muted }}>{e?.name}</div></div>
                  </div>
                  <StatusPill status={a.status} lang={settings.lang} />
                </div>
              );
            })}
          </div>
        </Card>
        <Card className="p-5">
          <div className="font-black mb-3" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("employees")}</div>
          <div className="flex flex-col gap-2">
            {barberStats.map((b, i) => (
              <div key={i} className="flex items-center justify-between text-sm">
                <span className="font-bold" style={{ color: COLORS.text }}>{i + 1}. {b.name}</span>
                <span style={{ color: COLORS.gold }} className="font-black">{fin || (auth.role === "barber" && barberStats[i]) ? fmtMoney(b.revenue, cur) : "•••"}</span>
              </div>
            ))}
          </div>
          {lowStock.length > 0 && (
            <div className="mt-5 pt-4" style={{ borderTop: `1px solid ${COLORS.border}` }}>
              <div className="flex items-center gap-2 text-sm font-black mb-2" style={{ color: COLORS.danger }}><AlertTriangle size={15} />{t("lowStock")}</div>
              {lowStock.map((p) => <div key={p.id} className="text-xs mb-1" style={{ color: COLORS.muted }}>{p.name} — {p.qty}</div>)}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

/* ============================= APPOINTMENTS ============================= */
function AppointmentsPage({ db, patch, cur, auth, branchFilter, branchScoped, t, lang }) {
  const [modal, setModal] = useState(null);
  const [filterDate, setFilterDate] = useState(todayISO());
  const scopedEmployees = branchScoped(db.employees);
  const empIds = new Set(scopedEmployees.map((e) => e.id));
  let list = db.appointments.filter((a) => a.date === filterDate && empIds.has(a.employeeId));
  if (auth.role === "barber") list = list.filter((a) => a.employeeId === auth.employeeId);
  list = list.sort((a, b) => a.time.localeCompare(b.time));

  const save = (data) => {
    const conflict = db.appointments.find((a) => a.id !== data.id && a.employeeId === data.employeeId && a.date === data.date && a.time === data.time && a.status !== "ملغى");
    if (conflict) { alert("⚠️ هذا الحلاق لديه موعد آخر في نفس الوقت."); return false; }
    const emp = db.employees.find((e) => e.id === data.employeeId);
    patch("appointments", (list) => data.id ? list.map((a) => (a.id === data.id ? { ...data, branchId: emp?.branchId } : a)) : [...list, { ...data, id: uid(), branchId: emp?.branchId }]);
    return true;
  };
  const remove = (id) => patch("appointments", (list) => list.filter((a) => a.id !== id));
  const setStatus = (id, status) => patch("appointments", (list) => list.map((a) => (a.id === id ? { ...a, status } : a)));

  return (
    <div>
      <PageHeader title={t("appointments")} action={<Btn onClick={() => setModal({})}><Plus size={15} />{t("newAppointment")}</Btn>} />
      <Card className="p-4 mb-4 flex items-center gap-3 flex-wrap">
        <Field label={t("date")}><input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} className={inputClass} style={inputStyle} /></Field>
      </Card>
      <div className="flex flex-col gap-3">
        {list.length === 0 && <Card className="p-8"><EmptyRow text={t("noData")} /></Card>}
        {list.map((a) => {
          const c = db.customers.find((x) => x.id === a.customerId);
          const e = db.employees.find((x) => x.id === a.employeeId);
          const s = db.services.find((x) => x.id === a.serviceId);
          return (
            <Card key={a.id} className="p-4 flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-4">
                <div className="text-center px-3 py-2 rounded-xl" style={{ background: COLORS.surface2 }}><div className="text-lg font-black" style={{ color: COLORS.gold, fontFamily: "Cairo" }}>{a.time}</div></div>
                <div><div className="font-bold" style={{ color: COLORS.text }}>{c?.name || "—"}</div><div className="text-xs" style={{ color: COLORS.muted }}>{s?.name} · {e?.name} · {s?.duration} · {fmtMoney(s?.price, cur)}</div></div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <select value={a.status} onChange={(ev) => setStatus(a.id, ev.target.value)} className="px-2.5 py-1.5 rounded-lg text-xs font-bold" style={inputStyle}>
                  {["في الانتظار", "مؤكد", "مكتمل", "ملغى", "لم يحضر"].map((st) => <option key={st} value={st}>{tStatus(st, lang)}</option>)}
                </select>
                <button onClick={() => setModal(a)} className="p-2 rounded-lg" style={{ background: COLORS.surface2 }}><Pencil size={14} color={COLORS.muted} /></button>
                <button onClick={() => remove(a.id)} className="p-2 rounded-lg" style={{ background: COLORS.surface2 }}><Trash2 size={14} color={COLORS.danger} /></button>
              </div>
            </Card>
          );
        })}
      </div>
      {modal && <AppointmentModal initial={modal} db={db} employees={auth.role === "barber" ? scopedEmployees.filter((e) => e.id === auth.employeeId) : scopedEmployees} t={t} lang={lang} onClose={() => setModal(null)} onSave={(d) => { if (save(d)) setModal(null); }} />}
    </div>
  );
}
function AppointmentModal({ initial, db, employees, t, lang, onClose, onSave }) {
  const [f, setF] = useState({ id: initial.id, customerId: initial.customerId || db.customers[0]?.id || "", employeeId: initial.employeeId || employees[0]?.id || "", serviceId: initial.serviceId || db.services[0]?.id || "", date: initial.date || todayISO(), time: initial.time || "10:00", status: initial.status || "مؤكد" });
  return (
    <Modal title={initial.id ? t("edit") : t("newAppointment")} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <Field label={t("customer")}><select className={inputClass} style={inputStyle} value={f.customerId} onChange={(e) => setF({ ...f, customerId: e.target.value })}>{db.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label={t("barberLabel")}><select className={inputClass} style={inputStyle} value={f.employeeId} onChange={(e) => setF({ ...f, employeeId: e.target.value })}>{employees.map((e2) => <option key={e2.id} value={e2.id}>{e2.name}</option>)}</select></Field>
        <Field label={t("service")}><select className={inputClass} style={inputStyle} value={f.serviceId} onChange={(e) => setF({ ...f, serviceId: e.target.value })}>{db.services.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name} — {s.price} · {s.duration}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("date")}><input type="date" className={inputClass} style={inputStyle} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label={t("time")}><input type="time" className={inputClass} style={inputStyle} value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></Field>
        </div>
        <Field label={t("status")}><select className={inputClass} style={inputStyle} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{["في الانتظار", "مؤكد", "مكتمل", "ملغى", "لم يحضر"].map((st) => <option key={st} value={st}>{tStatus(st, lang)}</option>)}</select></Field>
        <Btn className="mt-2" onClick={() => onSave(f)}><Check size={15} />{t("save")}</Btn>
      </div>
    </Modal>
  );
}

/* ============================= CUSTOMERS ============================= */
function CustomersPage({ db, patch, cur, t }) {
  const [modal, setModal] = useState(null);
  const [q, setQ] = useState("");
  const list = db.customers.filter((c) => c.name.includes(q) || c.phone.includes(q));
  const save = (data) => patch("customers", (list) => data.id ? list.map((c) => (c.id === data.id ? data : c)) : [...list, { ...data, id: uid(), visits: 0, totalSpent: 0, points: 0 }]);
  const remove = (id) => patch("customers", (list) => list.filter((c) => c.id !== id));

  return (
    <div>
      <PageHeader title={t("customers")} action={<Btn onClick={() => setModal({})}><Plus size={15} />{t("newCustomer")}</Btn>} />
      <Card className="p-3 mb-4 flex items-center gap-2"><Search size={16} color={COLORS.muted} /><input placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} className="bg-transparent outline-none text-sm w-full" style={{ color: COLORS.text }} /></Card>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {list.map((c) => {
          const barber = db.employees.find((e) => e.id === c.favoriteBarber);
          return (
            <Card key={c.id} className="p-4">
              <div className="flex items-start justify-between">
                <div><div className="font-bold" style={{ color: COLORS.text }}>{c.name}</div><div className="text-xs mt-0.5" style={{ color: COLORS.muted }}>{c.phone}</div></div>
                <div className="flex gap-1"><button onClick={() => setModal(c)} className="p-1.5 rounded-lg" style={{ background: COLORS.surface2 }}><Pencil size={13} color={COLORS.muted} /></button><button onClick={() => remove(c.id)} className="p-1.5 rounded-lg" style={{ background: COLORS.surface2 }}><Trash2 size={13} color={COLORS.danger} /></button></div>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3">
                <div className="p-2 rounded-lg text-center" style={{ background: COLORS.surface2 }}><div className="text-sm font-black" style={{ color: COLORS.gold }}>{c.visits}</div><div className="text-[10px]" style={{ color: COLORS.muted }}>{t("todayAppointments").split(" ")[0]}</div></div>
                <div className="p-2 rounded-lg text-center" style={{ background: COLORS.surface2 }}><div className="text-sm font-black" style={{ color: COLORS.gold }}>{fmtMoney(c.totalSpent, cur)}</div><div className="text-[10px]" style={{ color: COLORS.muted }}>{t("total")}</div></div>
                <div className="p-2 rounded-lg text-center" style={{ background: COLORS.surface2 }}><div className="text-sm font-black" style={{ color: COLORS.gold }}>{c.points || 0}</div><div className="text-[10px]" style={{ color: COLORS.muted }}>{t("points")}</div></div>
              </div>
              {barber && <div className="text-xs mt-3" style={{ color: COLORS.muted }}>{t("favoriteBarber")}: <span style={{ color: COLORS.text }}>{barber.name}</span></div>}
              {c.notes && <div className="text-xs mt-1 italic" style={{ color: COLORS.muted }}>"{c.notes}"</div>}
            </Card>
          );
        })}
        {list.length === 0 && <Card className="p-8 md:col-span-2 xl:col-span-3"><EmptyRow text={t("noData")} /></Card>}
      </div>
      {modal && <CustomerModal initial={modal} db={db} t={t} onClose={() => setModal(null)} onSave={(d) => { save(d); setModal(null); }} />}
    </div>
  );
}
function CustomerModal({ initial, db, t, onClose, onSave }) {
  const [f, setF] = useState({ id: initial.id, name: initial.name || "", phone: initial.phone || "", email: initial.email || "", notes: initial.notes || "", favoriteBarber: initial.favoriteBarber || "", visits: initial.visits, totalSpent: initial.totalSpent, points: initial.points });
  return (
    <Modal title={initial.id ? t("edit") : t("newCustomer")} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <Field label={t("name")}><input className={inputClass} style={inputStyle} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t("phone")}><input className={inputClass} style={inputStyle} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label={t("email")}><input className={inputClass} style={inputStyle} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label={t("favoriteBarber")}><select className={inputClass} style={inputStyle} value={f.favoriteBarber} onChange={(e) => setF({ ...f, favoriteBarber: e.target.value })}><option value="">—</option>{db.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></Field>
        <Field label={t("notes")}><textarea className={inputClass} style={inputStyle} rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <Btn className="mt-1" onClick={() => onSave(f)} disabled={!f.name || !f.phone}><Check size={15} />{t("save")}</Btn>
      </div>
    </Modal>
  );
}

/* ============================= EMPLOYEES ============================= */
function EmployeesPage({ db, patch, cur, auth, branchScoped, t }) {
  const [modal, setModal] = useState(null);
  const list = branchScoped(db.employees);
  const save = (data) => patch("employees", (list) => data.id ? list.map((e) => (e.id === data.id ? data : e)) : [...list, { ...data, id: uid() }]);
  const remove = (id) => patch("employees", (list) => list.filter((e) => e.id !== id));
  const toggleStatus = (id) => patch("employees", (list) => list.map((e) => e.id === id ? { ...e, status: e.status === "حاضر" ? "غائب" : "حاضر" } : e));

  return (
    <div>
      <PageHeader title={t("employees")} action={<Btn onClick={() => setModal({})}><Plus size={15} />{t("newEmployee")}</Btn>} />
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {list.map((e) => {
          const revenue = db.sales.filter((s) => s.employeeId === e.id).reduce((a, s) => a + s.total, 0);
          const commission = revenue * (e.commissionRate / 100);
          const branch = db.branches.find((b) => b.id === e.branchId);
          return (
            <Card key={e.id} className="p-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  {e.photo ? <img src={e.photo} alt={e.name} className="w-11 h-11 rounded-full object-cover" /> : <div className="w-11 h-11 rounded-full flex items-center justify-center font-black" style={{ background: COLORS.surface2, color: COLORS.gold }}>{(e.name || "?").charAt(0)}</div>}
                  <div><div className="font-bold" style={{ color: COLORS.text }}>{e.name}</div><div className="text-xs mt-0.5" style={{ color: COLORS.muted }}>{e.role} · {e.phone}</div></div>
                </div>
                <div className="flex gap-1"><button onClick={() => setModal(e)} className="p-1.5 rounded-lg" style={{ background: COLORS.surface2 }}><Pencil size={13} color={COLORS.muted} /></button><button onClick={() => remove(e.id)} className="p-1.5 rounded-lg" style={{ background: COLORS.surface2 }}><Trash2 size={13} color={COLORS.danger} /></button></div>
              </div>
              <div className="flex items-center gap-2 mt-3"><button onClick={() => toggleStatus(e.id)}><StatusPill status={e.status === "حاضر" ? "مؤكد" : "ملغى"} lang="ar" /></button>{branch && <Pill>{branch.name}</Pill>}</div>
              <div className="grid grid-cols-2 gap-2 mt-3">
                <div className="p-2 rounded-lg text-center" style={{ background: COLORS.surface2 }}><div className="text-sm font-black" style={{ color: COLORS.gold }}>{fmtMoney(revenue, cur)}</div><div className="text-[10px]" style={{ color: COLORS.muted }}>{t("todaySales").split(" ")[0]}</div></div>
                <div className="p-2 rounded-lg text-center" style={{ background: COLORS.surface2 }}><div className="text-sm font-black" style={{ color: COLORS.gold }}>{fmtMoney(commission, cur)}</div><div className="text-[10px]" style={{ color: COLORS.muted }}>{t("commission")} ({e.commissionRate}%)</div></div>
              </div>
            </Card>
          );
        })}
      </div>
      {modal && <EmployeeModal initial={modal} db={db} t={t} onClose={() => setModal(null)} onSave={(d) => { save(d); setModal(null); }} />}
    </div>
  );
}
function EmployeeModal({ initial, db, t, onClose, onSave }) {
  const [f, setF] = useState({ id: initial.id, name: initial.name || "", role: initial.role || "حلاق", phone: initial.phone || "", commissionRate: initial.commissionRate ?? 30, startDate: initial.startDate || todayISO(), status: initial.status || "حاضر", branchId: initial.branchId || db.branches[0]?.id, photo: initial.photo || null });
  const onPhoto = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setF((prev) => ({ ...prev, photo: reader.result }));
    reader.readAsDataURL(file);
  };
  return (
    <Modal title={initial.id ? t("edit") : t("newEmployee")} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          {f.photo ? <img src={f.photo} alt="" className="w-14 h-14 rounded-full object-cover" /> : <div className="w-14 h-14 rounded-full flex items-center justify-center font-black text-lg" style={{ background: COLORS.surface2, color: COLORS.gold }}>{(f.name || "?").charAt(0)}</div>}
          <label className="text-xs font-bold px-3 py-2 rounded-lg cursor-pointer" style={{ background: COLORS.surface2, color: COLORS.text }}>
            {t("uploadPhoto")}
            <input type="file" accept="image/*" className="hidden" onChange={onPhoto} />
          </label>
        </div>
        <Field label={t("name")}><input className={inputClass} style={inputStyle} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t("role")}><input className={inputClass} style={inputStyle} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} /></Field>
        <Field label={t("phone")}><input className={inputClass} style={inputStyle} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label={t("branch")}><select className={inputClass} style={inputStyle} value={f.branchId} onChange={(e) => setF({ ...f, branchId: e.target.value })}>{db.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("commission")}><input type="number" className={inputClass} style={inputStyle} value={f.commissionRate} onChange={(e) => setF({ ...f, commissionRate: Number(e.target.value) })} /></Field>
          <Field label={t("date")}><input type="date" className={inputClass} style={inputStyle} value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></Field>
        </div>
        <Btn className="mt-1" onClick={() => onSave(f)} disabled={!f.name}><Check size={15} />{t("save")}</Btn>
      </div>
    </Modal>
  );
}

/* ============================= SERVICES ============================= */
function ServicesPage({ db, patch, cur, t }) {
  const [modal, setModal] = useState(null);
  const save = (data) => patch("services", (list) => data.id ? list.map((s) => (s.id === data.id ? data : s)) : [...list, { ...data, id: uid() }]);
  const remove = (id) => patch("services", (list) => list.filter((s) => s.id !== id));
  return (
    <div>
      <PageHeader title={t("services")} action={<Btn onClick={() => setModal({})}><Plus size={15} />{t("newService")}</Btn>} />
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {db.services.map((s) => (
          <Card key={s.id} className="p-4">
            <div className="flex items-start justify-between">
              <div><div className="font-bold" style={{ color: COLORS.text }}>{s.name}</div><div className="text-xs mt-0.5" style={{ color: COLORS.muted }}>{s.duration} · {s.commission}%</div></div>
              <Pill tone={s.active ? "success" : "danger"}>{s.active ? "✓" : "✕"}</Pill>
            </div>
            <div className="mt-3 text-xl font-black" style={{ color: COLORS.gold, fontFamily: "Cairo" }}>{fmtMoney(s.price, cur)}</div>
            <div className="flex gap-2 mt-3"><Btn variant="ghost" className="!py-1.5 !px-3 !text-xs flex-1" onClick={() => setModal(s)}><Pencil size={12} />{t("edit")}</Btn><button onClick={() => remove(s.id)} className="p-2 rounded-lg" style={{ background: COLORS.surface2 }}><Trash2 size={13} color={COLORS.danger} /></button></div>
          </Card>
        ))}
      </div>
      {modal && <ServiceModal initial={modal} t={t} onClose={() => setModal(null)} onSave={(d) => { save(d); setModal(null); }} />}
    </div>
  );
}
function ServiceModal({ initial, t, onClose, onSave }) {
  const [f, setF] = useState({ id: initial.id, name: initial.name || "", price: initial.price ?? 50, duration: initial.duration ?? 30, commission: initial.commission ?? 30, active: initial.active ?? true });
  return (
    <Modal title={initial.id ? t("edit") : t("newService")} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <Field label={t("name")}><input className={inputClass} style={inputStyle} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("price")}><input type="number" className={inputClass} style={inputStyle} value={f.price} onChange={(e) => setF({ ...f, price: Number(e.target.value) })} /></Field>
          <Field label={t("duration")}><input type="number" className={inputClass} style={inputStyle} value={f.duration} onChange={(e) => setF({ ...f, duration: Number(e.target.value) })} /></Field>
        </div>
        <Field label={t("commission")}><input type="number" className={inputClass} style={inputStyle} value={f.commission} onChange={(e) => setF({ ...f, commission: Number(e.target.value) })} /></Field>
        <label className="flex items-center gap-2 text-sm font-bold" style={{ color: COLORS.text }}><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> {t("edit")}</label>
        <Btn className="mt-1" onClick={() => onSave(f)} disabled={!f.name}><Check size={15} />{t("save")}</Btn>
      </div>
    </Modal>
  );
}

/* ============================= PRODUCTS ============================= */
function ProductsPage({ db, patch, cur, auth, branchScoped, t }) {
  const [modal, setModal] = useState(null);
  const list = branchScoped(db.products);
  const save = (data) => patch("products", (list) => data.id ? list.map((p) => (p.id === data.id ? data : p)) : [...list, { ...data, id: uid() }]);
  const remove = (id) => patch("products", (list) => list.filter((p) => p.id !== id));
  return (
    <div>
      <PageHeader title={t("products")} action={<Btn onClick={() => setModal({})}><Plus size={15} />{t("newProduct")}</Btn>} />
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr style={{ borderBottom: `1px solid ${COLORS.border}` }}>{[t("product"), t("category"), t("buyPrice"), t("sellPrice"), t("qty"), "", "", ""].map((h, i) => <th key={i} className="text-right p-3 font-bold" style={{ color: COLORS.muted }}>{h}</th>)}</tr></thead>
          <tbody>
            {list.map((p) => {
              const low = p.qty <= p.minQty;
              return (
                <tr key={p.id} style={{ borderBottom: `1px solid ${COLORS.border}` }}>
                  <td className="p-3 font-bold" style={{ color: COLORS.text }}>{p.name}</td>
                  <td className="p-3" style={{ color: COLORS.muted }}>{p.category}</td>
                  <td className="p-3" style={{ color: COLORS.muted }}>{fmtMoney(p.buyPrice, cur)}</td>
                  <td className="p-3 font-bold" style={{ color: COLORS.gold }}>{fmtMoney(p.sellPrice, cur)}</td>
                  <td className="p-3"><Pill tone={low ? "danger" : "muted"}>{p.qty} {low && "⚠"}</Pill></td>
                  <td className="p-2"><button onClick={() => setModal(p)} className="p-1.5 rounded-lg" style={{ background: COLORS.surface2 }}><Pencil size={13} color={COLORS.muted} /></button></td>
                  <td className="p-2"><button onClick={() => remove(p.id)} className="p-1.5 rounded-lg" style={{ background: COLORS.surface2 }}><Trash2 size={13} color={COLORS.danger} /></button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {list.length === 0 && <EmptyRow text={t("noData")} />}
      </Card>
      {modal && <ProductModal initial={modal} db={db} t={t} onClose={() => setModal(null)} onSave={(d) => { save(d); setModal(null); }} />}
    </div>
  );
}
function ProductModal({ initial, db, t, onClose, onSave }) {
  const [f, setF] = useState({ id: initial.id, name: initial.name || "", category: initial.category || "", buyPrice: initial.buyPrice ?? 0, sellPrice: initial.sellPrice ?? 0, qty: initial.qty ?? 0, minQty: initial.minQty ?? 5, supplier: initial.supplier || "", branchId: initial.branchId || db.branches[0]?.id });
  return (
    <Modal title={initial.id ? t("edit") : t("newProduct")} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <Field label={t("name")}><input className={inputClass} style={inputStyle} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t("category")}><input className={inputClass} style={inputStyle} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></Field>
        <Field label={t("branch")}><select className={inputClass} style={inputStyle} value={f.branchId} onChange={(e) => setF({ ...f, branchId: e.target.value })}>{db.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("buyPrice")}><input type="number" className={inputClass} style={inputStyle} value={f.buyPrice} onChange={(e) => setF({ ...f, buyPrice: Number(e.target.value) })} /></Field>
          <Field label={t("sellPrice")}><input type="number" className={inputClass} style={inputStyle} value={f.sellPrice} onChange={(e) => setF({ ...f, sellPrice: Number(e.target.value) })} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("qty")}><input type="number" className={inputClass} style={inputStyle} value={f.qty} onChange={(e) => setF({ ...f, qty: Number(e.target.value) })} /></Field>
          <Field label={t("minQty")}><input type="number" className={inputClass} style={inputStyle} value={f.minQty} onChange={(e) => setF({ ...f, minQty: Number(e.target.value) })} /></Field>
        </div>
        <Field label={t("supplier")}><input className={inputClass} style={inputStyle} value={f.supplier} onChange={(e) => setF({ ...f, supplier: e.target.value })} /></Field>
        <Btn className="mt-1" onClick={() => onSave(f)} disabled={!f.name}><Check size={15} />{t("save")}</Btn>
      </div>
    </Modal>
  );
}

/* ============================= POS ============================= */
function PosPage({ db, patch, cur, auth, t }) {
  const myEmployeeId = auth.role === "barber" ? auth.employeeId : (db.employees[0]?.id || "");
  const [customerId, setCustomerId] = useState(db.customers[0]?.id || "");
  const [employeeId, setEmployeeId] = useState(myEmployeeId);
  const [cart, setCart] = useState([]);
  const [discount, setDiscount] = useState(0);
  const [payment, setPayment] = useState("نقدًا");
  const [receipt, setReceipt] = useState(null);

  const addService = (s) => setCart((c) => [...c, { key: uid(), type: "service", refId: s.id, name: s.name, price: s.price, qty: 1 }]);
  const addProduct = (p) => {
    const existing = cart.find((i) => i.type === "product" && i.refId === p.id);
    if (existing) setCart((c) => c.map((i) => (i.key === existing.key ? { ...i, qty: i.qty + 1 } : i)));
    else setCart((c) => [...c, { key: uid(), type: "product", refId: p.id, name: p.name, price: p.sellPrice, qty: 1 }]);
  };
  const removeItem = (key) => setCart((c) => c.filter((i) => i.key !== key));
  const subtotal = cart.reduce((a, i) => a + i.price * i.qty, 0);
  const total = Math.max(0, subtotal - Number(discount || 0));

  const checkout = () => {
    if (cart.length === 0) return;
    for (const item of cart) {
      if (item.type === "product") {
        const p = db.products.find((x) => x.id === item.refId);
        if (p && p.qty < item.qty) { alert(`الكمية غير كافية من "${p.name}". المتوفر: ${p.qty}`); return; }
      }
    }
    const emp = db.employees.find((e) => e.id === employeeId);
    const sale = { id: uid(), date: todayISO(), customerId, employeeId, branchId: emp?.branchId, items: cart.map(({ key, ...rest }) => rest), discount: Number(discount || 0), payment, total };
    patch("sales", (list) => [...list, sale]);
    patch("products", (list) => list.map((p) => { const item = cart.find((i) => i.type === "product" && i.refId === p.id); return item ? { ...p, qty: p.qty - item.qty } : p; }));
    patch("customers", (list) => list.map((c) => c.id === customerId ? { ...c, visits: c.visits + 1, totalSpent: c.totalSpent + total, points: (c.points || 0) + 10 + Math.floor(total / 10), lastVisit: todayISO() } : c));
    setReceipt(sale); setCart([]); setDiscount(0);
  };

  const employees = auth.role === "barber" ? db.employees.filter((e) => e.id === auth.employeeId) : db.employees;

  return (
    <div>
      <PageHeader title={t("pos")} />
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 flex flex-col gap-4">
          <Card className="p-4"><div className="font-black mb-3" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("services")}</div>
            <div className="grid sm:grid-cols-2 gap-2">{db.services.filter((s) => s.active).map((s) => (
              <button key={s.id} onClick={() => addService(s)} className="p-3 rounded-xl text-right flex items-center justify-between" style={{ background: COLORS.surface2 }}>
                <span className="text-sm font-bold" style={{ color: COLORS.text }}>{s.name}</span><span className="text-xs font-black" style={{ color: COLORS.gold }}>{fmtMoney(s.price, cur)}</span>
              </button>
            ))}</div>
          </Card>
          <Card className="p-4"><div className="font-black mb-3" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("products")}</div>
            <div className="grid sm:grid-cols-2 gap-2">{db.products.map((p) => (
              <button key={p.id} disabled={p.qty <= 0} onClick={() => addProduct(p)} className="p-3 rounded-xl text-right flex items-center justify-between disabled:opacity-40" style={{ background: COLORS.surface2 }}>
                <span className="text-sm font-bold" style={{ color: COLORS.text }}>{p.name}</span><span className="text-xs font-black" style={{ color: COLORS.gold }}>{fmtMoney(p.sellPrice, cur)}</span>
              </button>
            ))}</div>
          </Card>
        </div>
        <Card className="p-4 h-fit lg:sticky lg:top-4">
          <div className="font-black mb-3" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("newSale")}</div>
          <Field label={t("customer")}><select className={inputClass} style={inputStyle} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>{db.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <div className="h-2" />
          <Field label={t("barberLabel")}><select className={inputClass} style={inputStyle} value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} disabled={auth.role === "barber"}>{employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></Field>
          <div className="my-3 flex flex-col gap-2 max-h-56 overflow-y-auto">
            {cart.length === 0 && <div className="text-xs text-center py-4" style={{ color: COLORS.muted }}>—</div>}
            {cart.map((i) => (
              <div key={i.key} className="flex items-center justify-between text-sm p-2 rounded-lg" style={{ background: COLORS.surface2 }}>
                <span style={{ color: COLORS.text }}>{i.name} {i.qty > 1 && `×${i.qty}`}</span>
                <div className="flex items-center gap-2"><span className="font-bold" style={{ color: COLORS.gold }}>{fmtMoney(i.price * i.qty, cur)}</span><button onClick={() => removeItem(i.key)}><X size={13} color={COLORS.danger} /></button></div>
              </div>
            ))}
          </div>
          <Field label={t("discount")}><input type="number" className={inputClass} style={inputStyle} value={discount} onChange={(e) => setDiscount(e.target.value)} /></Field>
          <div className="h-2" />
          <Field label={t("paymentMethod")}><select className={inputClass} style={inputStyle} value={payment} onChange={(e) => setPayment(e.target.value)}>{["نقدًا", "بطاقة", "تحويل", "أخرى"].map((p) => <option key={p}>{p}</option>)}</select></Field>
          <div className="flex items-center justify-between mt-4 pt-3" style={{ borderTop: `1px solid ${COLORS.border}` }}><span className="font-black" style={{ color: COLORS.text }}>{t("total")}</span><span className="text-xl font-black" style={{ color: COLORS.gold, fontFamily: "Cairo" }}>{fmtMoney(total, cur)}</span></div>
          <Btn className="w-full mt-3" onClick={checkout} disabled={cart.length === 0}><Receipt size={15} />{t("checkout")}</Btn>
        </Card>
      </div>
      {receipt && <ReceiptModal sale={receipt} db={db} cur={cur} t={t} onClose={() => setReceipt(null)} />}
    </div>
  );
}
function ReceiptModal({ sale, db, cur, t, onClose }) {
  const c = db.customers.find((x) => x.id === sale.customerId);
  const e = db.employees.find((x) => x.id === sale.employeeId);
  return (
    <Modal title={t("checkout")} onClose={onClose}>
      <div className="text-center mb-4 flex flex-col items-center">
        <BrandMark size={40} className="mb-1" />
        <BrandWordmark size={20} />
        <div className="text-xs mt-1" style={{ color: COLORS.muted }}>#{sale.id.toUpperCase()}</div><div className="text-xs" style={{ color: COLORS.muted }}>{sale.date}</div>
      </div>
      <div className="text-sm mb-3" style={{ color: COLORS.text }}>{t("customer")}: <b>{c?.name}</b> · {t("barberLabel")}: <b>{e?.name}</b></div>
      <div className="flex flex-col gap-1.5 mb-3">{sale.items.map((i, idx) => (<div key={idx} className="flex justify-between text-sm" style={{ color: COLORS.text }}><span>{i.name} {i.qty > 1 && `×${i.qty}`}</span><span>{fmtMoney(i.price * i.qty, cur)}</span></div>))}</div>
      <div style={{ borderTop: `1px dashed ${COLORS.border}` }} className="pt-3 flex flex-col gap-1 text-sm">
        {sale.discount > 0 && <div className="flex justify-between" style={{ color: COLORS.danger }}><span>{t("discount")}</span><span>-{fmtMoney(sale.discount, cur)}</span></div>}
        <div className="flex justify-between" style={{ color: COLORS.muted }}><span>{t("paymentMethod")}</span><span>{sale.payment}</span></div>
        <div className="flex justify-between text-lg font-black mt-1" style={{ color: COLORS.gold }}><span>{t("total")}</span><span>{fmtMoney(sale.total, cur)}</span></div>
      </div>
      <Btn className="w-full mt-4" onClick={() => window.print()}><Printer size={15} />{t("exportPdf")}</Btn>
      <Btn variant="ghost" className="w-full mt-2" onClick={onClose}><Check size={15} />{t("close")}</Btn>
    </Modal>
  );
}

/* ============================= EXPENSES ============================= */
function ExpensesPage({ db, patch, cur, auth, branchScoped, t }) {
  const [modal, setModal] = useState(null);
  const list = branchScoped(db.expenses);
  const save = (data) => patch("expenses", (list) => data.id ? list.map((e) => (e.id === data.id ? data : e)) : [...list, { ...data, id: uid() }]);
  const remove = (id) => patch("expenses", (list) => list.filter((e) => e.id !== id));
  const total = list.reduce((a, e) => a + e.amount, 0);
  return (
    <div>
      <PageHeader title={t("expenses")} action={<Btn onClick={() => setModal({})}><Plus size={15} />{t("newExpense")}</Btn>} />
      <Card className="p-4 mb-4"><div className="text-xs font-bold" style={{ color: COLORS.muted }}>{t("totalExpenses")}</div><div className="text-2xl font-black" style={{ color: COLORS.danger, fontFamily: "Cairo" }}>{fmtMoney(total, cur)}</div></Card>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr style={{ borderBottom: `1px solid ${COLORS.border}` }}>{[t("date"), t("category"), t("price"), t("notes"), "", ""].map((h, i) => <th key={i} className="text-right p-3 font-bold" style={{ color: COLORS.muted }}>{h}</th>)}</tr></thead>
          <tbody>{list.map((e) => (
            <tr key={e.id} style={{ borderBottom: `1px solid ${COLORS.border}` }}>
              <td className="p-3" style={{ color: COLORS.muted }}>{e.date}</td>
              <td className="p-3 font-bold" style={{ color: COLORS.text }}>{e.category}</td>
              <td className="p-3 font-bold" style={{ color: COLORS.danger }}>{fmtMoney(e.amount, cur)}</td>
              <td className="p-3" style={{ color: COLORS.muted }}>{e.notes}</td>
              <td className="p-2"><button onClick={() => setModal(e)} className="p-1.5 rounded-lg" style={{ background: COLORS.surface2 }}><Pencil size={13} color={COLORS.muted} /></button></td>
              <td className="p-2"><button onClick={() => remove(e.id)} className="p-1.5 rounded-lg" style={{ background: COLORS.surface2 }}><Trash2 size={13} color={COLORS.danger} /></button></td>
            </tr>
          ))}</tbody>
        </table>
        {list.length === 0 && <EmptyRow text={t("noData")} />}
      </Card>
      {modal && <ExpenseModal initial={modal} db={db} t={t} onClose={() => setModal(null)} onSave={(d) => { save(d); setModal(null); }} />}
    </div>
  );
}
function ExpenseModal({ initial, db, t, onClose, onSave }) {
  const [f, setF] = useState({ id: initial.id, date: initial.date || todayISO(), category: initial.category || "إيجار", amount: initial.amount ?? 0, notes: initial.notes || "", branchId: initial.branchId || db.branches[0]?.id });
  const categories = ["إيجار", "كهرباء", "ماء", "إنترنت", "رواتب", "شراء منتجات", "صيانة", "تسويق", "أخرى"];
  return (
    <Modal title={initial.id ? t("edit") : t("newExpense")} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <Field label={t("category")}><select className={inputClass} style={inputStyle} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{categories.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label={t("branch")}><select className={inputClass} style={inputStyle} value={f.branchId} onChange={(e) => setF({ ...f, branchId: e.target.value })}>{db.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("price")}><input type="number" className={inputClass} style={inputStyle} value={f.amount} onChange={(e) => setF({ ...f, amount: Number(e.target.value) })} /></Field>
          <Field label={t("date")}><input type="date" className={inputClass} style={inputStyle} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        </div>
        <Field label={t("notes")}><input className={inputClass} style={inputStyle} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <Btn className="mt-1" onClick={() => onSave(f)}><Check size={15} />{t("save")}</Btn>
      </div>
    </Modal>
  );
}

/* ============================= REPORTS ============================= */
function ReportsPage({ db, cur, branchScoped, t, lang, shopName }) {
  const [from, setFrom] = useState(todayISO());
  const [to, setTo] = useState(todayISO());
  const empIds = new Set(branchScoped(db.employees).map((e) => e.id));
  const inRange = (d) => d >= from && d <= to;
  const sales = db.sales.filter((s) => inRange(s.date) && empIds.has(s.employeeId));
  const expenses = branchScoped(db.expenses).filter((e) => inRange(e.date));
  const revenue = sales.reduce((a, s) => a + s.total, 0);
  const expTotal = expenses.reduce((a, e) => a + e.amount, 0);
  const commissions = sales.reduce((a, s) => { const emp = db.employees.find((e) => e.id === s.employeeId); return a + (emp ? s.total * (emp.commissionRate / 100) : 0); }, 0);
  const profit = revenue - expTotal - commissions;
  const byPayment = {};
  sales.forEach((s) => { byPayment[s.payment] = (byPayment[s.payment] || 0) + s.total; });
  const byEmployee = [...empIds].map((id) => { const e = db.employees.find((x) => x.id === id); return { name: e?.name, revenue: sales.filter((s) => s.employeeId === id).reduce((a, s) => a + s.total, 0) }; }).sort((a, b) => b.revenue - a.revenue);

  const exportExcel = () => {
    const wb = XLSX.utils.book_new();
    const salesRows = sales.map((s) => ({ Date: s.date, Customer: db.customers.find((c) => c.id === s.customerId)?.name, Barber: db.employees.find((e) => e.id === s.employeeId)?.name, Items: s.items.map((i) => `${i.name} x${i.qty}`).join(", "), Discount: s.discount, Payment: s.payment, Total: s.total }));
    const expRows = expenses.map((e) => ({ Date: e.date, Category: e.category, Amount: e.amount, Notes: e.notes }));
    wb.SheetNames.push("Sales"); wb.Sheets["Sales"] = XLSX.utils.json_to_sheet(salesRows);
    wb.SheetNames.push("Expenses"); wb.Sheets["Expenses"] = XLSX.utils.json_to_sheet(expRows);
    wb.SheetNames.push("Summary"); wb.Sheets["Summary"] = XLSX.utils.json_to_sheet([{ Revenue: revenue, Expenses: expTotal, Commissions: commissions, NetProfit: profit, From: from, To: to }]);
    XLSX.writeFile(wb, `barberpro-report-${from}-to-${to}.xlsx`);
  };

  return (
    <div>
      <PageHeader title={t("reports")} action={
        <div className="flex gap-2 flex-wrap"><Btn variant="ghost" onClick={exportExcel}><FileSpreadsheet size={15} />{t("exportExcel")}</Btn><Btn variant="ghost" onClick={() => window.print()}><Printer size={15} />{t("exportPdf")}</Btn></div>
      } />
      <Card className="p-4 mb-4 flex items-center gap-3 flex-wrap">
        <Field label={t("date")}><input type="date" className={inputClass} style={inputStyle} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="—"><input type="date" className={inputClass} style={inputStyle} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      </Card>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
        <StatCard icon={DollarSign} label={t("todaySales")} value={fmtMoney(revenue, cur)} />
        <StatCard icon={Wallet} label={t("totalExpenses")} value={fmtMoney(expTotal, cur)} tone="danger" />
        <StatCard icon={Users} label={t("commission")} value={fmtMoney(commissions, cur)} />
        <StatCard icon={TrendingUp} label={t("netProfit")} value={fmtMoney(profit, cur)} tone="success" />
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <Card className="p-5"><div className="font-black mb-3" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("employees")}</div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={byEmployee}><CartesianGrid stroke={COLORS.border} strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" stroke={COLORS.muted} fontSize={11} tickLine={false} axisLine={false} /><YAxis stroke={COLORS.muted} fontSize={11} tickLine={false} axisLine={false} /><Tooltip contentStyle={{ background: COLORS.surface2, border: `1px solid ${COLORS.border}`, borderRadius: 12, color: COLORS.text }} /><Bar dataKey="revenue" fill={COLORS.gold} radius={[6, 6, 0, 0]} /></BarChart>
          </ResponsiveContainer>
        </Card>
        <Card className="p-5"><div className="font-black mb-3" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("paymentMethod")}</div>
          <div className="flex flex-col gap-2 mt-2">{Object.entries(byPayment).length === 0 && <EmptyRow text={t("noData")} />}{Object.entries(byPayment).map(([method, amt]) => (<div key={method} className="flex items-center justify-between p-3 rounded-xl" style={{ background: COLORS.surface2 }}><span className="text-sm font-bold" style={{ color: COLORS.text }}>{method}</span><span className="font-black" style={{ color: COLORS.gold }}>{fmtMoney(amt, cur)}</span></div>))}</div>
        </Card>
      </div>
    </div>
  );
}

/* ============================= INCOME (DAILY & MONTHLY PER EMPLOYEE) ============================= */
/* ============================= MY PROFILE (PERSONAL PAGE FOR EACH BARBER) ============================= */
function MyProfilePage({ db, patch, auth, cur, t }) {
  const emp = db.employees.find((e) => e.id === auth.employeeId);
  const today = todayISO();
  const monthPrefix = today.slice(0, 7);
  const branch = emp ? db.branches.find((b) => b.id === emp.branchId) : null;

  const onPhoto = (file) => {
    if (!file || !emp) return;
    const reader = new FileReader();
    reader.onload = () => patch("employees", (list) => list.map((e) => e.id === emp.id ? { ...e, photo: reader.result } : e));
    reader.readAsDataURL(file);
  };

  if (!emp) {
    return (
      <div>
        <PageHeader title={t("profile")} />
        <Card className="p-8"><EmptyRow text={t("noData")} /></Card>
      </div>
    );
  }

  const mySales = db.sales.filter((s) => s.employeeId === emp.id);
  const daySales = mySales.filter((s) => s.date === today);
  const monthSales = mySales.filter((s) => s.date.startsWith(monthPrefix));
  const dayRevenue = daySales.reduce((a, s) => a + s.total, 0);
  const monthRevenue = monthSales.reduce((a, s) => a + s.total, 0);
  const dayCommission = dayRevenue * (emp.commissionRate / 100);
  const monthCommission = monthRevenue * (emp.commissionRate / 100);

  const myAppointments = db.appointments.filter((a) => a.employeeId === emp.id);
  const dayAppts = myAppointments.filter((a) => a.date === today).length;
  const monthAppts = myAppointments.filter((a) => a.date.startsWith(monthPrefix)).length;

  return (
    <div>
      <PageHeader title={t("profile")} />

      <Card className="p-5 mb-4 flex items-center gap-4 flex-wrap">
        {emp.photo ? (
          <img src={emp.photo} alt={emp.name} className="w-20 h-20 rounded-full object-cover" style={{ border: `2px solid ${COLORS.gold}` }} />
        ) : (
          <div className="w-20 h-20 rounded-full flex items-center justify-center font-black text-2xl" style={{ background: COLORS.surface2, color: COLORS.gold, border: `2px solid ${COLORS.gold}` }}>{(emp.name || "?").charAt(0)}</div>
        )}
        <div className="flex-1 min-w-[160px]">
          <div className="text-lg font-black" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{emp.name}</div>
          <div className="text-sm mt-0.5" style={{ color: COLORS.muted }}>{emp.role}</div>
          <div className="flex items-center gap-2 mt-2">
            <StatusPill status={emp.status === "حاضر" ? "مؤكد" : "ملغى"} lang="ar" />
            {branch && <Pill>{branch.name}</Pill>}
          </div>
        </div>
        <label className="text-xs font-bold px-3 py-2 rounded-lg cursor-pointer shrink-0" style={{ background: COLORS.surface2, color: COLORS.text }}>
          {emp.photo ? t("changePhoto") : t("uploadPhoto")}
          <input type="file" accept="image/*" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
        </label>
      </Card>

      <Card className="p-5 mb-4">
        <div className="font-black mb-3" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("generalInfo")}</div>
        <div className="grid sm:grid-cols-2 gap-3 text-sm">
          <div className="flex justify-between p-3 rounded-xl" style={{ background: COLORS.surface2 }}><span style={{ color: COLORS.muted }}>{t("jobTitle")}</span><span className="font-bold" style={{ color: COLORS.text }}>{emp.role}</span></div>
          <div className="flex justify-between p-3 rounded-xl" style={{ background: COLORS.surface2 }}><span style={{ color: COLORS.muted }}>{t("phone")}</span><span className="font-bold" style={{ color: COLORS.text }}>{emp.phone}</span></div>
          <div className="flex justify-between p-3 rounded-xl" style={{ background: COLORS.surface2 }}><span style={{ color: COLORS.muted }}>{t("memberSince")}</span><span className="font-bold" style={{ color: COLORS.text }}>{emp.startDate}</span></div>
          <div className="flex justify-between p-3 rounded-xl" style={{ background: COLORS.surface2 }}><span style={{ color: COLORS.muted }}>{t("commission")}</span><span className="font-bold" style={{ color: COLORS.gold }}>{emp.commissionRate}%</span></div>
        </div>
      </Card>

      <div className="font-black mb-3" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("myIncome")}</div>
      <div className="grid md:grid-cols-2 gap-4">
        <Card className="p-5">
          <div className="text-xs font-bold mb-3" style={{ color: COLORS.muted }}>{t("today")}</div>
          <div className="flex items-center justify-between mb-2"><span className="text-sm" style={{ color: COLORS.text }}>{t("todaySales")}</span><span className="font-black" style={{ color: COLORS.gold }}>{fmtMoney(dayRevenue, cur)}</span></div>
          <div className="flex items-center justify-between mb-2"><span className="text-sm" style={{ color: COLORS.text }}>{t("commission")}</span><span className="font-black" style={{ color: COLORS.success }}>{fmtMoney(dayCommission, cur)}</span></div>
          <div className="flex items-center justify-between pt-2" style={{ borderTop: `1px solid ${COLORS.border}` }}><span className="text-sm font-bold" style={{ color: COLORS.text }}>{t("appointmentsCount")}</span><span className="font-black" style={{ color: COLORS.text }}>{dayAppts}</span></div>
        </Card>
        <Card className="p-5">
          <div className="text-xs font-bold mb-3" style={{ color: COLORS.muted }}>{t("thisMonth")}</div>
          <div className="flex items-center justify-between mb-2"><span className="text-sm" style={{ color: COLORS.text }}>{t("todaySales")}</span><span className="font-black" style={{ color: COLORS.gold }}>{fmtMoney(monthRevenue, cur)}</span></div>
          <div className="flex items-center justify-between mb-2"><span className="text-sm" style={{ color: COLORS.text }}>{t("commission")}</span><span className="font-black" style={{ color: COLORS.success }}>{fmtMoney(monthCommission, cur)}</span></div>
          <div className="flex items-center justify-between pt-2" style={{ borderTop: `1px solid ${COLORS.border}` }}><span className="text-sm font-bold" style={{ color: COLORS.text }}>{t("appointmentsCount")}</span><span className="font-black" style={{ color: COLORS.text }}>{monthAppts}</span></div>
        </Card>
      </div>
    </div>
  );
}

/* ============================= INCOME (DAILY & MONTHLY PER EMPLOYEE) ============================= */
function IncomePage({ db, cur, branchScoped, t }) {
  const today = todayISO();
  const monthPrefix = today.slice(0, 7);
  const employees = branchScoped(db.employees);
  const empIds = new Set(employees.map((e) => e.id));
  const sales = db.sales.filter((s) => empIds.has(s.employeeId));
  const expenses = branchScoped(db.expenses);

  const rows = employees.map((emp) => {
    const empSales = sales.filter((s) => s.employeeId === emp.id);
    const daySales = empSales.filter((s) => s.date === today);
    const monthSales = empSales.filter((s) => s.date.startsWith(monthPrefix));
    const dayRevenue = daySales.reduce((a, s) => a + s.total, 0);
    const monthRevenue = monthSales.reduce((a, s) => a + s.total, 0);
    return {
      name: emp.name, dayRevenue, dayCommission: dayRevenue * (emp.commissionRate / 100),
      monthRevenue, monthCommission: monthRevenue * (emp.commissionRate / 100),
      monthVisits: monthSales.length,
    };
  }).sort((a, b) => b.monthRevenue - a.monthRevenue);

  const dayTotalRevenue = sales.filter((s) => s.date === today).reduce((a, s) => a + s.total, 0);
  const dayTotalExpenses = expenses.filter((e) => e.date === today).reduce((a, e) => a + e.amount, 0);
  const monthTotalRevenue = sales.filter((s) => s.date.startsWith(monthPrefix)).reduce((a, s) => a + s.total, 0);
  const monthTotalExpenses = expenses.filter((e) => e.date.startsWith(monthPrefix)).reduce((a, e) => a + e.amount, 0);

  return (
    <div>
      <PageHeader title={t("income")} />
      <div className="grid md:grid-cols-2 gap-4 mb-6">
        <Card className="p-5">
          <div className="text-xs font-bold mb-3" style={{ color: COLORS.muted }}>{t("today")}</div>
          <div className="flex items-center justify-between mb-2"><span className="text-sm" style={{ color: COLORS.text }}>{t("todaySales")}</span><span className="font-black" style={{ color: COLORS.gold }}>{fmtMoney(dayTotalRevenue, cur)}</span></div>
          <div className="flex items-center justify-between mb-2"><span className="text-sm" style={{ color: COLORS.text }}>{t("totalExpenses")}</span><span className="font-black" style={{ color: COLORS.danger }}>{fmtMoney(dayTotalExpenses, cur)}</span></div>
          <div className="flex items-center justify-between pt-2" style={{ borderTop: `1px solid ${COLORS.border}` }}><span className="text-sm font-bold" style={{ color: COLORS.text }}>{t("netProfit")}</span><span className="text-lg font-black" style={{ color: COLORS.success }}>{fmtMoney(dayTotalRevenue - dayTotalExpenses, cur)}</span></div>
        </Card>
        <Card className="p-5">
          <div className="text-xs font-bold mb-3" style={{ color: COLORS.muted }}>{t("thisMonth")}</div>
          <div className="flex items-center justify-between mb-2"><span className="text-sm" style={{ color: COLORS.text }}>{t("todaySales")}</span><span className="font-black" style={{ color: COLORS.gold }}>{fmtMoney(monthTotalRevenue, cur)}</span></div>
          <div className="flex items-center justify-between mb-2"><span className="text-sm" style={{ color: COLORS.text }}>{t("totalExpenses")}</span><span className="font-black" style={{ color: COLORS.danger }}>{fmtMoney(monthTotalExpenses, cur)}</span></div>
          <div className="flex items-center justify-between pt-2" style={{ borderTop: `1px solid ${COLORS.border}` }}><span className="text-sm font-bold" style={{ color: COLORS.text }}>{t("netProfit")}</span><span className="text-lg font-black" style={{ color: COLORS.success }}>{fmtMoney(monthTotalRevenue - monthTotalExpenses, cur)}</span></div>
        </Card>
      </div>

      <Card className="overflow-x-auto">
        <div className="p-4 font-black" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("perEmployee")}</div>
        <table className="w-full text-sm">
          <thead>
            <tr style={{ borderBottom: `1px solid ${COLORS.border}` }}>
              {[t("employee"), `${t("today")} - ${t("todaySales")}`, `${t("today")} - ${t("commission")}`, `${t("thisMonth")} - ${t("todaySales")}`, `${t("thisMonth")} - ${t("commission")}`].map((h, i) => (
                <th key={i} className="text-right p-3 font-bold" style={{ color: COLORS.muted }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} style={{ borderBottom: `1px solid ${COLORS.border}` }}>
                <td className="p-3 font-bold" style={{ color: COLORS.text }}>{r.name}</td>
                <td className="p-3" style={{ color: COLORS.text }}>{fmtMoney(r.dayRevenue, cur)}</td>
                <td className="p-3" style={{ color: COLORS.gold }}>{fmtMoney(r.dayCommission, cur)}</td>
                <td className="p-3" style={{ color: COLORS.text }}>{fmtMoney(r.monthRevenue, cur)}</td>
                <td className="p-3" style={{ color: COLORS.gold }}>{fmtMoney(r.monthCommission, cur)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <EmptyRow text={t("noData")} />}
      </Card>
    </div>
  );
}

/* ============================= WEEKLY CUSTOMER REMINDERS ============================= */
/* ---- WhatsApp reminder message helpers ---- */
function toWaNumber(phone, cc = "212") {
  let d = String(phone || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = (cc || "212") + d.slice(1);
  else if (d.length <= 9) d = (cc || "212") + d;
  return d;
}

function buildReminderMessage({ customer: c, settings, style, offer }) {
  const lang = settings.lang || "ar";
  const shop = settings.shopName || "Mestary";
  const days = c.daysSince ?? 7;
  const points = c.points || 0;
  const tierKey = (c.visits || 0) >= 20 ? "gold" : (c.visits || 0) >= 10 ? "silver" : "bronze";
  const tier = (DICT[tierKey] && DICT[tierKey][lang]) || tierKey;
  const link = (settings.bookingLink || "").trim();
  const hours = settings.businessHours ? `${settings.businessHours.open} – ${settings.businessHours.close}` : "";
  const T = {
    ar: {
      hi: (n) => `✂️ *مرحبًا ${n}* 👋`, vipHi: (n) => `👑 *عزيزنا ${n}*`,
      miss: `اشتقنا لك في *${shop}* 💈`, vipMiss: `أنت من عملائنا المميزين (${tier}) ونفتقد زيارتك في *${shop}* 💈`,
      since: `${days >= 11 ? `مرّ ${days} يومًا` : `مرّت ${days} أيام`} على آخر زيارة لك، وحان وقت إطلالة جديدة ✨`,
      pts: `⭐ لديك ${points} نقطة ولاء بانتظارك`, book: "📅 احجز موعدك بضغطة واحدة:",
      end: "بانتظارك دائمًا 🤝", short: (n) => `مرحبًا ${n} 👋 اشتقنا لك في *${shop}* 💈 ${days >= 11 ? `مرّ ${days} يومًا` : `مرّت ${days} أيام`} على آخر زيارة، احجز موعدك الآن ✨`,
    },
    en: {
      hi: (n) => `✂️ *Hi ${n}* 👋`, vipHi: (n) => `👑 *Dear ${n}*`,
      miss: `We miss you at *${shop}* 💈`, vipMiss: `You're one of our valued ${tier} clients and we miss you at *${shop}* 💈`,
      since: `It's been ${days} days since your last visit — time for a fresh look ✨`,
      pts: `⭐ You have ${points} loyalty points waiting for you`, book: "📅 Book your appointment in one tap:",
      end: "See you soon 🤝", short: (n) => `Hi ${n} 👋 We miss you at *${shop}* 💈 It's been ${days} days — book your appointment now ✨`,
    },
    fr: {
      hi: (n) => `✂️ *Bonjour ${n}* 👋`, vipHi: (n) => `👑 *Cher(e) ${n}*`,
      miss: `Vous nous manquez chez *${shop}* 💈`, vipMiss: `Vous êtes un client ${tier} précieux et vous nous manquez chez *${shop}* 💈`,
      since: `Cela fait ${days} jours depuis votre dernière visite — c'est le moment d'un nouveau look ✨`,
      pts: `⭐ Vous avez ${points} points de fidélité qui vous attendent`, book: "📅 Réservez en un clic :",
      end: "À très bientôt 🤝", short: (n) => `Bonjour ${n} 👋 Vous nous manquez chez *${shop}* 💈 Cela fait ${days} jours — réservez maintenant ✨`,
    },
  }[lang] || null;
  const L = T || {
    hi: (n) => `✂️ *${n}* 👋`, vipHi: (n) => `👑 *${n}*`, miss: shop, vipMiss: shop, since: "", pts: "", book: "", end: "", short: () => shop,
  };
  const footer = [
    settings.address ? `📍 ${settings.address}` : "",
    settings.phone ? `📞 ${settings.phone}` : "",
    hours ? `🕘 ${hours}` : "",
  ].filter(Boolean);
  const offerLine = offer && offer.trim() ? `🎁 ${offer.trim()}` : "";
  const bookBlock = link ? [`${L.book}`, link] : [];

  let lines;
  if (style === "short") {
    lines = [L.short(c.name), offerLine, ...bookBlock];
  } else if (style === "vip") {
    lines = [L.vipHi(c.name), L.vipMiss, "", L.since, offerLine, points > 0 ? L.pts : "", "", ...bookBlock, "", ...footer, "", L.end, `*${shop}*`];
  } else {
    lines = [L.hi(c.name), L.miss, "", L.since, offerLine, points > 0 ? L.pts : "", "", ...bookBlock, "", ...footer, "", L.end, `*${shop}*`];
  }
  // collapse consecutive blank lines and trim edges
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function WaBubble({ text, dir }) {
  const parts = text.split(/(\*[^*\n]+\*)/g);
  return (
    <div dir={dir} className="rounded-2xl p-3 text-sm leading-7 max-w-md" style={{ background: "#1F3B2D", color: "#E9F5EC", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
      {parts.map((part, i) => /^\*[^*\n]+\*$/.test(part) ? <strong key={i}>{part.slice(1, -1)}</strong> : <span key={i}>{part}</span>)}
    </div>
  );
}

function RemindersPage({ db, patch, settings, t }) {
  const today = todayISO();
  const due = getDueReminders(db, today);
  const [style, setStyle] = useState("friendly");
  const [offer, setOffer] = useState("");
  const [copied, setCopied] = useState(false);
  const cc = settings.countryCode ?? "212";
  const dir = settings.lang === "ar" ? "rtl" : "ltr";

  const buildMessage = (c) => buildReminderMessage({ customer: c, settings, style, offer });
  const markReminded = (id) => patch("customers", (list) => list.map((c) => c.id === id ? { ...c, lastReminded: today } : c));
  const waUrl = (c) => `https://wa.me/${toWaNumber(c.phone, cc)}?text=${encodeURIComponent(buildMessage(c))}`;

  const sample = due[0] || { name: settings.lang === "ar" ? "أحمد" : "Ahmed", daysSince: 9, points: 120, visits: 12 };
  const previewText = buildMessage(sample);

  const sendNext = () => {
    const c = due[0];
    if (!c) return;
    window.open(waUrl(c), "_blank", "noopener,noreferrer");
    markReminded(c.id);
  };
  const copyPreview = async () => {
    try { await navigator.clipboard.writeText(previewText); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch (e) { /* clipboard blocked */ }
  };

  const styles = [["friendly", "styleFriendly"], ["vip", "styleVip"], ["short", "styleShort"]];

  return (
    <div>
      <PageHeader title={t("reminders")} />
      <Card className="p-4 mb-4 flex items-start gap-2">
        <Bell size={16} color={COLORS.gold} className="mt-0.5 shrink-0" />
        <div className="text-sm font-bold" style={{ color: COLORS.text }}>{t("remindersDesc")}</div>
      </Card>

      <Card className="p-4 mb-4">
        <div className="text-xs font-bold mb-2" style={{ color: COLORS.muted }}>{t("messageStyle")}</div>
        <div className="flex gap-2 flex-wrap mb-3">
          {styles.map(([key, label]) => (
            <button key={key} onClick={() => setStyle(key)} className="px-3 py-1.5 rounded-lg text-xs font-bold" style={{ background: style === key ? "#2A2417" : COLORS.surface2, border: `1px solid ${style === key ? COLORS.gold : COLORS.border}`, color: style === key ? COLORS.gold : COLORS.text }}>{t(label)}</button>
          ))}
        </div>
        <Field label={t("offerLabel")}>
          <input className={inputClass} style={inputStyle} value={offer} onChange={(e) => setOffer(e.target.value)} placeholder={t("offerPlaceholder")} />
        </Field>
        <div className="text-xs font-bold mt-4 mb-2" style={{ color: COLORS.muted }}>{t("previewLabel")}</div>
        <WaBubble text={previewText} dir={dir} />
        <div className="flex gap-2 flex-wrap mt-3">
          <Btn variant="ghost" className="!text-xs !py-2" onClick={copyPreview}>{copied ? t("copied") : t("copyMessage")}</Btn>
          {due.length > 0 && <Btn className="!text-xs !py-2" onClick={sendNext}><MessageCircle size={14} />{t("sendNext")} ({due.length})</Btn>}
        </div>
      </Card>

      <div className="flex flex-col gap-3 mb-4">
        {due.length === 0 && <Card className="p-8"><EmptyRow text={t("noOneDue")} /></Card>}
        {due.map((c) => {
          const smsHref = `sms:${c.phone}?body=${encodeURIComponent(buildMessage(c).replace(/\*/g, ""))}`;
          return (
            <Card key={c.id} className="p-4 flex items-center justify-between flex-wrap gap-3">
              <div>
                <div className="font-bold" style={{ color: COLORS.text }}>{c.name}</div>
                <div className="text-xs mt-0.5" style={{ color: COLORS.muted }}>{c.phone}</div>
                <Pill tone="danger">{c.daysSince} {t("daysAgo")}</Pill>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <a href={waUrl(c)} target="_blank" rel="noopener noreferrer" onClick={() => markReminded(c.id)}>
                  <Btn variant="ghost" className="!text-xs !py-2"><MessageCircle size={14} />{t("sendWhatsapp")}</Btn>
                </a>
                <a href={smsHref} onClick={() => markReminded(c.id)}>
                  <Btn variant="ghost" className="!text-xs !py-2"><Bell size={14} />{t("sendSms")}</Btn>
                </a>
              </div>
            </Card>
          );
        })}
      </div>
      <Card className="p-4">
        <div className="text-xs" style={{ color: COLORS.muted }}>{t("remindersNote")}</div>
      </Card>
    </div>
  );
}


function buildWelcomeMessage({ customer: c, settings, offer }) {
  const shop = settings.shopName || "Mestary";
  const link = (settings.bookingLink || "").trim();
  const hours = settings.businessHours ? `${settings.businessHours.open} – ${settings.businessHours.close}` : "";
  const all = {
    ar: { hi: `✂️ *أهلًا ${c.name}* 👋`, intro: `يسعدنا أن تكون من أسرة *${shop}* 💈\nنحن في خدمتك دائمًا لقصّة أنيقة وعناية تليق بك ✨`, book: "📅 احجز موعدك بضغطة واحدة:", end: "بانتظارك 🤝" },
    en: { hi: `✂️ *Welcome ${c.name}* 👋`, intro: `We're glad to have you in the *${shop}* family 💈\nWe're always here for a sharp cut and the care you deserve ✨`, book: "📅 Book your appointment in one tap:", end: "See you soon 🤝" },
    fr: { hi: `✂️ *Bienvenue ${c.name}* 👋`, intro: `Ravis de vous compter parmi la famille *${shop}* 💈\nNous sommes toujours là pour une coupe soignée ✨`, book: "📅 Réservez en un clic :", end: "À bientôt 🤝" },
  };
  const L = all[settings.lang] || all.ar;
  const lines = [L.hi, L.intro, "", offer && offer.trim() ? `🎁 ${offer.trim()}` : "", ...(link ? [L.book, link] : []), "",
    settings.address ? `📍 ${settings.address}` : "", settings.phone ? `📞 ${settings.phone}` : "", hours ? `🕘 ${hours}` : "", "", L.end, `*${shop}*`];
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function CampaignsPage({ db, patch, settings, t }) {
  const today = todayISO();
  const cc = settings.countryCode ?? "212";
  const dir = settings.lang === "ar" ? "rtl" : "ltr";
  const [offer, setOffer] = useState("");
  const [paste, setPaste] = useState("");
  const [qr, setQr] = useState("");
  const withPhone = db.customers.filter((c) => toWaNumber(c.phone, cc).length >= 8);
  const audience = withPhone.filter((c) => !c.welcomedAt);
  const done = withPhone.length - audience.length;
  const sample = audience[0] || { name: settings.lang === "ar" ? "أحمد" : "Ahmed" };
  const msg = (c) => buildWelcomeMessage({ customer: c, settings, offer });

  const sendNext = () => {
    const c = audience[0];
    if (!c) return;
    window.open(`https://wa.me/${toWaNumber(c.phone, cc)}?text=${encodeURIComponent(msg(c))}`, "_blank", "noopener,noreferrer");
    patch("customers", (l) => l.map((x) => x.id === c.id ? { ...x, welcomedAt: today } : x));
  };
  const addRows = (rows) => {
    const known = new Set(db.customers.map((c) => toWaNumber(c.phone, cc)));
    const fresh = [];
    rows.forEach((r) => {
      const n = toWaNumber(r.phone, cc);
      if (n.length >= 8 && !known.has(n)) { known.add(n); fresh.push({ id: uid(), name: r.name || r.phone, phone: r.phone, email: "", notes: "", favoriteBarber: "", visits: 0, totalSpent: 0, points: 0, source: "import" }); }
    });
    if (fresh.length) patch("customers", (l) => [...l, ...fresh]);
  };
  const addPasted = () => {
    const rows = paste.split("\n").map((ln) => { const m = ln.match(/\+?\d[\d\s-]{6,}/); return m ? { name: ln.replace(m[0], "").replace(/[,;\t]/g, " ").trim(), phone: m[0].trim() } : null; }).filter(Boolean);
    addRows(rows); setPaste("");
  };
  const canPick = typeof navigator !== "undefined" && "contacts" in navigator && typeof window !== "undefined" && "ContactsManager" in window;
  const pick = async () => {
    try {
      const list = await navigator.contacts.select(["name", "tel"], { multiple: true });
      addRows(list.map((c) => ({ name: (c.name && c.name[0]) || "", phone: (c.tel && c.tel[0]) || "" })));
    } catch (e) { /* picker cancelled */ }
  };
  useEffect(() => {
    QRCode.toDataURL(`${window.location.origin}/welcome`, { width: 480, margin: 2, color: { dark: "#0A0A0A", light: "#FFFFFF" } }).then(setQr).catch(() => {});
  }, []);

  return (
    <div>
      <PageHeader title={t("campaigns")} />
      <Card className="p-4 mb-4 flex items-start gap-2">
        <MessageCircle size={16} color={COLORS.gold} className="mt-0.5 shrink-0" />
        <div className="text-sm font-bold" style={{ color: COLORS.text }}>{t("campaignsDesc")}</div>
      </Card>

      <Card className="p-4 mb-4">
        <div className="flex justify-between text-sm font-bold mb-2" style={{ color: COLORS.text }}>
          <span>{t("audienceLeft")}: {audience.length}</span><span style={{ color: COLORS.muted }}>{t("welcomedCount")}: {done}</span>
        </div>
        <div className="h-2 rounded-full mb-4" style={{ background: COLORS.surface2 }}>
          <div className="h-2 rounded-full" style={{ width: `${withPhone.length ? (done / withPhone.length) * 100 : 0}%`, background: COLORS.gold }} />
        </div>
        <Field label={t("offerLabel")}><input className={inputClass} style={inputStyle} value={offer} onChange={(e) => setOffer(e.target.value)} placeholder={t("offerPlaceholder")} /></Field>
        <div className="text-xs font-bold mt-4 mb-2" style={{ color: COLORS.muted }}>{t("previewLabel")}</div>
        <WaBubble text={msg(sample)} dir={dir} />
        <Btn className="!text-xs !py-2 mt-3" onClick={sendNext} disabled={audience.length === 0}><MessageCircle size={14} />{t("sendNext")} ({audience.length})</Btn>
      </Card>

      <Card className="p-4 mb-4">
        <Field label={t("pasteContacts")}><textarea rows={4} className={inputClass} style={inputStyle} dir="ltr" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={"Ahmed, 0612345678\n0661000000"} /></Field>
        <div className="flex gap-2 flex-wrap mt-3">
          <Btn variant="ghost" className="!text-xs !py-2" onClick={addPasted} disabled={!paste.trim()}><Plus size={14} />{t("addContacts")}</Btn>
          {canPick && <Btn variant="ghost" className="!text-xs !py-2" onClick={pick}><Users size={14} />{t("pickContacts")}</Btn>}
        </div>
      </Card>

      <Card className="p-4 mb-4 flex items-center gap-4 flex-wrap">
        {qr && <img src={qr} alt="QR" className="w-36 h-36 rounded-xl bg-white" />}
        <div className="flex-1 min-w-[200px]">
          <div className="font-black mb-1" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("qrTitle")}</div>
          <div className="text-sm mb-3" style={{ color: COLORS.muted }}>{t("qrDesc")}</div>
          {qr && <a href={qr} download="mestary-welcome-qr.png"><Btn variant="ghost" className="!text-xs !py-2">{t("downloadQr")}</Btn></a>}
        </div>
      </Card>
      <Card className="p-4"><div className="text-xs" style={{ color: COLORS.muted }}>{t("campaignNote")}</div></Card>
    </div>
  );
}

function WelcomePortal({ db, settings, patch }) {
  const t = useT(settings.lang);
  const cc = settings.countryCode ?? "212";
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [ok, setOk] = useState(false);
  const [done, setDone] = useState(false);
  const shop = settings.shopName || "Mestary";
  const valid = name.trim() && toWaNumber(phone, cc).length >= 8 && ok;
  const submit = () => {
    if (!valid) return;
    const n = toWaNumber(phone, cc);
    if (!db.customers.some((c) => toWaNumber(c.phone, cc) === n)) {
      patch("customers", (l) => [...l, { id: uid(), name: name.trim(), phone: phone.trim(), email: "", notes: "", favoriteBarber: "", visits: 0, totalSpent: 0, points: 0, source: "qr", consent: true, joinedAt: todayISO() }]);
    }
    setDone(true);
  };
  const chatMsg = settings.lang === "ar" ? `مرحبًا ${shop}، أنا ${name} وسجّلت رقمي عندكم.` : `Hello ${shop}, I'm ${name} and I just signed up.`;
  return (
    <div dir={settings.lang === "ar" ? "rtl" : "ltr"} className="min-h-screen flex items-center justify-center p-4" style={{ background: COLORS.bg, fontFamily: "Tajawal, sans-serif" }}>
      <div className="w-full max-w-md">
        <div className="text-center mb-6 flex flex-col items-center">
          
          <BrandWordmark name={shop} size={34} showSub />
        </div>
        <Card className="p-5">
          {!done ? (
            <div className="flex flex-col gap-3">
              <div className="font-black text-lg" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("wlTitle")} — {shop}</div>
              <Field label={t("yourName")}><input className={inputClass} style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} /></Field>
              <Field label={t("yourPhone")}><input className={inputClass} style={inputStyle} dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="06XXXXXXXX" /></Field>
              <label className="flex items-start gap-2 text-xs" style={{ color: COLORS.muted }}>
                <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} className="mt-0.5" />{t("consentText")}
              </label>
              <Btn className="w-full" onClick={submit} disabled={!valid}><Check size={15} />{t("joinBtn")}</Btn>
            </div>
          ) : (
            <div className="flex flex-col gap-3 text-center">
              <div className="font-black" style={{ color: COLORS.success }}>{t("wlThanks")}</div>
              {settings.phone && <a href={`https://wa.me/${toWaNumber(settings.phone, cc)}?text=${encodeURIComponent(chatMsg)}`} target="_blank" rel="noopener noreferrer"><Btn className="w-full"><MessageCircle size={15} />{t("chatWithUs")}</Btn></a>}
              <a href="/book"><Btn variant="ghost" className="w-full"><CalendarClock size={15} />{t("bookingMode")}</Btn></a>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

/* ============================= LOYALTY ============================= */
function LoyaltyPage({ db, patch, cur, t }) {
  const sorted = [...db.customers].sort((a, b) => (b.points || 0) - (a.points || 0));
  const tierOf = (c) => c.visits >= 20 ? "gold" : c.visits >= 10 ? "silver" : "bronze";
  const tierTone = { gold: "gold", silver: "muted", bronze: "danger" };
  const redeem = (c) => {
    if ((c.points || 0) < 100) return;
    patch("customers", (list) => list.map((x) => x.id === c.id ? { ...x, points: x.points - 100 } : x));
    alert(`${c.name}: ${t("redeem")} ✓`);
  };
  return (
    <div>
      <PageHeader title={t("loyalty")} />
      <Card className="p-4 mb-4 flex items-center gap-2"><Gift size={16} color={COLORS.gold} /><span className="text-sm font-bold" style={{ color: COLORS.text }}>{t("loyaltyRule")}</span></Card>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {sorted.map((c) => (
          <Card key={c.id} className="p-4">
            <div className="flex items-start justify-between">
              <div><div className="font-bold" style={{ color: COLORS.text }}>{c.name}</div><div className="text-xs mt-0.5" style={{ color: COLORS.muted }}>{c.phone}</div></div>
              <Pill tone={tierTone[tierOf(c)]}>{t(tierOf(c))}</Pill>
            </div>
            <div className="mt-3 flex items-center gap-2"><Star size={16} color={COLORS.gold} /><span className="text-xl font-black" style={{ color: COLORS.gold, fontFamily: "Cairo" }}>{c.points || 0}</span><span className="text-xs" style={{ color: COLORS.muted }}>{t("points")}</span></div>
            <Btn variant="ghost" className="w-full mt-3 !text-xs" disabled={(c.points || 0) < 100} onClick={() => redeem(c)}><Gift size={13} />{t("redeem")}</Btn>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ============================= SETTINGS ============================= */
function SettingsPage({ settings, setSettings, db, patch, auth, t }) {
  const [f, setF] = useState(settings);
  const [saved, setSaved] = useState(false);
  const save = () => { setSettings(f); setSaved(true); setTimeout(() => setSaved(false), 1800); };
  const [branchModal, setBranchModal] = useState(null);
  const saveBranch = (data) => patch("branches", (list) => data.id ? list.map((b) => (b.id === data.id ? data : b)) : [...list, { ...data, id: uid() }]);
  const removeBranch = (id) => patch("branches", (list) => list.filter((b) => b.id !== id));

  // Live staff list: real Firestore collection in Firebase mode, local db.accounts otherwise
  const [staffList, setStaffList] = useState([]);
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    const unsub = onSnapshot(collection(firestoreDb, "staff"), (snap) => {
      setStaffList(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, (err) => console.error("staff sync error:", err));
    return () => unsub();
  }, []);
  const accountsList = isFirebaseConfigured ? staffList : (db.accounts || []);

  const [armed, setArmed] = useState("");
  const arm = (k, fn) => {
    if (armed === k) { fn(); setArmed(""); return; }
    setArmed(k); setTimeout(() => setArmed((a) => (a === k ? "" : a)), 4000);
  };
  const wipeOps = () => ["customers", "appointments", "sales", "expenses", "purchases"].forEach((k) => patch(k, () => []));
  const wipeAll = () => {
    wipeOps();
    ["employees", "services", "products", "suppliers"].forEach((k) => patch(k, () => []));
    patch("branches", (l) => l.slice(0, 1));
  };
  const wipeAccounts = async () => {
    const keepId = auth.accountId;
    if (isFirebaseConfigured) {
      await Promise.all(staffList.filter((a) => a.id !== keepId).map((a) => deleteDoc(doc(firestoreDb, "staff", a.id)).catch(() => {})));
    } else {
      patch("accounts", (l) => { const mine = l.filter((a) => a.id === keepId); return mine.length ? mine : l.filter((a) => a.role === "owner").slice(0, 1); });
    }
  };
  const [accountModal, setAccountModal] = useState(null);
  const [accountError, setAccountError] = useState("");
  const [accountBusy, setAccountBusy] = useState(false);

  const saveAccountLocal = (data) => {
    const passwordHash = data.password ? hashPass(data.password) : undefined;
    patch("accounts", (list) => {
      if (data.id) {
        return list.map((a) => a.id === data.id ? { ...a, name: data.name, identifier: data.identifier, role: data.role, employeeId: data.employeeId || null, branchId: data.branchId || null, ...(passwordHash ? { passwordHash } : {}) } : a);
      }
      return [...list, { id: uid(), name: data.name, identifier: data.identifier, role: data.role, employeeId: data.employeeId || null, branchId: data.branchId || null, passwordHash: hashPass(data.password || "1234") }];
    });
    setAccountModal(null);
  };

  const saveAccountFirebase = async (data) => {
    setAccountError(""); setAccountBusy(true);
    try {
      if (data.id) {
        await setDoc(doc(firestoreDb, "staff", data.id), { name: data.name, email: data.identifier, role: data.role, employeeId: data.employeeId || null, branchId: data.branchId || null }, { merge: true });
      } else {
        if (!data.password || data.password.length < 6) { setAccountError(t("passwordTooShort")); setAccountBusy(false); return; }
        const newUid = await createStaffAuthUser(data.identifier.trim(), data.password);
        await setDoc(doc(firestoreDb, "staff", newUid), { name: data.name, email: data.identifier.trim(), role: data.role, employeeId: data.employeeId || null, branchId: data.branchId || null });
      }
      setAccountModal(null);
    } catch (e) {
      setAccountError(e?.code === "auth/email-already-in-use" ? t("emailInUse") : t("loginError"));
    } finally {
      setAccountBusy(false);
    }
  };

  const saveAccount = (data) => { isFirebaseConfigured ? saveAccountFirebase(data) : saveAccountLocal(data); };

  const removeAccount = async (id) => {
    const acc = accountsList.find((a) => a.id === id);
    const ownerCount = accountsList.filter((a) => a.role === "owner").length;
    if (acc && acc.role === "owner" && ownerCount <= 1) { alert(t("cannotDeleteLastOwner")); return; }
    if (isFirebaseConfigured) {
      await deleteDoc(doc(firestoreDb, "staff", id)).catch((e) => console.error(e));
    } else {
      patch("accounts", (list) => list.filter((a) => a.id !== id));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("settings")} />
      <Card className="p-5 max-w-xl">
        <div className="flex flex-col gap-3">
          <Field label={t("shopName")}><input className={inputClass} style={inputStyle} value={f.shopName} onChange={(e) => setF({ ...f, shopName: e.target.value })} /></Field>
          <Field label={t("phone")}><input className={inputClass} style={inputStyle} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
          <Field label={t("address")}><input className={inputClass} style={inputStyle} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
          <Field label={t("bookingLink")}><input className={inputClass} style={inputStyle} dir="ltr" placeholder="https://your-site.vercel.app/book" value={f.bookingLink || ""} onChange={(e) => setF({ ...f, bookingLink: e.target.value })} /></Field>
          <Field label={t("countryCode")}><input className={inputClass} style={inputStyle} dir="ltr" placeholder="212" value={f.countryCode ?? "212"} onChange={(e) => setF({ ...f, countryCode: e.target.value.replace(/\D/g, "") })} /></Field>
          <Field label={t("currency")}><select className={inputClass} style={inputStyle} value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}><option value="MAD">MAD</option><option value="EUR">EUR</option><option value="USD">USD</option></select></Field>
          <Field label={t("language")}><select className={inputClass} style={inputStyle} value={f.lang} onChange={(e) => setF({ ...f, lang: e.target.value })}><option value="ar">العربية</option><option value="en">English</option><option value="fr">Français</option></select></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("openTime")}><input type="time" className={inputClass} style={inputStyle} value={f.businessHours.open} onChange={(e) => setF({ ...f, businessHours: { ...f.businessHours, open: e.target.value } })} /></Field>
            <Field label={t("closeTime")}><input type="time" className={inputClass} style={inputStyle} value={f.businessHours.close} onChange={(e) => setF({ ...f, businessHours: { ...f.businessHours, close: e.target.value } })} /></Field>
          </div>
          <Btn className="mt-2" onClick={save}><Check size={15} />{t("save")}</Btn>
          {saved && <div className="text-xs font-bold text-center" style={{ color: COLORS.success }}>✓</div>}
        </div>
      </Card>

      {canManageBranches(auth.role) && (
        <Card className="p-5 max-w-xl">
          <div className="flex items-center justify-between mb-3"><div className="font-black" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("branches")}</div><Btn variant="ghost" className="!text-xs !py-1.5" onClick={() => setBranchModal({})}><Plus size={13} />{t("branch")}</Btn></div>
          <div className="flex flex-col gap-2">
            {db.branches.map((b) => (
              <div key={b.id} className="flex items-center justify-between p-3 rounded-xl" style={{ background: COLORS.surface2 }}>
                <div><div className="text-sm font-bold" style={{ color: COLORS.text }}>{b.name}</div><div className="text-xs" style={{ color: COLORS.muted }}>{b.address}</div></div>
                <div className="flex gap-1"><button onClick={() => setBranchModal(b)} className="p-1.5 rounded-lg" style={{ background: COLORS.surface }}><Pencil size={13} color={COLORS.muted} /></button><button onClick={() => removeBranch(b.id)} className="p-1.5 rounded-lg" style={{ background: COLORS.surface }}><Trash2 size={13} color={COLORS.danger} /></button></div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {auth.role === "owner" && (
        <Card className="p-5 max-w-xl">
          <div className="flex items-center justify-between mb-3"><div className="font-black" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("accounts")}</div><Btn variant="ghost" className="!text-xs !py-1.5" onClick={() => setAccountModal({})}><Plus size={13} />{t("newAccount")}</Btn></div>
          {isFirebaseConfigured && <div className="text-[11px] mb-3" style={{ color: COLORS.muted }}>{t("removeAccountNote")}</div>}
          <div className="flex flex-col gap-2">
            {accountsList.map((a) => (
              <div key={a.id} className="flex items-center justify-between p-3 rounded-xl" style={{ background: COLORS.surface2 }}>
                <div>
                  <div className="text-sm font-bold" style={{ color: COLORS.text }}>{a.name}</div>
                  <div className="text-xs" style={{ color: COLORS.muted }}>{a.identifier || a.email}</div>
                  <Pill tone="gold">{t(a.role)}</Pill>
                </div>
                <div className="flex gap-1"><button onClick={() => setAccountModal(a)} className="p-1.5 rounded-lg" style={{ background: COLORS.surface }}><Pencil size={13} color={COLORS.muted} /></button><button onClick={() => removeAccount(a.id)} className="p-1.5 rounded-lg" style={{ background: COLORS.surface }}><Trash2 size={13} color={COLORS.danger} /></button></div>
              </div>
            ))}
          </div>
        </Card>
      )}
      {auth.role === "owner" && (
        <Card className="p-5 max-w-xl">
          <div className="font-black mb-3" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("dataMgmt")}</div>
          {[["ops", "resetOps", "resetOpsDesc", wipeOps], ["all", "resetAll", "resetAllDesc", wipeAll], ["acc", "resetAcc", "resetAccDesc", wipeAccounts]].map(([k, label, desc, fn]) => (
            <div key={k} className="flex items-center justify-between gap-3 py-3" style={{ borderTop: `1px solid ${COLORS.border}` }}>
              <div><div className="text-sm font-bold" style={{ color: COLORS.text }}>{t(label)}</div><div className="text-xs" style={{ color: COLORS.muted }}>{t(desc)}</div></div>
              <Btn variant="ghost" className="!text-xs !py-2 shrink-0" onClick={() => arm(k, fn)}><Trash2 size={13} color={COLORS.danger} />{armed === k ? t("confirmAgain") : t("resetBtn")}</Btn>
            </div>
          ))}
        </Card>
      )}
      {branchModal && <BranchModal initial={branchModal} t={t} onClose={() => setBranchModal(null)} onSave={(d) => { saveBranch(d); setBranchModal(null); }} />}
      {accountModal && <AccountModal initial={accountModal} db={db} t={t} onClose={() => { setAccountModal(null); setAccountError(""); }} onSave={saveAccount} error={accountError} busy={accountBusy} />}
    </div>
  );
}
function AccountModal({ initial, db, t, onClose, onSave, error, busy }) {
  const [f, setF] = useState({
    id: initial.id, name: initial.name || "", identifier: initial.identifier || initial.email || "",
    role: initial.role || "cashier", employeeId: initial.employeeId || (db.employees[0]?.id || ""),
    branchId: initial.branchId || (db.branches[0]?.id || ""), password: "",
  });
  const editingExistingFirebase = isFirebaseConfigured && !!initial.id;
  return (
    <Modal title={initial.id ? t("edit") : t("newAccount")} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <Field label={t("name")}><input className={inputClass} style={inputStyle} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={isFirebaseConfigured ? t("email") : t("emailOrPhone")}>
          <input className={inputClass} style={{ ...inputStyle, opacity: editingExistingFirebase ? 0.6 : 1 }} value={f.identifier} disabled={editingExistingFirebase} onChange={(e) => setF({ ...f, identifier: e.target.value })} />
        </Field>
        <Field label={t("roleLabel")}>
          <select className={inputClass} style={inputStyle} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            <option value="owner">{t("owner")}</option>
            <option value="manager">{t("manager")}</option>
            <option value="barber">{t("barber")}</option>
            <option value="cashier">{t("cashier")}</option>
          </select>
        </Field>
        {f.role === "barber" && (
          <Field label={t("linkedEmployee")}>
            <select className={inputClass} style={inputStyle} value={f.employeeId} onChange={(e) => setF({ ...f, employeeId: e.target.value })}>
              {db.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </Field>
        )}
        {f.role === "cashier" && (
          <Field label={t("branch")}>
            <select className={inputClass} style={inputStyle} value={f.branchId} onChange={(e) => setF({ ...f, branchId: e.target.value })}>
              {db.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
        )}
        {editingExistingFirebase ? (
          <div className="text-xs" style={{ color: COLORS.muted }}>{t("cannotResetOtherPassword")}</div>
        ) : (
          <Field label={initial.id ? t("newPassword") : t("password")}>
            <input type="password" className={inputClass} style={inputStyle} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          </Field>
        )}
        {error && <div className="text-xs font-bold" style={{ color: COLORS.danger }}>{error}</div>}
        <Btn className="mt-1" onClick={() => onSave(f)} disabled={busy || !f.name || !f.identifier || (!initial.id && !f.password)}><Check size={15} />{t("save")}</Btn>
      </div>
    </Modal>
  );
}
function BranchModal({ initial, t, onClose, onSave }) {
  const [f, setF] = useState({ id: initial.id, name: initial.name || "", address: initial.address || "" });
  return (
    <Modal title={initial.id ? t("edit") : t("branch")} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <Field label={t("name")}><input className={inputClass} style={inputStyle} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t("address")}><input className={inputClass} style={inputStyle} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
        <Btn className="mt-1" onClick={() => onSave(f)} disabled={!f.name}><Check size={15} />{t("save")}</Btn>
      </div>
    </Modal>
  );
}

/* ============================= CUSTOMER BOOKING PORTAL ============================= */
function generateSlots(businessHours, serviceDuration, date, employeeId, appointments) {
  const [oh, om] = businessHours.open.split(":").map(Number);
  const [ch, cm] = businessHours.close.split(":").map(Number);
  const [bsh, bsm] = (businessHours.breakStart || "99:99").split(":").map(Number);
  const [beh, bem] = (businessHours.breakEnd || "99:99").split(":").map(Number);
  const slots = [];
  let cursor = oh * 60 + om;
  const end = ch * 60 + cm;
  const breakStart = bsh * 60 + bsm, breakEnd = beh * 60 + bem;
  const taken = appointments.filter((a) => a.date === date && a.employeeId === employeeId && a.status !== "ملغى").map((a) => { const [h, m] = a.time.split(":").map(Number); return h * 60 + m; });
  while (cursor + serviceDuration <= end) {
    const inBreak = cursor < breakEnd && cursor + serviceDuration > breakStart;
    const conflict = taken.some((t2) => Math.abs(t2 - cursor) < serviceDuration);
    if (!inBreak && !conflict) {
      const h = String(Math.floor(cursor / 60)).padStart(2, "0");
      const m = String(cursor % 60).padStart(2, "0");
      slots.push(`${h}:${m}`);
    }
    cursor += 15;
  }
  return slots;
}

function BookingPortal({ db, settings, patch, setSettings, onExit }) {
  const t = useT(settings.lang);
  const dir = settings.lang === "ar" ? "rtl" : "ltr";
  const [branchId, setBranchId] = useState(db.branches[0]?.id || "");
  const [step, setStep] = useState(1);
  const [serviceId, setServiceId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [done, setDone] = useState(false);
  const [lookupPhone, setLookupPhone] = useState("");
  const [showLookup, setShowLookup] = useState(false);

  const branchEmployees = db.employees.filter((e) => e.branchId === branchId);
  const service = db.services.find((s) => s.id === serviceId);
  const eligibleEmployees = employeeId === "any" ? branchEmployees : branchEmployees.filter((e) => e.id === employeeId);
  const businessHours = settings.businessHours;
  const dow = new Date(date).getDay();
  const isWorkDay = businessHours.workDays.includes(dow);

  const slotsFor = (empId) => (service && isWorkDay ? generateSlots(businessHours, service.duration, date, empId, db.appointments) : []);
  const availableSlots = employeeId === "any"
    ? [...new Set(branchEmployees.flatMap((e) => slotsFor(e.id)))].sort()
    : slotsFor(employeeId);

  const confirm = () => {
    let finalEmployeeId = employeeId;
    if (employeeId === "any") {
      finalEmployeeId = branchEmployees.find((e) => slotsFor(e.id).includes(time))?.id;
    }
    if (!finalEmployeeId || !service || !time || !name || !phone) return;
    let customer = db.customers.find((c) => c.phone === phone);
    let customerId = customer?.id;
    if (!customer) {
      customerId = uid();
      patch("customers", (list) => [...list, { id: customerId, name, phone, email: "", notes: "", favoriteBarber: "", visits: 0, totalSpent: 0, points: 0 }]);
    }
    patch("appointments", (list) => [...list, { id: uid(), customerId, employeeId: finalEmployeeId, serviceId, date, time, status: "في الانتظار", branchId }]);
    setDone(true);
  };

  const myAppointments = db.customers.find((c) => c.phone === lookupPhone)
    ? db.appointments.filter((a) => a.customerId === db.customers.find((c) => c.phone === lookupPhone).id && a.date >= todayISO())
    : [];

  const cancelMine = (id) => patch("appointments", (list) => list.map((a) => a.id === id ? { ...a, status: "ملغى" } : a));

  return (
    <div dir={dir} className="min-h-screen" style={{ background: COLORS.bg, fontFamily: "Tajawal, sans-serif" }}>
      <div className="max-w-2xl mx-auto p-5">
        <div className="flex items-center justify-between mb-6">
          {onExit ? <button onClick={onExit} className="text-xs font-bold flex items-center gap-1" style={{ color: COLORS.muted }}>{dir === "rtl" ? <ArrowRight size={14} /> : <ArrowLeft size={14} />}{t("backToAdmin")}</button> : <div />}
          <select value={settings.lang} onChange={(e) => setSettings({ ...settings, lang: e.target.value })} className="px-2 py-1.5 rounded-lg text-xs font-bold" style={inputStyle}><option value="ar">AR</option><option value="en">EN</option><option value="fr">FR</option></select>
        </div>
        <div className="text-center mb-6 flex flex-col items-center">
          <BrandMark size={52} className="mb-2" />
          <BrandWordmark name={settings.shopName} size={26} />
          <div className="text-sm mt-3 font-bold" style={{ color: COLORS.text }}>{t("welcomeBooking")}</div>
        </div>

        <div className="flex justify-center mb-5">
          <button onClick={() => setShowLookup((v) => !v)} className="text-xs font-bold underline" style={{ color: COLORS.muted }}>{t("myAppointments")}</button>
        </div>

        {showLookup && (
          <Card className="p-4 mb-5">
            <Field label={t("enterPhone")}><input className={inputClass} style={inputStyle} value={lookupPhone} onChange={(e) => setLookupPhone(e.target.value)} /></Field>
            <div className="flex flex-col gap-2 mt-3">
              {lookupPhone && myAppointments.length === 0 && <EmptyRow text={t("noData")} />}
              {myAppointments.map((a) => {
                const s = db.services.find((x) => x.id === a.serviceId); const e = db.employees.find((x) => x.id === a.employeeId);
                return (
                  <div key={a.id} className="flex items-center justify-between p-3 rounded-xl" style={{ background: COLORS.surface2 }}>
                    <div><div className="text-sm font-bold" style={{ color: COLORS.text }}>{s?.name} — {e?.name}</div><div className="text-xs" style={{ color: COLORS.muted }}>{a.date} · {a.time}</div></div>
                    {a.status !== "ملغى" && <button onClick={() => cancelMine(a.id)} className="text-xs font-bold px-2 py-1 rounded-lg" style={{ background: "#3A2018", color: "#E39280" }}>{t("cancelAppt")}</button>}
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {done ? (
          <Card className="p-8 text-center">
            <Check size={40} color={COLORS.success} className="mx-auto mb-3" />
            <div className="text-lg font-black" style={{ color: COLORS.text, fontFamily: "Cairo" }}>{t("bookingSuccess")}</div>
            <div className="text-sm mt-2" style={{ color: COLORS.muted }}>{date} · {time}</div>
            <Btn className="mt-5" onClick={() => { setDone(false); setStep(1); setServiceId(""); setEmployeeId(""); setTime(""); setName(""); setPhone(""); }}>{t("confirmBooking")}</Btn>
          </Card>
        ) : (
          <Card className="p-5">
            {db.branches.length > 1 && (
              <div className="mb-4"><Field label={t("branch")}><select className={inputClass} style={inputStyle} value={branchId} onChange={(e) => setBranchId(e.target.value)}>{db.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field></div>
            )}

            <div className="mb-4"><div className="text-sm font-bold mb-2" style={{ color: COLORS.muted }}>{t("chooseService")}</div>
              <div className="grid sm:grid-cols-2 gap-2">
                {db.services.filter((s) => s.active).map((s) => (
                  <button key={s.id} onClick={() => { setServiceId(s.id); setTime(""); }} className="p-3 rounded-xl text-right flex items-center justify-between" style={{ background: serviceId === s.id ? "#2A2417" : COLORS.surface2, border: `1px solid ${serviceId === s.id ? COLORS.gold : COLORS.border}` }}>
                    <span className="text-sm font-bold" style={{ color: serviceId === s.id ? COLORS.gold : COLORS.text }}>{s.name}</span>
                    <span className="text-xs" style={{ color: COLORS.muted }}>{fmtMoney(s.price, settings.currency)} · {s.duration}</span>
                  </button>
                ))}
              </div>
            </div>

            {serviceId && (
              <div className="mb-4"><div className="text-sm font-bold mb-2" style={{ color: COLORS.muted }}>{t("chooseBarber")}</div>
                <div className="grid sm:grid-cols-2 gap-2">
                  <button onClick={() => { setEmployeeId("any"); setTime(""); }} className="p-3 rounded-xl text-right" style={{ background: employeeId === "any" ? "#2A2417" : COLORS.surface2, border: `1px solid ${employeeId === "any" ? COLORS.gold : COLORS.border}` }}><span className="text-sm font-bold" style={{ color: employeeId === "any" ? COLORS.gold : COLORS.text }}>{t("anyBarber")}</span></button>
                  {branchEmployees.map((e) => (
                    <button key={e.id} onClick={() => { setEmployeeId(e.id); setTime(""); }} className="p-3 rounded-xl text-right" style={{ background: employeeId === e.id ? "#2A2417" : COLORS.surface2, border: `1px solid ${employeeId === e.id ? COLORS.gold : COLORS.border}` }}><span className="text-sm font-bold" style={{ color: employeeId === e.id ? COLORS.gold : COLORS.text }}>{e.name}</span></button>
                  ))}
                </div>
              </div>
            )}

            {employeeId && (
              <div className="mb-4"><Field label={t("chooseDate")}><input type="date" min={todayISO()} className={inputClass} style={inputStyle} value={date} onChange={(e) => { setDate(e.target.value); setTime(""); }} /></Field></div>
            )}

            {employeeId && date && (
              <div className="mb-4"><div className="text-sm font-bold mb-2" style={{ color: COLORS.muted }}>{t("chooseTime")}</div>
                {!isWorkDay || availableSlots.length === 0 ? <div className="text-xs" style={{ color: COLORS.danger }}>{t("noSlots")}</div> : (
                  <div className="grid grid-cols-4 gap-2 max-h-40 overflow-y-auto">
                    {availableSlots.map((s) => (<button key={s} onClick={() => setTime(s)} className="p-2 rounded-lg text-xs font-bold" style={{ background: time === s ? COLORS.gold : COLORS.surface2, color: time === s ? "#181310" : COLORS.text }}>{s}</button>))}
                  </div>
                )}
              </div>
            )}

            {time && (
              <div className="flex flex-col gap-3 mt-4 pt-4" style={{ borderTop: `1px solid ${COLORS.border}` }}>
                <Field label={t("yourName")}><input className={inputClass} style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} /></Field>
                <Field label={t("phone")}><input className={inputClass} style={inputStyle} value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
                <Btn onClick={confirm} disabled={!name || !phone}><Check size={15} />{t("confirmBooking")}</Btn>
              </div>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
