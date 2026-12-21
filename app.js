const SCHEMA_VERSION = "2";
const SCHEMA_KEY = "medicore_schema_version";
function ensureSchemaVersion() {
  if (localStorage.getItem(SCHEMA_KEY) === SCHEMA_VERSION) return;
  Object.keys(localStorage).filter((k) => k.startsWith("medicore_")).forEach((k) => localStorage.removeItem(k));
  localStorage.setItem(SCHEMA_KEY, SCHEMA_VERSION);
}

const PATIENTS_KEY = "medicore_patients";
const APPTS_KEY = "medicore_appointments";
const BEDS_KEY = "medicore_beds";
const INVOICES_KEY = "medicore_invoices";
const STAFF_KEY = "medicore_staff";
const PHARMACY_KEY = "medicore_pharmacy";
const EMERGENCY_KEY = "medicore_emergency";
const LAB_KEY = "medicore_lab_orders";
const SCAN_KEY = "medicore_scan_orders";
const CLAIMS_KEY = "medicore_claims";
const INVENTORY_KEY = "medicore_inventory";
const NURSING_KEY = "medicore_nursing_doses";

const DEPARTMENTS = ["General Medicine", "Cardiology", "Orthopedics", "Pediatrics", "ENT"];
const WARDS = [
  { name: "General Ward", beds: 12 },
  { name: "ICU", beds: 4 },
  { name: "Maternity Ward", beds: 6 },
  { name: "Pediatric Ward", beds: 6 },
];

// GST is modelled correctly, not flatly applied: clinical services (SAC 9993) are
// exempt per Notification 12/2017-CT(Rate); only pharmacy/consumables and room rent
// above Rs.5,000/day are taxable. See view-billing subtitle for the same note to users.
const HOSPITAL_INFO = {
  name: "MediCore Multi-Specialty Hospital",
  address: "142, MG Road, Andheri West, Mumbai, Maharashtra 400058",
  gstin: "27AABCM1234F1Z5",
  phone: "022-4012 5678",
  email: "billing@medicore.app",
};
const GST_LINE_ITEMS = [
  { key: "consult", label: "Consultation", hsn: "9993", amount: 500, gstRate: 0, exemptNote: "Healthcare service — exempt" },
  { key: "room_general", label: "Room Charges — General Ward (per day)", hsn: "9993", amount: 1500, gstRate: 0, exemptNote: "≤ ₹5,000/day — exempt" },
  { key: "room_private", label: "Room Charges — Private/ICU (per day)", hsn: "9993", amount: 6000, gstRate: 5, exemptNote: null },
  { key: "lab", label: "Lab Tests / Diagnostics", hsn: "9993", amount: 1200, gstRate: 0, exemptNote: "Healthcare service — exempt" },
  { key: "procedure", label: "Minor Procedure", hsn: "9993", amount: 6000, gstRate: 0, exemptNote: "Healthcare service — exempt" },
  { key: "pharmacy", label: "Pharmacy / Medicines", hsn: "3004", amount: 800, gstRate: 12, exemptNote: null },
  { key: "consumables", label: "Surgical Consumables", hsn: "9018", amount: 1500, gstRate: 12, exemptNote: null },
];

const AVATAR_COLORS = ["#0D9488", "#2563EB", "#E0A030", "#DC4C4C", "#8B5CF6", "#059669", "#DB2777", "#0B6B63"];
const APPT_STATUS_CYCLE = { Waiting: "In Consultation", "In Consultation": "Completed", Completed: "Waiting" };
const ER_STATUS_CYCLE = { Waiting: "In Treatment", "In Treatment": "Discharged", Discharged: "Waiting" };
const LAB_STATUS_CYCLE = { Ordered: "Sample Collected", "Sample Collected": "Processing", Processing: "Report Ready", "Report Ready": "Ordered" };
const SCAN_STATUS_CYCLE = { Ordered: "Scheduled", Scheduled: "Scan Done", "Scan Done": "Report Ready", "Report Ready": "Ordered" };
const CLAIM_STATUS_CYCLE = { "Pre-Authorization": "Submitted", Submitted: "Under Review", "Under Review": "Approved", Approved: "Settled", Settled: "Pre-Authorization" };
const PROCUREMENT_CYCLE = { Requested: "Approved", Approved: "Ordered", Ordered: "Received" };
const DOSE_SLOTS = ["08:00 AM", "12:00 PM", "04:00 PM", "08:00 PM"];

let currentPatientDeptFilter = "All";
let currentStaffDeptFilter = "All";

// ---------- Date helpers ----------
function isoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function todayISO() { return isoDate(new Date()); }
function formatDateLong(iso) {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" });
}
function formatDateShort(iso) {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
function formatTime12(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}
function currency(n) { return "₹" + n.toLocaleString("en-IN"); }

// ---------- localStorage ----------
function load(key, fallback) {
  const raw = localStorage.getItem(key);
  return raw !== null ? JSON.parse(raw) : fallback;
}
function save(key, value) { localStorage.setItem(key, JSON.stringify(value)); }

// ---------- Avatar helpers ----------
function initials(name) { return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase(); }
function avatarColor(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}
function statusClass(s) { return s.toLowerCase().replace(/\s+/g, "_"); }

// ---------- Seeding ----------
function seedPatientsIfEmpty() {
  if (localStorage.getItem(PATIENTS_KEY) !== null) return;
  const seed = [
    { name: "Anjali Verma", age: 34, gender: "Female", phone: "98200 11234", department: "Cardiology", type: "IPD", status: "Active" },
    { name: "Rohit Deshmukh", age: 45, gender: "Male", phone: "98200 22345", department: "Orthopedics", type: "IPD", status: "Active" },
    { name: "Sneha Kulkarni", age: 8, gender: "Female", phone: "98200 33456", department: "Pediatrics", type: "OPD", status: "Active" },
    { name: "Manoj Tiwari", age: 61, gender: "Male", phone: "98200 44567", department: "General Medicine", type: "OPD", status: "Active" },
    { name: "Priya Nair", age: 29, gender: "Female", phone: "98200 55678", department: "ENT", type: "OPD", status: "Active" },
    { name: "Suresh Iyer", age: 52, gender: "Male", phone: "98200 66789", department: "Cardiology", type: "IPD", status: "Active" },
    { name: "Kavita Rao", age: 40, gender: "Female", phone: "98200 77890", department: "General Medicine", type: "OPD", status: "Discharged" },
    { name: "Arvind Menon", age: 67, gender: "Male", phone: "98200 88901", department: "Orthopedics", type: "OPD", status: "Discharged" },
    { name: "Divya Pillai", age: 3, gender: "Female", phone: "98200 99012", department: "Pediatrics", type: "IPD", status: "Active" },
    { name: "Karan Malhotra", age: 38, gender: "Male", phone: "98200 10123", department: "ENT", type: "OPD", status: "Active" },
  ].map((p, i) => ({ id: "PT-" + (1001 + i), registeredDate: isoDate(new Date(Date.now() - (30 - i * 3) * 86400000)), ...p }));
  save(PATIENTS_KEY, seed);
}

function seedAppointmentsIfEmpty() {
  if (localStorage.getItem(APPTS_KEY) !== null) return;
  const today = todayISO();
  const seed = [
    { patientName: "Manoj Tiwari", doctorId: "DR-1", doctorName: "Dr. Neha Kapoor", time: "09:30", status: "Completed" },
    { patientName: "Priya Nair", doctorId: "DR-5", doctorName: "Dr. Vikram Shetty", time: "10:00", status: "Completed" },
    { patientName: "Karan Malhotra", doctorId: "DR-5", doctorName: "Dr. Vikram Shetty", time: "10:45", status: "In Consultation" },
    { patientName: "Sneha Kulkarni", doctorId: "DR-4", doctorName: "Dr. Ritu Bhandari", time: "11:15", status: "Waiting" },
    { patientName: "Fatima Sheikh", doctorId: "DR-1", doctorName: "Dr. Neha Kapoor", time: "11:45", status: "Waiting" },
    { patientName: "Ajay Chawla", doctorId: "DR-2", doctorName: "Dr. Arjun Bose", time: "12:30", status: "Waiting" },
  ].map((a, i) => ({ id: "APT-" + (1 + i), date: today, ...a }));
  save(APPTS_KEY, seed);
}

function seedStaffIfEmpty() {
  if (localStorage.getItem(STAFF_KEY) !== null) return;
  const seed = [
    { name: "Dr. Neha Kapoor", role: "Senior Consultant", department: "General Medicine", phone: "98300 11111", onDuty: true },
    { name: "Dr. Arjun Bose", role: "Cardiologist", department: "Cardiology", phone: "98300 22222", onDuty: true },
    { name: "Dr. Sameer Qureshi", role: "Orthopedic Surgeon", department: "Orthopedics", phone: "98300 33333", onDuty: false },
    { name: "Dr. Ritu Bhandari", role: "Pediatrician", department: "Pediatrics", phone: "98300 44444", onDuty: true },
    { name: "Dr. Vikram Shetty", role: "ENT Specialist", department: "ENT", phone: "98300 55555", onDuty: true },
    { name: "Nurse Lakshmi Pillai", role: "Head Nurse", department: "Nursing", phone: "98300 66666", onDuty: true },
    { name: "Nurse Ramesh Yadav", role: "Staff Nurse", department: "Nursing", phone: "98300 77777", onDuty: false },
    { name: "Dr. Farah Ansari", role: "Cardiologist", department: "Cardiology", phone: "98300 88888", onDuty: false },
  ].map((s, i) => ({ id: "DR-" + (1 + i), ...s }));
  save(STAFF_KEY, seed);
}

function seedBedsIfEmpty() {
  if (localStorage.getItem(BEDS_KEY) !== null) return;
  const occupantNames = ["Anjali Verma", "Rohit Deshmukh", "Suresh Iyer", "Divya Pillai", "Meena Kulkarni", "Ashok Reddy", "Farida Khan", "Vinod Prabhu", "Geeta Sharma", "Nikhil Joshi", "Sunita Rane", "Om Prakash", "Leela Menon", "Ravi Kumar"];
  let n = 0;
  const state = {};
  WARDS.forEach((ward) => {
    state[ward.name] = Array.from({ length: ward.beds }, (_, i) => {
      const occupied = Math.random() < 0.5;
      const bed = { no: i + 1, patientName: null, admittedDate: null };
      if (occupied && n < occupantNames.length) {
        bed.patientName = occupantNames[n++];
        bed.admittedDate = isoDate(new Date(Date.now() - Math.floor(Math.random() * 5) * 86400000));
      }
      return bed;
    });
  });
  save(BEDS_KEY, state);
}

// ---------- GST computation ----------
function financialYear(date) {
  const y = date.getFullYear(), m = date.getMonth(); // 0=Jan
  const startYear = m >= 3 ? y : y - 1; // FY starts April
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}
function computeInvoiceItems(keys) {
  return keys.map((key) => {
    const src = GST_LINE_ITEMS.find((i) => i.key === key);
    const cgst = src.gstRate ? round2((src.amount * src.gstRate) / 2 / 100) : 0;
    const sgst = cgst;
    return { key: src.key, label: src.label, hsn: src.hsn, taxableValue: src.amount, gstRate: src.gstRate, cgst, sgst, exemptNote: src.exemptNote, lineTotal: round2(src.amount + cgst + sgst) };
  });
}
function round2(n) { return Math.round(n * 100) / 100; }
function computeInvoiceTotals(items) {
  const exemptTotal = items.filter((i) => i.gstRate === 0).reduce((s, i) => s + i.taxableValue, 0);
  const taxableBase = items.filter((i) => i.gstRate > 0).reduce((s, i) => s + i.taxableValue, 0);
  const cgst = items.reduce((s, i) => s + i.cgst, 0);
  const sgst = items.reduce((s, i) => s + i.sgst, 0);
  const grandTotal = round2(exemptTotal + taxableBase + cgst + sgst);
  return { exemptTotal, taxableBase, cgst: round2(cgst), sgst: round2(sgst), grandTotal };
}
function nextInvoiceNo(existing, date) {
  const fy = financialYear(date);
  const seq = existing.filter((i) => i.invoiceNo && i.invoiceNo.includes(fy)).length + 1;
  return `MC/${fy}/${String(seq).padStart(6, "0")}`;
}

function seedInvoicesIfEmpty() {
  if (localStorage.getItem(INVOICES_KEY) !== null) return;
  const T = Date.now();
  const seed = [
    { patientName: "Manoj Tiwari", keys: ["consult"], status: "Paid", daysAgo: 1 },
    { patientName: "Anjali Verma", keys: ["consult", "room_private", "lab"], status: "Pending", daysAgo: 0 },
    { patientName: "Priya Nair", keys: ["consult", "pharmacy"], status: "Paid", daysAgo: 2 },
    { patientName: "Rohit Deshmukh", keys: ["room_general", "procedure", "consumables"], status: "Pending", daysAgo: 0 },
    { patientName: "Kavita Rao", keys: ["consult", "lab"], status: "Paid", daysAgo: 4 },
    { patientName: "Karan Malhotra", keys: ["consult"], status: "Pending", daysAgo: 0 },
  ].map((inv, i) => {
    const items = computeInvoiceItems(inv.keys);
    const totals = computeInvoiceTotals(items);
    const date = isoDate(new Date(T - inv.daysAgo * 86400000));
    return {
      id: "INV-" + (5001 + i),
      invoiceNo: `MC/${financialYear(new Date(T - inv.daysAgo * 86400000))}/${String(i + 1).padStart(6, "0")}`,
      patientName: inv.patientName,
      items, ...totals,
      status: inv.status,
      date,
    };
  });
  save(INVOICES_KEY, seed);
}

function seedPharmacyIfEmpty() {
  if (localStorage.getItem(PHARMACY_KEY) !== null) return;
  const seed = [
    { name: "Paracetamol 500mg", category: "Analgesic", stock: 420, reorder: 100 },
    { name: "Amoxicillin 250mg", category: "Antibiotic", stock: 60, reorder: 80 },
    { name: "Povidone Iodine", category: "Antiseptic", stock: 15, reorder: 30 },
    { name: "Atorvastatin 10mg", category: "Cardiac", stock: 210, reorder: 50 },
    { name: "Vitamin D3", category: "Supplement", stock: 0, reorder: 40 },
    { name: "Azithromycin 500mg", category: "Antibiotic", stock: 95, reorder: 60 },
    { name: "Ibuprofen 400mg", category: "Analgesic", stock: 180, reorder: 70 },
    { name: "Metoprolol 25mg", category: "Cardiac", stock: 38, reorder: 50 },
  ].map((m, i) => ({ id: "MED-" + (1 + i), ...m }));
  save(PHARMACY_KEY, seed);
}

function seedEmergencyIfEmpty() {
  if (localStorage.getItem(EMERGENCY_KEY) !== null) return;
  const seed = [
    { name: "Ramesh Bhosale", priority: "Critical", complaint: "Chest pain, suspected MI", status: "In Treatment" },
    { name: "Nisha Pandey", priority: "Serious", complaint: "Fracture — left forearm", status: "Waiting" },
    { name: "Suraj Thakur", priority: "Normal", complaint: "High fever, dehydration", status: "Waiting" },
    { name: "Alia Farooqui", priority: "Serious", complaint: "Deep laceration — right hand", status: "Discharged" },
  ].map((e, i) => ({ id: "ER-" + (1 + i), time: todayISO(), ...e }));
  save(EMERGENCY_KEY, seed);
}

function seedLabOrdersIfEmpty() {
  if (localStorage.getItem(LAB_KEY) !== null) return;
  const seed = [
    { patientName: "Manoj Tiwari", test: "Blood Sugar (Fasting)", critical: false, status: "Report Ready" },
    { patientName: "Anjali Verma", test: "Lipid Profile", critical: false, status: "Processing" },
    { patientName: "Suresh Iyer", test: "Liver Function Test", critical: true, status: "Sample Collected" },
    { patientName: "Kavita Rao", test: "Complete Blood Count", critical: false, status: "Ordered" },
    { patientName: "Divya Pillai", test: "Thyroid Profile", critical: false, status: "Report Ready" },
  ].map((l, i) => ({ id: "LAB-" + (1 + i), date: todayISO(), ...l }));
  save(LAB_KEY, seed);
}

function seedScanOrdersIfEmpty() {
  if (localStorage.getItem(SCAN_KEY) !== null) return;
  const seed = [
    { patientName: "Rohit Deshmukh", type: "X-Ray", status: "Report Ready" },
    { patientName: "Suresh Iyer", type: "CT Scan", status: "Scan Done" },
    { patientName: "Priya Nair", type: "Ultrasound", status: "Scheduled" },
    { patientName: "Karan Malhotra", type: "MRI", status: "Ordered" },
  ].map((s, i) => ({ id: "RAD-" + (1 + i), date: todayISO(), ...s }));
  save(SCAN_KEY, seed);
}

function seedClaimsIfEmpty() {
  if (localStorage.getItem(CLAIMS_KEY) !== null) return;
  const seed = [
    { patientName: "Anjali Verma", insurer: "Star Health", amount: 45000, status: "Under Review" },
    { patientName: "Rohit Deshmukh", insurer: "ICICI Lombard", amount: 82000, status: "Pre-Authorization" },
    { patientName: "Suresh Iyer", insurer: "HDFC ERGO", amount: 120000, status: "Approved" },
    { patientName: "Divya Pillai", insurer: "Niva Bupa", amount: 36000, status: "Settled" },
    { patientName: "Manoj Tiwari", insurer: "CGHS", amount: 15000, status: "Rejected" },
  ].map((c, i) => ({ id: "CLM-" + (7001 + i), date: todayISO(), ...c }));
  save(CLAIMS_KEY, seed);
}

function seedInventoryIfEmpty() {
  if (localStorage.getItem(INVENTORY_KEY) !== null) return;
  const seed = [
    { name: "Surgical Gloves (Box)", category: "Consumables", stock: 340, reorder: 100, procurement: null },
    { name: "IV Cannula", category: "Consumables", stock: 45, reorder: 80, procurement: "Approved" },
    { name: "Sutures (Box)", category: "Surgical Items", stock: 12, reorder: 30, procurement: null },
    { name: "Ventilator", category: "Equipment", stock: 6, reorder: 2, procurement: null },
    { name: "Infusion Pump", category: "Equipment", stock: 1, reorder: 3, procurement: "Ordered" },
    { name: "Test Tubes (Pack)", category: "Lab Items", stock: 200, reorder: 60, procurement: null },
    { name: "Bed Linen (Set)", category: "General Supplies", stock: 0, reorder: 40, procurement: null },
  ].map((m, i) => ({ id: "INVT-" + (1 + i), ...m }));
  save(INVENTORY_KEY, seed);
}

// ---------- Dashboard ----------
function computeDashboardStats() {
  const patients = load(PATIENTS_KEY, []);
  const appts = load(APPTS_KEY, []).filter((a) => a.date === todayISO());
  const beds = load(BEDS_KEY, {});
  const invoices = load(INVOICES_KEY, []);

  let totalBeds = 0, occupiedBeds = 0;
  Object.values(beds).forEach((list) => list.forEach((b) => { totalBeds++; if (b.patientName) occupiedBeds++; }));

  const todayRevenue = invoices.filter((i) => i.date === todayISO()).reduce((s, i) => s + i.grandTotal, 0);
  const pendingBills = invoices.filter((i) => i.status === "Pending").length;

  return {
    totalPatients: patients.filter((p) => p.status === "Active").length,
    opdToday: appts.length,
    occupiedBeds, totalBeds,
    todayRevenue, pendingBills,
  };
}

// ---------- Alerts ----------
function computeAlerts() {
  const alerts = [];
  const beds = load(BEDS_KEY, {});
  const icu = beds["ICU"] || [];
  const icuFree = icu.filter((b) => !b.patientName).length;
  if (icuFree <= 1) alerts.push({ level: "crit", text: `Only ${icuFree} ICU bed${icuFree === 1 ? "" : "s"} available` });

  const claims = load(CLAIMS_KEY, []);
  const pendingClaimAmount = claims.filter((c) => ["Pre-Authorization", "Submitted", "Under Review"].includes(c.status)).reduce((s, c) => s + c.amount, 0);
  if (pendingClaimAmount > 0) alerts.push({ level: "warn", text: `${currency(pendingClaimAmount)} in insurance claims pending` });

  const labDelayed = load(LAB_KEY, []).filter((l) => l.status !== "Report Ready").length;
  if (labDelayed > 0) alerts.push({ level: "warn", text: `${labDelayed} lab report${labDelayed === 1 ? "" : "s"} not yet ready` });

  const lowPharmacy = load(PHARMACY_KEY, []).filter((m) => medStatus(m) !== "In Stock").length;
  if (lowPharmacy > 0) alerts.push({ level: "warn", text: `${lowPharmacy} pharmacy item${lowPharmacy === 1 ? "" : "s"} at or below reorder level` });

  const criticalLabs = load(LAB_KEY, []).filter((l) => l.critical && l.status !== "Report Ready").length;
  if (criticalLabs > 0) alerts.push({ level: "crit", text: `${criticalLabs} critical lab result${criticalLabs === 1 ? "" : "s"} awaiting doctor acknowledgement` });

  const pendingBills = load(INVOICES_KEY, []).filter((i) => i.status === "Pending").length;
  if (pendingBills > 0) alerts.push({ level: "info", text: `${pendingBills} invoice${pendingBills === 1 ? "" : "s"} pending payment` });

  const lowInventory = load(INVENTORY_KEY, []).filter((m) => m.stock <= m.reorder).length;
  if (lowInventory > 0) alerts.push({ level: "warn", text: `${lowInventory} inventory item${lowInventory === 1 ? "" : "s"} below reorder level` });

  return alerts;
}

function renderAlerts() {
  const alerts = computeAlerts();
  const el = document.getElementById("dashAlerts");
  el.innerHTML = alerts.length
    ? alerts.map((a) => `<div class="alert-row"><span class="alert-dot ${a.level}"></span>${a.text}</div>`).join("")
    : `<div class="empty-state">All clear — nothing needs attention right now.</div>`;
}

function countUpEl(el, to, fmt) {
  if (!el) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = fmt(to); return; }
  let t0 = null;
  const step = (t) => { t0 = t0 || t; const p = Math.min(1, (t - t0) / 900); el.textContent = fmt(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
const SPARK = '<svg class="spark" viewBox="0 0 200 26" preserveAspectRatio="none"><path d="M0 18 L40 18 L48 14 L56 18 L70 18 L76 20 L82 4 L88 24 L94 18 L130 18 L140 12 L150 18 L200 18"/></svg>';
function renderDashboard() {
  renderAlerts();
  const s = computeDashboardStats();
  document.getElementById("dashStats").innerHTML = `
    <div class="stat-card"><div class="stat-label"><svg class="icon"><use href="#icon-users"/></svg> Active Patients</div><div class="stat-value" data-count="${s.totalPatients}">${s.totalPatients}</div>${SPARK}</div>
    <div class="stat-card"><div class="stat-label"><svg class="icon"><use href="#icon-calendar"/></svg> OPD Today</div><div class="stat-value" data-count="${s.opdToday}">${s.opdToday}</div>${SPARK}</div>
    <div class="stat-card"><div class="stat-label"><svg class="icon"><use href="#icon-bed"/></svg> IPD Occupancy</div><div class="stat-value">${s.occupiedBeds}/${s.totalBeds}</div><div class="stat-sub">${s.totalBeds ? Math.round((s.occupiedBeds / s.totalBeds) * 100) : 0}% full</div><div class="occ-bar"><i data-w="${s.totalBeds ? (s.occupiedBeds / s.totalBeds) * 100 : 0}"></i></div></div>
    <div class="stat-card"><div class="stat-label"><svg class="icon"><use href="#icon-cash"/></svg> Today's Revenue</div><div class="stat-value" data-count="${s.todayRevenue}" data-cur="1">${currency(s.todayRevenue)}</div>${SPARK}</div>
    <div class="stat-card"><div class="stat-label"><svg class="icon"><use href="#icon-flask"/></svg> Pending Bills</div><div class="stat-value" data-count="${s.pendingBills}">${s.pendingBills}</div>${SPARK}</div>`;
  document.querySelectorAll("#dashStats [data-count]").forEach((el) => {
    const to = Number(el.dataset.count) || 0;
    countUpEl(el, to, el.dataset.cur ? (v) => currency(Math.round(v)) : (v) => String(Math.round(v)));
  });
  requestAnimationFrame(() => requestAnimationFrame(() => document.querySelectorAll("#dashStats .occ-bar i").forEach((i) => { i.style.width = i.dataset.w + "%"; })));

  const appts = load(APPTS_KEY, []).filter((a) => a.date === todayISO()).slice(0, 4);
  const apptHtml = appts.length
    ? appts.map((a) => `
      <div style="display:flex; justify-content:space-between; align-items:center; padding:14px 22px; border-top:1px solid var(--border);">
        <div><div style="font-weight:600; font-size:0.9rem;">${a.patientName}</div><div style="font-size:0.8rem; color:var(--ink-soft);">${a.doctorName} · ${formatTime12(a.time)}</div></div>
        <span class="status-pill ${statusClass(a.status)}">${a.status}</span>
      </div>`).join("")
    : `<div class="empty-state">No appointments today.</div>`;
  document.getElementById("dashAppointmentsPreview").innerHTML = apptHtml;

  const patients = load(PATIENTS_KEY, []).filter((p) => p.type === "IPD" && p.status === "Active").slice(0, 4);
  const admHtml = patients.length
    ? patients.map((p) => `
      <div style="display:flex; justify-content:space-between; align-items:center; padding:14px 22px; border-top:1px solid var(--border);">
        <div><div style="font-weight:600; font-size:0.9rem;">${p.name}</div><div style="font-size:0.8rem; color:var(--ink-soft);">${p.department}</div></div>
        <span class="status-pill teal">IPD</span>
      </div>`).join("")
    : `<div class="empty-state">No active admissions.</div>`;
  document.getElementById("dashAdmissionsPreview").innerHTML = admHtml;
}

// ---------- Patients ----------
function renderPatientDeptFilters() {
  const patients = load(PATIENTS_KEY, []);
  const depts = ["All", ...new Set(patients.map((p) => p.department))];
  const wrap = document.getElementById("deptFilters");
  wrap.innerHTML = depts.map((d) => `<button class="filter-pill ${d === currentPatientDeptFilter ? "active" : ""}" data-dept="${d}">${d}</button>`).join("");
  wrap.querySelectorAll(".filter-pill").forEach((btn) =>
    btn.addEventListener("click", () => { currentPatientDeptFilter = btn.dataset.dept; renderPatients(); })
  );
}

function renderPatients() {
  renderPatientDeptFilters();
  const patients = load(PATIENTS_KEY, []);
  const filtered = currentPatientDeptFilter === "All" ? patients : patients.filter((p) => p.department === currentPatientDeptFilter);
  const grid = document.getElementById("patientGrid");
  if (!filtered.length) { grid.innerHTML = `<div class="empty-state">No patients in this department yet.</div>`; return; }
  grid.innerHTML = filtered.map((p) => `
    <div class="entity-card">
      <div class="entity-top">
        <span class="avatar" style="background:${avatarColor(p.name)}">${initials(p.name)}</span>
        <div><div class="entity-name">${p.name}</div><div class="entity-sub">${p.age}y · ${p.gender}</div></div>
      </div>
      <div class="entity-meta">
        <span class="dept-pill">${p.department}</span>
        <span class="status-pill ${statusClass(p.type)}">${p.type}</span>
        <span class="status-pill ${statusClass(p.status)}">${p.status}</span>
      </div>
    </div>`).join("");
}

function handlePatientFormSubmit(e) {
  e.preventDefault();
  const name = document.getElementById("ptName").value.trim();
  const age = Number(document.getElementById("ptAge").value);
  const gender = document.getElementById("ptGender").value;
  const phone = document.getElementById("ptPhone").value.trim();
  const department = document.getElementById("ptDept").value;
  const type = document.getElementById("ptType").value;
  if (!name || !phone) { showToast("Please fill in all fields"); return; }
  const patients = load(PATIENTS_KEY, []);
  const id = "PT-" + (1001 + patients.length + Math.floor(Math.random() * 900));
  patients.push({ id, name, age, gender, phone, department, type, status: "Active", registeredDate: todayISO() });
  save(PATIENTS_KEY, patients);
  document.getElementById("patientForm").reset();
  document.getElementById("addPatientForm").classList.remove("open");
  currentPatientDeptFilter = "All";
  renderPatients();
  renderDashboard();
  showToast(`${name} registered as ${type} patient`);
}

// ---------- Appointments ----------
function populateDoctorSelect() {
  const select = document.getElementById("apptDoctor");
  const staff = load(STAFF_KEY, []).filter((s) => s.department !== "Nursing");
  select.innerHTML = staff.map((s) => `<option value="${s.id}">${s.name} — ${s.department}</option>`).join("");
}

function renderAppointments() {
  document.getElementById("apptDateLabel").textContent = formatDateLong(todayISO()) + " · click a status pill to advance the queue.";
  const appts = load(APPTS_KEY, []).filter((a) => a.date === todayISO()).sort((a, b) => a.time.localeCompare(b.time));
  const table = document.getElementById("apptTable");
  if (!appts.length) { table.innerHTML = `<tbody><tr><td class="empty-state">No appointments booked today.</td></tr></tbody>`; return; }
  const header = `<tr><th>Time</th><th>Patient</th><th>Doctor</th><th>Status</th></tr>`;
  const rows = appts.map((a) => `
    <tr>
      <td class="mono">${formatTime12(a.time)}</td>
      <td><div class="row-name">${a.patientName}</div></td>
      <td>${a.doctorName}</td>
      <td><button class="status-pill ${statusClass(a.status)}" style="border:0;" data-appt="${a.id}">${a.status}</button></td>
    </tr>`).join("");
  table.innerHTML = `<thead>${header}</thead><tbody>${rows}</tbody>`;
  table.querySelectorAll("[data-appt]").forEach((btn) => btn.addEventListener("click", () => cycleApptStatus(btn.dataset.appt)));
}

function cycleApptStatus(id) {
  const appts = load(APPTS_KEY, []);
  const appt = appts.find((a) => a.id === id);
  if (!appt) return;
  appt.status = APPT_STATUS_CYCLE[appt.status] || "Waiting";
  save(APPTS_KEY, appts);
  renderAppointments();
  renderDashboard();
}

function handleApptFormSubmit(e) {
  e.preventDefault();
  const patientName = document.getElementById("apptPatient").value.trim();
  const doctorSelect = document.getElementById("apptDoctor");
  const doctorId = doctorSelect.value;
  const doctorName = doctorSelect.options[doctorSelect.selectedIndex]?.textContent.split(" — ")[0] || "";
  const time = document.getElementById("apptTime").value;
  if (!patientName || !doctorId || !time) { showToast("Please fill in all fields"); return; }
  const appts = load(APPTS_KEY, []);
  const id = "APT-" + (appts.length + 1 + Math.floor(Math.random() * 900));
  appts.push({ id, patientName, doctorId, doctorName, time, status: "Waiting", date: todayISO() });
  save(APPTS_KEY, appts);
  document.getElementById("apptForm").reset();
  document.getElementById("addApptForm").classList.remove("open");
  renderAppointments();
  renderDashboard();
  showToast(`Appointment booked for ${patientName}`);
}

// ---------- Beds ----------
function renderBeds() {
  const beds = load(BEDS_KEY, {});
  const container = document.getElementById("wardGrids");
  container.innerHTML = WARDS.map((ward) => {
    const list = beds[ward.name] || [];
    const occ = list.filter((b) => b.patientName).length;
    const cards = list.map((b) => {
      const occupied = !!b.patientName;
      return `
        <div class="bed-card ${occupied ? "occupied" : "vacant"}" data-ward="${ward.name}" data-bed="${b.no}">
          <div class="bed-no">Bed ${b.no}</div>
          <svg class="bed-ico" viewBox="0 0 40 30" aria-hidden="true"><path d="M3 25V6M3 18h34v7M37 18v-4a4 4 0 0 0-4-4H17v8"/><circle cx="10" cy="13" r="3"/></svg>
          ${occupied ? `<div class="bed-patient">${b.patientName}</div>` : ""}
          <div class="bed-status">${occupied ? "Occupied" : "Vacant"}</div>
        </div>`;
    }).join("");
    return `
      <div class="ward-block">
        <div class="ward-title"><h4>${ward.name}</h4><span class="occ"><i><b style="width:${list.length ? (occ / list.length) * 100 : 0}%"></b></i>${occ}/${list.length} occupied</span></div>
        <div class="bed-grid">${cards}</div>
      </div>`;
  }).join("");

  container.querySelectorAll(".bed-card").forEach((card) =>
    card.addEventListener("click", () => toggleBed(card.dataset.ward, Number(card.dataset.bed)))
  );
}

function toggleBed(wardName, bedNo) {
  const beds = load(BEDS_KEY, {});
  const bed = beds[wardName].find((b) => b.no === bedNo);
  if (bed.patientName) {
    if (!confirm(`Discharge ${bed.patientName} from ${wardName}, Bed ${bedNo}?`)) return;
    const name = bed.patientName;
    bed.patientName = null;
    bed.admittedDate = null;
    save(BEDS_KEY, beds);
    showToast(`${name} discharged from ${wardName}`);
  } else {
    const name = prompt(`Admit patient to ${wardName}, Bed ${bedNo} — enter patient name:`);
    if (!name || !name.trim()) return;
    bed.patientName = name.trim().replace(/</g, "‹").replace(/>/g, "›");
    bed.admittedDate = todayISO();
    save(BEDS_KEY, beds);
    showToast(`${bed.patientName} admitted to ${wardName}`);
  }
  renderBeds();
  renderDashboard();
}

// ---------- Billing (GST) ----------
function renderInvoiceLineItems() {
  const wrap = document.getElementById("invoiceLineItems");
  wrap.innerHTML = GST_LINE_ITEMS.map((item) => `
    <label class="checkbox-row">
      <input type="checkbox" data-key="${item.key}" value="${item.label}">
      ${item.label} <span style="color:var(--ink-soft); font-size:0.78rem;">${item.gstRate ? `(GST ${item.gstRate}%)` : "(Exempt)"}</span>
      <span class="amt">${currency(item.amount)}</span>
    </label>`).join("");
  wrap.querySelectorAll("input[type=checkbox]").forEach((cb) => cb.addEventListener("change", updateInvoiceTotal));
  updateInvoiceTotal();
}

function updateInvoiceTotal() {
  const checked = [...document.querySelectorAll("#invoiceLineItems input:checked")].map((cb) => cb.dataset.key);
  const totals = computeInvoiceTotals(computeInvoiceItems(checked));
  document.getElementById("invoiceTotal").textContent = currency(totals.grandTotal);
}

function renderInvoices() {
  const invoices = [...load(INVOICES_KEY, [])].sort((a, b) => (a.date < b.date ? 1 : -1));
  const table = document.getElementById("invoiceTable");
  if (!invoices.length) { table.innerHTML = `<tbody><tr><td class="empty-state">No invoices yet.</td></tr></tbody>`; return; }
  const header = `<tr><th>Invoice No.</th><th>Patient</th><th>Items</th><th>Total (incl. GST)</th><th>Date</th><th>Status</th><th></th></tr>`;
  const rows = invoices.map((inv) => `
    <tr>
      <td class="mono">${inv.invoiceNo}</td>
      <td><div class="row-name">${inv.patientName}</div></td>
      <td class="wrap-cell" style="color:var(--ink-soft); font-size:0.85rem;">${inv.items.map((i) => i.label).join(", ")}</td>
      <td class="mono">${currency(inv.grandTotal)}</td>
      <td>${formatDateShort(inv.date)}</td>
      <td><span class="status-pill ${statusClass(inv.status)}">${inv.status}</span></td>
      <td style="display:flex; gap:8px;">
        <button class="btn btn-outline btn-sm" data-view="${inv.id}">View</button>
        ${inv.status === "Pending" ? `<button class="btn btn-outline btn-sm" data-pay="${inv.id}">Mark Paid</button>` : ""}
      </td>
    </tr>`).join("");
  table.innerHTML = `<thead>${header}</thead><tbody>${rows}</tbody>`;
  table.querySelectorAll("[data-pay]").forEach((btn) => btn.addEventListener("click", () => markInvoicePaid(btn.dataset.pay)));
  table.querySelectorAll("[data-view]").forEach((btn) => btn.addEventListener("click", () => openInvoiceView(btn.dataset.view)));
}

function markInvoicePaid(id) {
  const invoices = load(INVOICES_KEY, []);
  const inv = invoices.find((i) => i.id === id);
  if (!inv) return;
  inv.status = "Paid";
  save(INVOICES_KEY, invoices);
  renderInvoices();
  renderDashboard();
  showToast(`${inv.invoiceNo} marked as paid`);
}

function openInvoiceView(id) {
  const inv = load(INVOICES_KEY, []).find((i) => i.id === id);
  if (!inv) return;
  const rows = inv.items.map((it, i) => `
    <tr>
      <td>${i + 1}</td>
      <td class="wrap-cell">${it.label}${it.exemptNote ? `<br><span style="color:var(--ink-soft); font-size:0.72rem;">${it.exemptNote}</span>` : ""}</td>
      <td>${it.hsn}</td>
      <td class="num">${currency(it.taxableValue)}</td>
      <td class="num">${it.gstRate ? it.gstRate / 2 + "%" : "—"}</td>
      <td class="num">${it.cgst ? currency(it.cgst) : "—"}</td>
      <td class="num">${it.gstRate ? it.gstRate / 2 + "%" : "—"}</td>
      <td class="num">${it.sgst ? currency(it.sgst) : "—"}</td>
      <td class="num">${currency(it.lineTotal)}</td>
    </tr>`).join("");
  document.getElementById("gstInvoiceView").innerHTML = `
    <div class="gst-head">
      <div>
        <h3>${HOSPITAL_INFO.name}</h3>
        <div class="gst-org-meta">${HOSPITAL_INFO.address}<br>GSTIN: ${HOSPITAL_INFO.gstin} · Ph: ${HOSPITAL_INFO.phone}<br>${HOSPITAL_INFO.email}</div>
      </div>
      <div class="gst-title">
        <span class="tag">${inv.status}</span>
        <div style="font-family:var(--font-mono); font-weight:700;">${inv.invoiceNo}</div>
        <div style="font-size:0.8rem; color:var(--ink-soft);">${formatDateShort(inv.date)}</div>
      </div>
    </div>
    <div class="gst-meta-grid">
      <div><div class="lbl">Bill To</div>${inv.patientName}</div>
      <div><div class="lbl">Place of Supply</div>Maharashtra (27)</div>
      <div><div class="lbl">Reverse Charge</div>No</div>
    </div>
    <div class="table-wrap">
      <table class="gst-table">
        <thead><tr><th>#</th><th>Description</th><th>HSN/SAC</th><th>Taxable Value</th><th>CGST %</th><th>CGST Amt</th><th>SGST %</th><th>SGST Amt</th><th>Line Total</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <div class="gst-totals">
      <div class="row"><span>Exempt Value (Healthcare Services)</span><span>${currency(inv.exemptTotal)}</span></div>
      <div class="row"><span>Taxable Value</span><span>${currency(inv.taxableBase)}</span></div>
      <div class="row"><span>CGST</span><span>${currency(inv.cgst)}</span></div>
      <div class="row"><span>SGST</span><span>${currency(inv.sgst)}</span></div>
      <div class="row grand"><span>Grand Total</span><span>${currency(inv.grandTotal)}</span></div>
    </div>
    <div class="gst-note">Healthcare services (SAC 9993) provided by this clinical establishment are exempt from GST under Notification 12/2017-Central Tax (Rate). Room rent above ₹5,000/day and non-clinical items (pharmacy, consumables) are taxed as applicable. This is a system-generated demo invoice and does not require a signature.</div>`;
  document.getElementById("gstInvoiceViewPanel").style.display = "block";
  document.getElementById("gstInvoiceViewPanel").scrollIntoView({ behavior: "smooth", block: "start" });
}

function handleInvoiceFormSubmit(e) {
  e.preventDefault();
  const patientName = document.getElementById("invPatient").value.trim();
  const keys = [...document.querySelectorAll("#invoiceLineItems input:checked")].map((cb) => cb.dataset.key);
  if (!patientName || !keys.length) { showToast("Add a patient name and at least one line item"); return; }
  const items = computeInvoiceItems(keys);
  const totals = computeInvoiceTotals(items);
  const invoices = load(INVOICES_KEY, []);
  const date = todayISO();
  const id = "INV-" + (5001 + invoices.length + Math.floor(Math.random() * 900));
  invoices.push({ id, invoiceNo: nextInvoiceNo(invoices, new Date()), patientName, items, ...totals, status: "Pending", date });
  save(INVOICES_KEY, invoices);
  document.getElementById("invoiceForm").reset();
  document.getElementById("addInvoiceForm").classList.remove("open");
  renderInvoiceLineItems();
  renderInvoices();
  renderDashboard();
  showToast(`Invoice generated for ${patientName}`);
}

// ---------- Staff ----------
function renderStaffDeptFilters() {
  const staff = load(STAFF_KEY, []);
  const depts = ["All", ...new Set(staff.map((s) => s.department))];
  const wrap = document.getElementById("staffDeptFilters");
  wrap.innerHTML = depts.map((d) => `<button class="filter-pill ${d === currentStaffDeptFilter ? "active" : ""}" data-dept="${d}">${d}</button>`).join("");
  wrap.querySelectorAll(".filter-pill").forEach((btn) =>
    btn.addEventListener("click", () => { currentStaffDeptFilter = btn.dataset.dept; renderStaff(); })
  );
}

function renderStaff() {
  renderStaffDeptFilters();
  const staff = load(STAFF_KEY, []);
  const filtered = currentStaffDeptFilter === "All" ? staff : staff.filter((s) => s.department === currentStaffDeptFilter);
  const grid = document.getElementById("staffGrid");
  if (!filtered.length) { grid.innerHTML = `<div class="empty-state">No staff in this department yet.</div>`; return; }
  grid.innerHTML = filtered.map((s) => `
    <div class="entity-card">
      <div class="entity-top">
        <span class="avatar" style="background:${avatarColor(s.name)}">${initials(s.name)}</span>
        <div><div class="entity-name">${s.name}</div><div class="entity-sub">${s.role}</div></div>
      </div>
      <div class="entity-meta">
        <span class="dept-pill">${s.department}</span>
        <button class="status-pill ${s.onDuty ? "on_duty" : "off_duty"}" style="border:0;" data-toggle-duty="${s.id}">${s.onDuty ? "On Duty" : "Off Duty"}</button>
      </div>
    </div>`).join("");
  grid.querySelectorAll("[data-toggle-duty]").forEach((btn) => btn.addEventListener("click", () => toggleDuty(btn.dataset.toggleDuty)));
}

function toggleDuty(id) {
  const staff = load(STAFF_KEY, []);
  const s = staff.find((x) => x.id === id);
  if (!s) return;
  s.onDuty = !s.onDuty;
  save(STAFF_KEY, staff);
  renderStaff();
}

function handleStaffFormSubmit(e) {
  e.preventDefault();
  const name = document.getElementById("stfName").value.trim();
  const role = document.getElementById("stfRole").value.trim();
  const department = document.getElementById("stfDept").value;
  const phone = document.getElementById("stfPhone").value.trim();
  if (!name || !role || !phone) { showToast("Please fill in all fields"); return; }
  const staff = load(STAFF_KEY, []);
  const id = "DR-" + (staff.length + 1 + Math.floor(Math.random() * 900));
  staff.push({ id, name, role, department, phone, onDuty: true });
  save(STAFF_KEY, staff);
  document.getElementById("staffForm").reset();
  document.getElementById("addStaffForm").classList.remove("open");
  currentStaffDeptFilter = "All";
  renderStaff();
  populateDoctorSelect();
  showToast(`${name} added to staff`);
}

// ---------- Pharmacy ----------
function medStatus(m) {
  if (m.stock === 0) return "Out of Stock";
  if (m.stock <= m.reorder) return "Low Stock";
  return "In Stock";
}

function renderPharmacy() {
  const meds = load(PHARMACY_KEY, []);
  const table = document.getElementById("pharmacyTable");
  if (!meds.length) { table.innerHTML = `<tbody><tr><td class="empty-state">No medicines in stock.</td></tr></tbody>`; return; }
  const header = `<tr><th>Medicine</th><th>Category</th><th>Stock</th><th>Reorder Level</th><th>Status</th><th></th></tr>`;
  const rows = meds.map((m) => `
    <tr>
      <td><div class="row-name">${m.name}</div></td>
      <td>${m.category}</td>
      <td class="mono">${m.stock}</td>
      <td class="mono">${m.reorder}</td>
      <td><span class="status-pill ${statusClass(medStatus(m))}">${medStatus(m)}</span></td>
      <td style="display:flex; gap:8px;">
        <button class="btn btn-outline btn-sm" data-dispense="${m.id}">Dispense 10</button>
        <button class="btn btn-outline btn-sm" data-restock="${m.id}">Restock +50</button>
      </td>
    </tr>`).join("");
  table.innerHTML = `<thead>${header}</thead><tbody>${rows}</tbody>`;
  table.querySelectorAll("[data-dispense]").forEach((btn) => btn.addEventListener("click", () => adjustStock(btn.dataset.dispense, -10)));
  table.querySelectorAll("[data-restock]").forEach((btn) => btn.addEventListener("click", () => adjustStock(btn.dataset.restock, 50)));
}

function adjustStock(id, delta) {
  const meds = load(PHARMACY_KEY, []);
  const m = meds.find((x) => x.id === id);
  if (!m) return;
  m.stock = Math.max(0, m.stock + delta);
  save(PHARMACY_KEY, meds);
  renderPharmacy();
  showToast(delta > 0 ? `${m.name} restocked` : `${m.name} dispensed`);
}

function handleMedFormSubmit(e) {
  e.preventDefault();
  const name = document.getElementById("medName").value.trim();
  const category = document.getElementById("medCategory").value;
  const stock = Number(document.getElementById("medStock").value);
  const reorder = Number(document.getElementById("medReorder").value);
  if (!name) { showToast("Please enter a medicine name"); return; }
  const meds = load(PHARMACY_KEY, []);
  const id = "MED-" + (meds.length + 1 + Math.floor(Math.random() * 900));
  meds.push({ id, name, category, stock, reorder });
  save(PHARMACY_KEY, meds);
  document.getElementById("medForm").reset();
  document.getElementById("addMedForm").classList.remove("open");
  renderPharmacy();
  showToast(`${name} added to pharmacy stock`);
}

// ---------- Emergency ----------
function renderEmergency() {
  const rows = [...load(EMERGENCY_KEY, [])].filter((e) => e.time === todayISO());
  const priorityOrder = { Critical: 0, Serious: 1, Normal: 2 };
  rows.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);
  const table = document.getElementById("emergencyTable");
  if (!rows.length) { table.innerHTML = `<tbody><tr><td class="empty-state">No emergency patients right now.</td></tr></tbody>`; return; }
  const header = `<tr><th>Patient</th><th>Priority</th><th>Complaint</th><th>Status</th></tr>`;
  const body = rows.map((e) => `
    <tr>
      <td><div class="row-name">${e.name}</div></td>
      <td><span class="status-pill ${statusClass(e.priority)}">${e.priority}</span></td>
      <td class="wrap-cell">${e.complaint}</td>
      <td><button class="status-pill ${statusClass(e.status)}" style="border:0;" data-er="${e.id}">${e.status}</button></td>
    </tr>`).join("");
  table.innerHTML = `<thead>${header}</thead><tbody>${body}</tbody>`;
  table.querySelectorAll("[data-er]").forEach((btn) => btn.addEventListener("click", () => cycleErStatus(btn.dataset.er)));
}
function cycleErStatus(id) {
  const rows = load(EMERGENCY_KEY, []);
  const r = rows.find((x) => x.id === id);
  if (!r) return;
  r.status = ER_STATUS_CYCLE[r.status] || "Waiting";
  save(EMERGENCY_KEY, rows);
  renderEmergency();
}
function handleEmergencyFormSubmit(e) {
  e.preventDefault();
  const name = document.getElementById("erName").value.trim();
  const priority = document.getElementById("erPriority").value;
  const complaint = document.getElementById("erComplaint").value.trim();
  if (!name || !complaint) { showToast("Please fill in all fields"); return; }
  const rows = load(EMERGENCY_KEY, []);
  const id = "ER-" + (rows.length + 1 + Math.floor(Math.random() * 900));
  rows.push({ id, name, priority, complaint, status: "Waiting", time: todayISO() });
  save(EMERGENCY_KEY, rows);
  document.getElementById("emergencyForm").reset();
  document.getElementById("addEmergencyForm").classList.remove("open");
  renderEmergency();
  showToast(`${name} registered — ${priority} priority`);
}

// ---------- Nursing ----------
function renderNursing() {
  const beds = load(BEDS_KEY, {});
  const today = todayISO();
  const doseState = load(NURSING_KEY, {});
  if (!doseState[today]) doseState[today] = {};

  const occupied = [];
  Object.entries(beds).forEach(([wardName, list]) => list.forEach((b) => { if (b.patientName) occupied.push({ wardName, ...b }); }));

  const grid = document.getElementById("nursingGrid");
  if (!occupied.length) { grid.innerHTML = `<div class="empty-state">No admitted patients to care for right now.</div>`; return; }
  grid.innerHTML = occupied.map((p) => {
    const bedKey = `${p.wardName}-${p.no}`;
    const doses = doseState[today][bedKey] || {};
    const doseRows = DOSE_SLOTS.map((slot) => {
      const done = !!doses[slot];
      return `<div class="dose-row"><span>${slot}</span><button class="dose-check ${done ? "done" : "pending"}" data-bed="${bedKey}" data-slot="${slot}"><svg class="icon" width="13" height="13"><use href="#icon-check"/></svg></button></div>`;
    }).join("");
    return `
      <div class="entity-card">
        <div class="entity-top">
          <span class="avatar" style="background:${avatarColor(p.patientName)}">${initials(p.patientName)}</span>
          <div><div class="entity-name">${p.patientName}</div><div class="entity-sub">${p.wardName} · Bed ${p.no}</div></div>
        </div>
        ${doseRows}
      </div>`;
  }).join("");
  grid.querySelectorAll("[data-bed]").forEach((btn) => btn.addEventListener("click", () => toggleDose(btn.dataset.bed, btn.dataset.slot)));
}
function toggleDose(bedKey, slot) {
  const today = todayISO();
  const doseState = load(NURSING_KEY, {});
  if (!doseState[today]) doseState[today] = {};
  if (!doseState[today][bedKey]) doseState[today][bedKey] = {};
  doseState[today][bedKey][slot] = !doseState[today][bedKey][slot];
  save(NURSING_KEY, doseState);
  renderNursing();
}

// ---------- Laboratory ----------
function renderLabOrders() {
  const rows = [...load(LAB_KEY, [])].sort((a, b) => (a.date < b.date ? 1 : -1));
  const table = document.getElementById("labTable");
  if (!rows.length) { table.innerHTML = `<tbody><tr><td class="empty-state">No lab orders yet.</td></tr></tbody>`; return; }
  const header = `<tr><th>Patient</th><th>Test</th><th>Ordered</th><th>Critical</th><th>Status</th></tr>`;
  const body = rows.map((l) => `
    <tr>
      <td><div class="row-name">${l.patientName}</div></td>
      <td>${l.test}</td>
      <td>${formatDateShort(l.date)}</td>
      <td>${l.critical ? `<span class="status-pill critical">Critical</span>` : "—"}</td>
      <td><button class="status-pill ${statusClass(l.status)}" style="border:0;" data-lab="${l.id}">${l.status}</button></td>
    </tr>`).join("");
  table.innerHTML = `<thead>${header}</thead><tbody>${body}</tbody>`;
  table.querySelectorAll("[data-lab]").forEach((btn) => btn.addEventListener("click", () => cycleLabStatus(btn.dataset.lab)));
}
function cycleLabStatus(id) {
  const rows = load(LAB_KEY, []);
  const r = rows.find((x) => x.id === id);
  if (!r) return;
  r.status = LAB_STATUS_CYCLE[r.status] || "Ordered";
  save(LAB_KEY, rows);
  renderLabOrders();
  renderDashboard();
}
function handleLabFormSubmit(e) {
  e.preventDefault();
  const patientName = document.getElementById("labPatient").value.trim();
  const test = document.getElementById("labTest").value;
  const critical = document.getElementById("labCritical").value === "yes";
  if (!patientName) { showToast("Please enter a patient name"); return; }
  const rows = load(LAB_KEY, []);
  const id = "LAB-" + (rows.length + 1 + Math.floor(Math.random() * 900));
  rows.push({ id, patientName, test, critical, status: "Ordered", date: todayISO() });
  save(LAB_KEY, rows);
  document.getElementById("labForm").reset();
  document.getElementById("addLabForm").classList.remove("open");
  renderLabOrders();
  renderDashboard();
  showToast(`${test} ordered for ${patientName}`);
}

// ---------- Radiology ----------
function renderScanOrders() {
  const rows = [...load(SCAN_KEY, [])].sort((a, b) => (a.date < b.date ? 1 : -1));
  const table = document.getElementById("scanTable");
  if (!rows.length) { table.innerHTML = `<tbody><tr><td class="empty-state">No scan orders yet.</td></tr></tbody>`; return; }
  const header = `<tr><th>Patient</th><th>Scan</th><th>Ordered</th><th>Status</th></tr>`;
  const body = rows.map((s) => `
    <tr>
      <td><div class="row-name">${s.patientName}</div></td>
      <td>${s.type}</td>
      <td>${formatDateShort(s.date)}</td>
      <td><button class="status-pill ${statusClass(s.status)}" style="border:0;" data-scan="${s.id}">${s.status}</button></td>
    </tr>`).join("");
  table.innerHTML = `<thead>${header}</thead><tbody>${body}</tbody>`;
  table.querySelectorAll("[data-scan]").forEach((btn) => btn.addEventListener("click", () => cycleScanStatus(btn.dataset.scan)));
}
function cycleScanStatus(id) {
  const rows = load(SCAN_KEY, []);
  const r = rows.find((x) => x.id === id);
  if (!r) return;
  r.status = SCAN_STATUS_CYCLE[r.status] || "Ordered";
  save(SCAN_KEY, rows);
  renderScanOrders();
}
function handleScanFormSubmit(e) {
  e.preventDefault();
  const patientName = document.getElementById("scanPatient").value.trim();
  const type = document.getElementById("scanType").value;
  if (!patientName) { showToast("Please enter a patient name"); return; }
  const rows = load(SCAN_KEY, []);
  const id = "RAD-" + (rows.length + 1 + Math.floor(Math.random() * 900));
  rows.push({ id, patientName, type, status: "Ordered", date: todayISO() });
  save(SCAN_KEY, rows);
  document.getElementById("scanForm").reset();
  document.getElementById("addScanForm").classList.remove("open");
  renderScanOrders();
  showToast(`${type} ordered for ${patientName}`);
}

// ---------- Insurance ----------
function renderClaims() {
  const claims = [...load(CLAIMS_KEY, [])].sort((a, b) => (a.date < b.date ? 1 : -1));
  const pending = claims.filter((c) => ["Pre-Authorization", "Submitted", "Under Review"].includes(c.status));
  const approved = claims.filter((c) => c.status === "Approved" || c.status === "Settled");
  const rejected = claims.filter((c) => c.status === "Rejected");
  document.getElementById("claimStats").innerHTML = `
    <div class="stat-card"><div class="stat-label"><svg class="icon"><use href="#icon-shield"/></svg> Pending Claims</div><div class="stat-value">${pending.length}</div></div>
    <div class="stat-card"><div class="stat-label"><svg class="icon"><use href="#icon-check"/></svg> Approved / Settled</div><div class="stat-value">${approved.length}</div></div>
    <div class="stat-card"><div class="stat-label"><svg class="icon"><use href="#icon-x"/></svg> Rejected</div><div class="stat-value">${rejected.length}</div></div>
    <div class="stat-card"><div class="stat-label"><svg class="icon"><use href="#icon-cash"/></svg> Pending Amount</div><div class="stat-value" style="font-size:1.4rem;">${currency(pending.reduce((s, c) => s + c.amount, 0))}</div></div>`;

  const table = document.getElementById("claimTable");
  if (!claims.length) { table.innerHTML = `<tbody><tr><td class="empty-state">No claims filed yet.</td></tr></tbody>`; return; }
  const header = `<tr><th>Patient</th><th>Insurer</th><th>Amount</th><th>Filed</th><th>Status</th><th></th></tr>`;
  const body = claims.map((c) => `
    <tr>
      <td><div class="row-name">${c.patientName}</div></td>
      <td>${c.insurer}</td>
      <td class="mono">${currency(c.amount)}</td>
      <td>${formatDateShort(c.date)}</td>
      <td>${c.status === "Rejected" ? `<span class="status-pill rejected">Rejected</span>` : `<button class="status-pill ${statusClass(c.status)}" style="border:0;" data-claim="${c.id}">${c.status}</button>`}</td>
      <td>${c.status === "Under Review" ? `<button class="btn btn-outline btn-sm" data-reject="${c.id}">Reject</button>` : ""}</td>
    </tr>`).join("");
  table.innerHTML = `<thead>${header}</thead><tbody>${body}</tbody>`;
  table.querySelectorAll("[data-claim]").forEach((btn) => btn.addEventListener("click", () => cycleClaimStatus(btn.dataset.claim)));
  table.querySelectorAll("[data-reject]").forEach((btn) => btn.addEventListener("click", () => rejectClaim(btn.dataset.reject)));
}
function cycleClaimStatus(id) {
  const claims = load(CLAIMS_KEY, []);
  const c = claims.find((x) => x.id === id);
  if (!c) return;
  c.status = CLAIM_STATUS_CYCLE[c.status] || "Pre-Authorization";
  save(CLAIMS_KEY, claims);
  renderClaims();
  renderDashboard();
}
function rejectClaim(id) {
  const claims = load(CLAIMS_KEY, []);
  const c = claims.find((x) => x.id === id);
  if (!c) return;
  c.status = "Rejected";
  save(CLAIMS_KEY, claims);
  renderClaims();
  renderDashboard();
  showToast(`Claim for ${c.patientName} rejected`);
}
function handleClaimFormSubmit(e) {
  e.preventDefault();
  const patientName = document.getElementById("clmPatient").value.trim();
  const insurer = document.getElementById("clmInsurer").value;
  const amount = Number(document.getElementById("clmAmount").value);
  if (!patientName || !amount) { showToast("Please fill in all fields"); return; }
  const claims = load(CLAIMS_KEY, []);
  const id = "CLM-" + (7001 + claims.length + Math.floor(Math.random() * 900));
  claims.push({ id, patientName, insurer, amount, status: "Pre-Authorization", date: todayISO() });
  save(CLAIMS_KEY, claims);
  document.getElementById("claimForm").reset();
  document.getElementById("addClaimForm").classList.remove("open");
  renderClaims();
  renderDashboard();
  showToast(`Claim filed for ${patientName}`);
}

// ---------- Inventory ----------
function renderInventory() {
  const items = load(INVENTORY_KEY, []);
  const table = document.getElementById("inventoryTable");
  if (!items.length) { table.innerHTML = `<tbody><tr><td class="empty-state">No inventory items yet.</td></tr></tbody>`; return; }
  const header = `<tr><th>Item</th><th>Category</th><th>Stock</th><th>Reorder Level</th><th>Status</th><th></th></tr>`;
  const body = items.map((m) => {
    const low = m.stock <= m.reorder;
    let actionCell = "";
    if (m.procurement && m.procurement !== "Received") {
      actionCell = `<button class="status-pill ${statusClass(m.procurement)}" style="border:0;" data-proc="${m.id}">${m.procurement}</button>`;
    } else if (low) {
      actionCell = `<button class="btn btn-outline btn-sm" data-request="${m.id}">Request Purchase</button>`;
    }
    return `
      <tr>
        <td><div class="row-name">${m.name}</div></td>
        <td>${m.category}</td>
        <td class="mono">${m.stock}</td>
        <td class="mono">${m.reorder}</td>
        <td><span class="status-pill ${statusClass(medStatus(m))}">${medStatus(m)}</span></td>
        <td>${actionCell}</td>
      </tr>`;
  }).join("");
  table.innerHTML = `<thead>${header}</thead><tbody>${body}</tbody>`;
  table.querySelectorAll("[data-request]").forEach((btn) => btn.addEventListener("click", () => requestPurchase(btn.dataset.request)));
  table.querySelectorAll("[data-proc]").forEach((btn) => btn.addEventListener("click", () => advanceProcurement(btn.dataset.proc)));
}
function requestPurchase(id) {
  const items = load(INVENTORY_KEY, []);
  const m = items.find((x) => x.id === id);
  if (!m) return;
  m.procurement = "Requested";
  save(INVENTORY_KEY, items);
  renderInventory();
  showToast(`Purchase requested for ${m.name}`);
}
function advanceProcurement(id) {
  const items = load(INVENTORY_KEY, []);
  const m = items.find((x) => x.id === id);
  if (!m) return;
  const next = PROCUREMENT_CYCLE[m.procurement];
  if (next === "Received") {
    m.stock += 200;
    m.procurement = null;
    showToast(`${m.name} received — stock updated`);
  } else {
    m.procurement = next;
  }
  save(INVENTORY_KEY, items);
  renderInventory();
  renderDashboard();
}
function handleInvFormSubmit(e) {
  e.preventDefault();
  const name = document.getElementById("invName").value.trim();
  const category = document.getElementById("invCategory").value;
  const stock = Number(document.getElementById("invStock").value);
  const reorder = Number(document.getElementById("invReorder").value);
  if (!name) { showToast("Please enter an item name"); return; }
  const items = load(INVENTORY_KEY, []);
  const id = "INVT-" + (items.length + 1 + Math.floor(Math.random() * 900));
  items.push({ id, name, category, stock, reorder, procurement: null });
  save(INVENTORY_KEY, items);
  document.getElementById("invForm").reset();
  document.getElementById("addInvForm").classList.remove("open");
  renderInventory();
  showToast(`${name} added to inventory`);
}

// ---------- Reports ----------
function renderBarList(elId, rows) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  document.getElementById(elId).innerHTML = rows.length
    ? rows.map((r) => `
      <div class="bar-row">
        <div class="bar-row-top"><span class="label">${r.label}</span><span class="val">${r.display}</span></div>
        <div class="bar-track"><div class="bar-fill" data-w="${Math.round((r.value / max) * 100)}"></div></div>
      </div>`).join("")
    : `<div class="empty-state">Not enough data yet.</div>`;
  const host = document.getElementById(elId);
  requestAnimationFrame(() => requestAnimationFrame(() => host.querySelectorAll(".bar-fill").forEach((f) => { f.style.width = f.dataset.w + "%"; })));
}
function renderReports() {
  const patients = load(PATIENTS_KEY, []);
  const invoices = load(INVOICES_KEY, []);
  const revenueByDept = {};
  invoices.forEach((inv) => {
    const p = patients.find((x) => x.name === inv.patientName);
    const dept = p ? p.department : "Other";
    revenueByDept[dept] = (revenueByDept[dept] || 0) + inv.grandTotal;
  });
  renderBarList("reportRevenueByDept", Object.entries(revenueByDept).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value, display: currency(value) })));

  const beds = load(BEDS_KEY, {});
  const occRows = WARDS.map((w) => {
    const list = beds[w.name] || [];
    const occ = list.filter((b) => b.patientName).length;
    return { label: w.name, value: list.length ? Math.round((occ / list.length) * 100) : 0, display: `${occ}/${list.length}` };
  });
  renderBarList("reportOccupancyByWard", occRows);

  const appts = load(APPTS_KEY, []);
  const byDoctor = {};
  appts.forEach((a) => { byDoctor[a.doctorName] = (byDoctor[a.doctorName] || 0) + 1; });
  renderBarList("reportApptsByDoctor", Object.entries(byDoctor).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value, display: String(value) })));
}

// ---------- View switching ----------
function switchView(name) {
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + name));
  document.querySelectorAll(".app-tab").forEach((t) => { const on = t.dataset.view === name; t.classList.toggle("active", on); if (on) t.setAttribute("aria-current", "page"); else t.removeAttribute("aria-current"); });
  if (name === "dashboard") renderDashboard();
  if (name === "reports") renderReports();
  const main = document.querySelector(".app-main"); if (main && window.innerWidth > 860) window.scrollTo({ top: 0 });
}

// ---------- Toast ----------
let toastTimer;
function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2400);
}

// ---------- Form panel toggles ----------
function wireFormToggle(toggleBtnId, panelId, cancelBtnId) {
  const panel = document.getElementById(panelId);
  document.getElementById(toggleBtnId).addEventListener("click", () => panel.classList.toggle("open"));
  document.getElementById(cancelBtnId).addEventListener("click", () => panel.classList.remove("open"));
}

// ---------- Input hygiene: typed text is shown as text, never as markup ----------
document.addEventListener("submit", (e) => {
  e.target.querySelectorAll("input[type=text], input[type=tel], input:not([type]), textarea").forEach((el) => {
    if (/[<>]/.test(el.value)) el.value = el.value.replace(/</g, "‹").replace(/>/g, "›");
  });
}, true);

// ---------- Sidebar heart-rate readout ----------
function tickSideHr() {
  const el = document.getElementById("sideHr");
  if (!el) return;
  let hr = 76;
  setInterval(() => { hr = Math.max(68, Math.min(84, hr + Math.round((Math.random() - 0.5) * 4))); el.textContent = hr; }, 1500);
}

// ---------- Init ----------
document.addEventListener("DOMContentLoaded", () => {
  tickSideHr();
  ensureSchemaVersion();
  seedPatientsIfEmpty();
  seedStaffIfEmpty();
  seedAppointmentsIfEmpty();
  seedBedsIfEmpty();
  seedInvoicesIfEmpty();
  seedPharmacyIfEmpty();
  seedEmergencyIfEmpty();
  seedLabOrdersIfEmpty();
  seedScanOrdersIfEmpty();
  seedClaimsIfEmpty();
  seedInventoryIfEmpty();

  document.getElementById("appTabs").addEventListener("click", (e) => {
    const btn = e.target.closest(".app-tab");
    if (btn) switchView(btn.dataset.view);
  });

  wireFormToggle("toggleAddPatient", "addPatientForm", "cancelAddPatient");
  wireFormToggle("toggleAddAppt", "addApptForm", "cancelAddAppt");
  wireFormToggle("toggleAddInvoice", "addInvoiceForm", "cancelAddInvoice");
  wireFormToggle("toggleAddStaff", "addStaffForm", "cancelAddStaff");
  wireFormToggle("toggleAddMed", "addMedForm", "cancelAddMed");
  wireFormToggle("toggleAddEmergency", "addEmergencyForm", "cancelAddEmergency");
  wireFormToggle("toggleAddLab", "addLabForm", "cancelAddLab");
  wireFormToggle("toggleAddScan", "addScanForm", "cancelAddScan");
  wireFormToggle("toggleAddClaim", "addClaimForm", "cancelAddClaim");
  wireFormToggle("toggleAddInv", "addInvForm", "cancelAddInv");

  document.getElementById("patientForm").addEventListener("submit", handlePatientFormSubmit);
  document.getElementById("apptForm").addEventListener("submit", handleApptFormSubmit);
  document.getElementById("invoiceForm").addEventListener("submit", handleInvoiceFormSubmit);
  document.getElementById("staffForm").addEventListener("submit", handleStaffFormSubmit);
  document.getElementById("medForm").addEventListener("submit", handleMedFormSubmit);
  document.getElementById("emergencyForm").addEventListener("submit", handleEmergencyFormSubmit);
  document.getElementById("labForm").addEventListener("submit", handleLabFormSubmit);
  document.getElementById("scanForm").addEventListener("submit", handleScanFormSubmit);
  document.getElementById("claimForm").addEventListener("submit", handleClaimFormSubmit);
  document.getElementById("invForm").addEventListener("submit", handleInvFormSubmit);

  document.getElementById("closeInvoiceView").addEventListener("click", () => {
    document.getElementById("gstInvoiceViewPanel").style.display = "none";
  });
  document.getElementById("printInvoiceView").addEventListener("click", () => window.print());

  populateDoctorSelect();
  renderInvoiceLineItems();
  renderPatients();
  renderAppointments();
  renderEmergency();
  renderBeds();
  renderNursing();
  renderLabOrders();
  renderScanOrders();
  renderInvoices();
  renderClaims();
  renderStaff();
  renderPharmacy();
  renderInventory();
  renderReports();
  renderDashboard();
});
