const express = require("express");
const fs = require("fs");
const app = express();

app.use(express.json());
app.use(express.static("super-admin-panel"));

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
const SUPER_PHONE = "09927356917";

function isSuper(phone) {
  const db = loadDB();
  return db.admin_list.some(a => a.phone === phone && a.role === "super");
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

// ==================== نصب ادمین ====================
app.post("/api/super/install-admin", (req, res) => {
  const { token, phone, targetPhone, team } = req.body;
  if (token !== SUPER_TOKEN) return res.status(401).json({ error: "توکن نامعتبر" });
  if (!isSuper(phone)) return res.status(403).json({ error: "فقط سوپر ادمین!" });
  
  const db = loadDB();
  const validTeams = ["login", "ads", "finance", "cyber", "support"];
  if (!validTeams.includes(team)) return res.status(400).json({ error: "بخش نامعتبر" });
  
  if (!db.users.some(u => u.phone === targetPhone)) {
    return res.status(404).json({ error: "کاربر یافت نشد" });
  }
  if (db.admin_list.some(a => a.phone === targetPhone)) {
    return res.status(400).json({ error: "این کاربر قبلاً ادمین است" });
  }
  
  db.admin_list.push({ phone: targetPhone, role: "admin", installedBy: phone, installedAt: Date.now() });
  if (!db.teams[team]) db.teams[team] = { members: [], head: "" };
  db.teams[team].members.push(targetPhone);
  
  logAdminAction(phone, "نصب ادمین", { target: targetPhone, team });
  saveDB(db);
  res.json({ success: true, message: `✅ ${targetPhone} به عنوان ادمین ${team} نصب شد` });
});

// ==================== عزل ادمین ====================
app.post("/api/super/remove-admin", (req, res) => {
  const { token, phone, targetPhone, team } = req.body;
  if (token !== SUPER_TOKEN) return res.status(401).json({ error: "توکن نامعتبر" });
  if (!isSuper(phone)) return res.status(403).json({ error: "فقط سوپر ادمین!" });
  
  if (targetPhone === SUPER_PHONE) {
    return res.status(403).json({ error: "نمی‌توان سوپر ادمین را عزل کرد" });
  }
  
  const db = loadDB();
  if (!db.admin_list.some(a => a.phone === targetPhone)) {
    return res.status(404).json({ error: "این کاربر ادمین نیست" });
  }
  
  db.admin_list = db.admin_list.filter(a => a.phone !== targetPhone);
  if (db.teams[team]) {
    db.teams[team].members = db.teams[team].members.filter(m => m !== targetPhone);
    if (db.teams[team].head === targetPhone) db.teams[team].head = "";
  }
  
  logAdminAction(phone, "عزل ادمین", { target: targetPhone, team });
  saveDB(db);
  res.json({ success: true, message: `❌ ${targetPhone} از ادمین ${team} عزل شد` });
});

// ==================== آمار ادمین‌ها ====================
app.get("/api/super/admin-logs", (req, res) => {
  const { token, phone } = req.query;
  if (token !== SUPER_TOKEN) return res.status(401).json({ error: "توکن نامعتبر" });
  if (!isSuper(phone)) return res.status(403).json({ error: "فقط سوپر ادمین!" });
  
  const db = loadDB();
  res.json({
    logs: db.admin_logs || [],
    admins: db.admin_list || [],
    teams: db.teams || {}
  });
});

// ==================== همکاری ====================
app.post("/api/super/cooperation", (req, res) => {
  const { token, phone, team, action, data } = req.body;
  if (token !== SUPER_TOKEN) return res.status(401).json({ error: "توکن نامعتبر" });
  if (!isSuper(phone)) return res.status(403).json({ error: "فقط سوپر ادمین!" });
  
  const db = loadDB();
  let result = {};
  
  switch(team) {
    case "login":
      if (action === "verify_code") {
        const record = db.otps?.[data.userPhone];
        if (!record) return res.status(404).json({ error: "کدی برای این کاربر وجود ندارد" });
        result = { userPhone: data.userPhone, isCorrect: record.code === data.code, code: record.code };
      }
      break;
    case "ads":
      if (action === "approve_ad") {
        const request = db.ad_requests?.find(r => r.id === data.requestId || r.phone === data.requestId);
        if (!request) return res.status(404).json({ error: "درخواست یافت نشد" });
        request.status = "approved";
        if (!db.ads) db.ads = [];
        db.ads.push({ ...request, approvedBy: phone, approvedAt: Date.now() });
        result = { request, status: "approved" };
      }
      break;
    case "finance":
      if (action === "wallet") {
        const user = db.users.find(u => u.phone === data.targetPhone);
        if (!user) return res.status(404).json({ error: "کاربر یافت نشد" });
        user.wallet = (user.wallet || 0) + (data.amount || 0);
        result = { user, amount: data.amount };
      } else if (action === "premium") {
        const user = db.users.find(u => u.phone === data.targetPhone);
        if (!user) return res.status(404).json({ error: "کاربر یافت نشد" });
        user.premium = !user.premium;
        result = { user, premium: user.premium };
      }
      break;
    case "cyber":
      if (action === "get_logs") {
        result = { logs: db.team_stats?.cyber?.logs || [] };
      }
      break;
    case "support":
      if (action === "respond") {
        let item = null;
        if (data.type === "complaint") item = db.reports?.find(r => r.id === data.id);
        else if (data.type === "suggestion") item = db.suggestions?.find(s => s.id === data.id);
        else if (data.type === "collaboration") item = db.collaborations?.find(c => c.id === data.id);
        if (!item) return res.status(404).json({ error: "آیتم یافت نشد" });
        item.status = "resolved";
        item.response = data.response || "";
        item.respondedBy = phone;
        item.respondedAt = Date.now();
        result = { item, response: data.response };
      }
      break;
  }
  
  logAdminAction(phone, "همکاری", { team, action, result });
  saveDB(db);
  res.json({ success: true, result });
});

// ==================== اطلاعات کامل ====================
app.get("/api/super/full-info", (req, res) => {
  const { token, phone } = req.query;
  if (token !== SUPER_TOKEN) return res.status(401).json({ error: "توکن نامعتبر" });
  if (!isSuper(phone)) return res.status(403).json({ error: "فقط سوپر ادمین!" });
  
  const db = loadDB();
  res.json({
    admins: db.admin_list,
    teams: db.teams,
    team_stats: db.team_stats,
    admin_logs: db.admin_logs || [],
    users: db.users || [],
    stats: {
      users: db.users?.length || 0,
      messages: db.messages?.length || 0,
      admins: db.admin_list?.length || 0
    }
  });
});

const PORT = 3002;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ سوپر ادمین: http://localhost:${PORT}`);
});
