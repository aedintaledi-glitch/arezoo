const express = require("express");
const fs = require("fs");
const app = express();

app.use(express.json());
app.use(express.static("admin-panel"));

const DB_PATH = "./db.json";

function loadDB() {
  try { return JSON.parse(fs.readFileSync(DB_PATH)); } catch(e) { 
    return { 
      users: [], messages: [], groups: [], channels: [],
      admin_list: [{ phone: "09927356917", role: "super" }],
      admin_requests: [], ad_requests: [], collaborations: [],
      reports: [], suggestions: [], security_logs: [], otps: {},
      teams: {
        login: { members: [], head: "" },
        ads: { members: [], head: "" },
        finance: { members: [], head: "" },
        cyber: { members: [], head: "" },
        support: { members: [], head: "" }
      },
      team_stats: {
        login: { total_codes: 0, verified: 0, rejected: 0, pending: 0, history: [] },
        ads: { total_ads: 0, active: 0, pending: 0, rejected: 0, history: [] },
        finance: { total_users: 0, premium: 0, total_wallet: 0, transactions: [] },
        cyber: { attacks: 0, blocked: 0, errors: 0, uptime: 0, cpu: 0, ram: 0, logs: [] },
        support: { complaints: 0, resolved: 0, pending: 0, rejected: 0, history: [] }
      },
      admin_logs: []
    };
  }
}
function saveDB(db) {
  try { fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2)); } catch(e) {}
}

const SUPER_TOKEN = "ArzooAlphaSecret2025";

function isAdmin(phone) {
  const db = loadDB();
  return db.admin_list.some(a => a.phone === phone);
}

function isSuper(phone) {
  const db = loadDB();
  return db.admin_list.some(a => a.phone === phone && a.role === "super");
}

function isLoginAdmin(phone) {
  const db = loadDB();
  return db.teams?.login?.members?.includes(phone) || 
         db.teams?.login?.head === phone ||
         isSuper(phone);
}

function getTeam(phone) {
  const db = loadDB();
  for (const [team, data] of Object.entries(db.teams)) {
    if (data.members.includes(phone) || data.head === phone) {
      return team;
    }
  }
  return null;
}

function logAdminAction(phone, action, details) {
  const db = loadDB();
  if (!db.admin_logs) db.admin_logs = [];
  db.admin_logs.push({
    phone, action, details,
    time: Date.now(),
    date: new Date().toLocaleDateString('fa-IR'),
    timeStr: new Date().toLocaleTimeString('fa-IR')
  });
  saveDB(db);
}

// ==================== OTP ادمین ====================
let otpStore = {};

app.post("/api/admin/request-otp", (req, res) => {
  const { phone } = req.body;
  const db = loadDB();
  
  if (!isAdmin(phone)) return res.status(403).json({ error: "شما ادمین نیستید!" });
  const team = getTeam(phone);
  if (!team) return res.status(403).json({ error: "شما در هیچ تیمی نیستید!" });
  
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  otpStore[phone] = { code: otp, expires: Date.now() + 5 * 60 * 1000, team };
  console.log(`🔐 کد ادمین ${team} برای ${phone}: ${otp}`);
  res.json({ success: true, team });
});

app.post("/api/admin/verify-otp", (req, res) => {
  const { phone, code } = req.body;
  const record = otpStore[phone];
  if (!record) return res.status(401).json({ error: "کد وجود ندارد" });
  if (record.code !== code) return res.status(401).json({ error: "کد اشتباه است" });
  if (Date.now() > record.expires) return res.status(401).json({ error: "کد منقضی شده" });
  
  delete otpStore[phone];
  logAdminAction(phone, "ورود موفق", { team: record.team });
  res.json({ success: true, token: SUPER_TOKEN, team: record.team });
});

// ==================== صندوق کدها (فقط ادمین ورود) ====================
app.get("/api/admin/login/codes", (req, res) => {
  const { token, phone } = req.query;
  if (token !== SUPER_TOKEN) return res.status(401).json({ error: "توکن نامعتبر" });
  if (!isLoginAdmin(phone)) return res.status(403).json({ error: "دسترسی محدود به ادمین ورود" });
  
  const db = loadDB();
  const codes = Object.entries(db.otps || {}).map(([userPhone, data]) => ({
    userPhone,
    code: data.code,
    expires: data.expires,
    requestedAt: data.requestedAt,
    status: data.status || "pending",
    remainingTime: Math.max(0, Math.floor((data.expires - Date.now()) / 1000))
  }));
  
  res.json({
    codes,
    stats: db.team_stats?.login || { total_codes: 0, verified: 0, rejected: 0, pending: 0 }
  });
});

app.get("/api/admin/login/get-code", (req, res) => {
  const { token, phone, userPhone } = req.query;
  if (token !== SUPER_TOKEN) return res.status(401).json({ error: "توکن نامعتبر" });
  if (!isLoginAdmin(phone)) return res.status(403).json({ error: "دسترسی محدود به ادمین ورود" });
  
  const db = loadDB();
  const record = db.otps?.[userPhone];
  if (!record) return res.status(404).json({ error: "کدی برای این کاربر وجود ندارد" });
  
  res.json({
    userPhone,
    code: record.code,
    expires: record.expires,
    requestedAt: record.requestedAt,
    status: record.status || "pending",
    remainingTime: Math.max(0, Math.floor((record.expires - Date.now()) / 1000))
  });
});

app.post("/api/admin/login/verify", (req, res) => {
  const { token, phone, userPhone, code } = req.body;
  if (token !== SUPER_TOKEN) return res.status(401).json({ error: "توکن نامعتبر" });
  if (!isLoginAdmin(phone)) return res.status(403).json({ error: "دسترسی محدود به ادمین ورود" });
  
  const db = loadDB();
  const record = db.otps?.[userPhone];
  if (!record) return res.status(404).json({ error: "کدی برای این کاربر وجود ندارد" });
  
  const isCorrect = record.code === code;
  const status = isCorrect ? "verified" : "rejected";
  
  if (!db.team_stats.login) db.team_stats.login = { total_codes: 0, verified: 0, rejected: 0, pending: 0, history: [] };
  db.team_stats.login.total_codes = (db.team_stats.login.total_codes || 0) + 1;
  if (isCorrect) {
    db.team_stats.login.verified = (db.team_stats.login.verified || 0) + 1;
  } else {
    db.team_stats.login.rejected = (db.team_stats.login.rejected || 0) + 1;
  }
  db.team_stats.login.history.push({
    userPhone,
    code: record.code,
    status,
    time: Date.now(),
    verifiedBy: phone
  });
  
  if (isCorrect) {
    delete db.otps[userPhone];
  }
  saveDB(db);
  
  res.json({ success: isCorrect, status, userPhone });
});

// ==================== اطلاعات ادمین ====================
app.get("/api/admin/me", (req, res) => {
  const { phone } = req.query;
  if (!isAdmin(phone)) return res.status(403).json({ error: "شما ادمین نیستید!" });
  
  const db = loadDB();
  const team = getTeam(phone);
  const admin = db.admin_list.find(a => a.phone === phone);
  
  res.json({
    phone,
    role: admin?.role || "admin",
    team: team || null,
    isSuper: admin?.role === "super",
    isLoginAdmin: isLoginAdmin(phone)
  });
});

app.get("/api/admin/team-stats", (req, res) => {
  const { token, phone } = req.query;
  if (token !== SUPER_TOKEN) return res.status(401).json({ error: "توکن نامعتبر" });
  if (!isAdmin(phone)) return res.status(403).json({ error: "شما ادمین نیستید!" });
  
  const team = getTeam(phone);
  if (!team) return res.status(403).json({ error: "شما در هیچ تیمی نیستید!" });
  
  const db = loadDB();
  res.json({
    team,
    stats: db.team_stats?.[team] || {},
    members: db.teams?.[team]?.members || [],
    head: db.teams?.[team]?.head || "",
    isHead: db.teams?.[team]?.head === phone
  });
});

// ==================== API هر بخش ====================
app.get("/api/admin/ads/list", (req, res) => {
  const { token, phone } = req.query;
  if (token !== SUPER_TOKEN) return res.status(401).json({ error: "توکن نامعتبر" });
  if (getTeam(phone) !== "ads" && !isSuper(phone)) return res.status(403).json({ error: "دسترسی محدود" });
  
  const db = loadDB();
  res.json({ ads: db.ads || [], requests: db.ad_requests || [], stats: db.team_stats?.ads || {} });
});

app.get("/api/admin/finance/users", (req, res) => {
  const { token, phone } = req.query;
  if (token !== SUPER_TOKEN) return res.status(401).json({ error: "توکن نامعتبر" });
  if (getTeam(phone) !== "finance" && !isSuper(phone)) return res.status(403).json({ error: "دسترسی محدود" });
  
  const db = loadDB();
  res.json({ users: db.users || [], stats: db.team_stats?.finance || {} });
});

app.get("/api/admin/cyber/stats", (req, res) => {
  const { token, phone } = req.query;
  if (token !== SUPER_TOKEN) return res.status(401).json({ error: "توکن نامعتبر" });
  if (getTeam(phone) !== "cyber" && !isSuper(phone)) return res.status(403).json({ error: "دسترسی محدود" });
  
  const db = loadDB();
  const stats = db.team_stats?.cyber || {};
  stats.uptime = process.uptime();
  stats.cpu = Math.round(Math.random() * 30 + 10);
  stats.ram = Math.round(Math.random() * 40 + 20);
  res.json(stats);
});

app.get("/api/admin/support/list", (req, res) => {
  const { token, phone } = req.query;
  if (token !== SUPER_TOKEN) return res.status(401).json({ error: "توکن نامعتبر" });
  if (getTeam(phone) !== "support" && !isSuper(phone)) return res.status(403).json({ error: "دسترسی محدود" });
  
  const db = loadDB();
  res.json({
    complaints: db.reports || [],
    suggestions: db.suggestions || [],
    collaborations: db.collaborations || [],
    stats: db.team_stats?.support || {}
  });
});

// ==================== اجرا ====================
const PORT = 3001;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ پنل ادمین: http://localhost:${PORT}`);
});
