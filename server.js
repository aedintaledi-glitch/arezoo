const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const fs = require("fs");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));
app.use(express.json());

const DB_PATH = "./db.json";

function loadDB() {
  try { return JSON.parse(fs.readFileSync(DB_PATH)); } catch(e) { 
    return { 
      users: [], 
      messages: [], 
      groups: [], 
      channels: [],
      admin_list: [{ phone: "09927356917", role: "super" }],
      admin_requests: [],
      ad_requests: [],
      collaborations: [],
      reports: [],
      suggestions: [],
      security_logs: [],
      otps: {},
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

// ==================== OTP ====================
app.post("/api/otp/request", (req, res) => {
  const { phone } = req.body;
  if (!phone) return res.status(400).json({ error: "شماره لازم است" });
  
  const db = loadDB();
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  db.otps[phone] = { 
    code: otp, 
    expires: Date.now() + 5 * 60 * 1000,
    requestedAt: Date.now(),
    status: "pending"
  };
  saveDB(db);
  
  console.log(`🔐 کد جدید برای ${phone} در صندوق کدها ذخیره شد`);
  res.json({ success: true, message: "درخواست شما ثبت شد. منتظر کد از ادمین باشید." });
});

app.post("/api/otp/verify", (req, res) => {
  const { phone, code } = req.body;
  if (!phone || !code) return res.status(400).json({ error: "اطلاعات کامل نیست" });
  
  const db = loadDB();
  const record = db.otps?.[phone];
  if (!record) return res.status(401).json({ error: "کدی برای این شماره وجود ندارد" });
  if (record.code !== code) return res.status(401).json({ error: "کد اشتباه است" });
  if (Date.now() > record.expires) return res.status(401).json({ error: "کد منقضی شده" });
  
  delete db.otps[phone];
  
  let user = db.users.find(u => u.phone === phone);
  if (!user) {
    user = { 
      phone, 
      name: phone, 
      online: false, 
      lastSeen: Date.now(), 
      contacts: [],
      bio: "",
      wallet: 0,
      premium: false,
      settings: { hideNumber: false, hideOnline: false }
    };
    db.users.push(user);
  }
  saveDB(db);
  
  res.json({ success: true, user });
});

// ==================== API کاربران ====================
app.post("/api/register", (req, res) => {
  const { phone, name } = req.body;
  if (!phone) return res.status(400).json({ error: "شماره لازم است" });
  
  const db = loadDB();
  let user = db.users.find(u => u.phone === phone);
  if (!user) {
    user = { 
      phone, 
      name: name || phone, 
      online: false, 
      lastSeen: Date.now(), 
      contacts: [],
      bio: "",
      wallet: 0,
      premium: false,
      settings: { hideNumber: false, hideOnline: false }
    };
    db.users.push(user);
    saveDB(db);
  }
  res.json({ success: true, user });
});

app.get("/api/users", (req, res) => {
  const db = loadDB();
  res.json(db.users);
});

app.get("/api/user/:phone", (req, res) => {
  const db = loadDB();
  const user = db.users.find(u => u.phone === req.params.phone);
  if (!user) return res.status(404).json({ error: "کاربر یافت نشد" });
  res.json(user);
});

app.post("/api/user/bio", (req, res) => {
  const { phone, bio } = req.body;
  const db = loadDB();
  const user = db.users.find(u => u.phone === phone);
  if (user) { user.bio = bio; saveDB(db); }
  res.json({ success: true });
});

app.post("/api/user/settings", (req, res) => {
  const { phone, hideNumber, hideOnline } = req.body;
  const db = loadDB();
  const user = db.users.find(u => u.phone === phone);
  if (user) { 
    user.settings = { hideNumber: hideNumber || false, hideOnline: hideOnline || false };
    saveDB(db);
  }
  res.json({ success: true });
});

// ==================== درخواست‌ها ====================
app.post("/api/request-admin", (req, res) => {
  const { phone } = req.body;
  if (!phone) return res.status(400).json({ error: "شماره لازم است" });
  
  const db = loadDB();
  if (db.admin_list.some(a => a.phone === phone)) {
    return res.json({ success: false, message: "شما قبلاً ادمین هستید!" });
  }
  if (db.admin_requests.some(r => r.phone === phone && r.status === "pending")) {
    return res.json({ success: false, message: "درخواست شما قبلاً ثبت شده" });
  }
  
  db.admin_requests.push({ phone, status: "pending", time: Date.now() });
  saveDB(db);
  res.json({ success: true, message: "درخواست شما ثبت شد" });
});

app.post("/api/ad/request", (req, res) => {
  const { phone, text } = req.body;
  const db = loadDB();
  db.ad_requests = db.ad_requests || [];
  db.ad_requests.push({ id: Date.now().toString(), phone, text, time: Date.now(), status: "pending" });
  saveDB(db);
  res.json({ success: true });
});

app.post("/api/collaboration/request", (req, res) => {
  const { phone, text } = req.body;
  const db = loadDB();
  db.collaborations = db.collaborations || [];
  db.collaborations.push({ id: Date.now().toString(), phone, text, time: Date.now(), status: "pending" });
  saveDB(db);
  res.json({ success: true });
});

app.post("/api/report", (req, res) => {
  const { from, text } = req.body;
  const db = loadDB();
  db.reports.push({ id: Date.now().toString(), from, text, time: Date.now(), status: "pending" });
  saveDB(db);
  res.json({ success: true });
});

app.post("/api/suggestion", (req, res) => {
  const { from, text } = req.body;
  const db = loadDB();
  db.suggestions.push({ id: Date.now().toString(), from, text, time: Date.now() });
  saveDB(db);
  res.json({ success: true });
});

// ==================== گروه و کانال ====================
app.post("/api/group/create", (req, res) => {
  const { name, creator, members } = req.body;
  const db = loadDB();
  const group = { id: Date.now().toString(), name, creator, members: [creator, ...(members || [])], createdAt: Date.now() };
  db.groups.push(group);
  saveDB(db);
  res.json({ success: true, group });
});

app.post("/api/channel/create", (req, res) => {
  const { name, creator, members } = req.body;
  const db = loadDB();
  const channel = { id: Date.now().toString(), name, creator, members: [creator, ...(members || [])], createdAt: Date.now() };
  db.channels.push(channel);
  saveDB(db);
  res.json({ success: true, channel });
});

app.get("/api/groups/:phone", (req, res) => {
  const db = loadDB();
  res.json(db.groups.filter(g => g.members.includes(req.params.phone)));
});

app.get("/api/channels/:phone", (req, res) => {
  const db = loadDB();
  res.json(db.channels.filter(c => c.members.includes(req.params.phone)));
});

// ==================== پیام‌ها ====================
app.get("/api/messages/:phone", (req, res) => {
  const { phone } = req.params;
  const { contact } = req.query;
  const db = loadDB();
  const messages = db.messages.filter(m => 
    (m.from === phone && m.to === contact) || (m.from === contact && m.to === phone)
  );
  res.json(messages.slice(-100));
});

app.get("/api/messages/group/:groupId", (req, res) => {
  const db = loadDB();
  res.json(db.messages.filter(m => m.groupId === req.params.groupId).slice(-100));
});

app.get("/api/messages/channel/:channelId", (req, res) => {
  const db = loadDB();
  res.json(db.messages.filter(m => m.channelId === req.params.channelId).slice(-100));
});

app.post("/api/contact/add", (req, res) => {
  const { phone, contactPhone, contactName } = req.body;
  const db = loadDB();
  const user = db.users.find(u => u.phone === phone);
  if (user) {
    if (!user.contacts) user.contacts = [];
    if (!user.contacts.find(c => c.phone === contactPhone)) {
      user.contacts.push({ phone: contactPhone, name: contactName || contactPhone });
      saveDB(db);
    }
  }
  res.json({ success: true });
});

app.get("/api/contacts/:phone", (req, res) => {
  const db = loadDB();
  const user = db.users.find(u => u.phone === req.params.phone);
  res.json(user?.contacts || []);
});

// ==================== WebSocket ====================
io.on("connection", (socket) => {
  console.log("🔌 کاربر وصل شد:", socket.id);

  socket.on("register", (phone) => {
    socket.phone = phone;
    const db = loadDB();
    const user = db.users.find(u => u.phone === phone);
    if (user) { 
      if (!user.settings?.hideOnline) user.online = true;
      user.lastSeen = Date.now(); 
      saveDB(db); 
    }
    socket.broadcast.emit("userOnline", { phone });
  });

  socket.on("privateMessage", (data) => {
    const { from, to, text } = data;
    const db = loadDB();
    const msg = { id: Date.now().toString(), from, to, text, time: Date.now(), seen: false };
    db.messages.push(msg);
    saveDB(db);
    
    const clients = Array.from(io.sockets.sockets.values());
    const target = clients.find(s => s.phone === to);
    if (target) target.emit("newMessage", msg);
    socket.emit("messageSent", msg);
  });

  socket.on("groupMessage", (data) => {
    const { from, groupId, text } = data;
    const db = loadDB();
    const group = db.groups.find(g => g.id === groupId);
    if (!group) return;
    
    const msg = { id: Date.now().toString(), from, groupId, text, time: Date.now(), type: "group" };
    db.messages.push(msg);
    saveDB(db);
    
    const clients = Array.from(io.sockets.sockets.values());
    group.members.forEach(phone => {
      const target = clients.find(s => s.phone === phone);
      if (target && target.id !== socket.id) target.emit("newGroupMessage", msg);
    });
  });

  socket.on("channelMessage", (data) => {
    const { from, channelId, text } = data;
    const db = loadDB();
    const channel = db.channels.find(c => c.id === channelId);
    if (!channel) return;
    
    const msg = { id: Date.now().toString(), from, channelId, text, time: Date.now(), type: "channel" };
    db.messages.push(msg);
    saveDB(db);
    
    const clients = Array.from(io.sockets.sockets.values());
    channel.members.forEach(phone => {
      const target = clients.find(s => s.phone === phone);
      if (target && target.id !== socket.id) target.emit("newChannelMessage", msg);
    });
  });

  socket.on("typing", (data) => {
    const { to, from } = data;
    const clients = Array.from(io.sockets.sockets.values());
    const target = clients.find(s => s.phone === to);
    if (target) target.emit("userTyping", { from });
  });

  socket.on("disconnect", () => {
    if (socket.phone) {
      const db = loadDB();
      const user = db.users.find(u => u.phone === socket.phone);
      if (user) { 
        if (!user.settings?.hideOnline) user.online = false;
        user.lastSeen = Date.now(); 
        saveDB(db); 
      }
      socket.broadcast.emit("userOffline", { phone: socket.phone });
    }
  });
});

const PORT = 3000;
server.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ پیام‌رسان: http://localhost:${PORT}`);
});
