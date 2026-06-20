const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const multer = require("multer");
const cors = require("cors");
const { User, Message, Ad } = require("./db");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

const upload = multer({ dest: "uploads/" });

let otpStore = {};
const SUPER_PHONE = "09927356917";

// OTP
app.post("/send-otp", (req, res) => {
  const { phone } = req.body;
  const code = Math.floor(100000 + Math.random() * 900000);
  otpStore[phone] = code;

  console.log("OTP ADMIN:", code);

  res.json({ ok: true });
});

app.post("/verify-otp", async (req, res) => {
  const { phone, code } = req.body;

  if (otpStore[phone] == code) {
    await User.updateOne({ phone }, { phone }, { upsert: true });
    return res.json({ ok: true });
  }

  res.json({ ok: false });
});

// فایل
app.post("/upload", upload.single("file"), (req, res) => {
  res.json({ url: req.file.filename });
});

// همکاری
app.post("/collaboration", (req, res) => {
  console.log("Collab:", req.body);
  res.json({ ok: true });
});

// تبلیغ
app.get("/ads", async (req, res) => {
  const ads = await Ad.find();
  res.json(ads);
});

// چت
io.on("connection", (socket) => {
  socket.on("send", async (data) => {
    const msg = await Message.create({
      from: data.phone,
      text: data.text,
      file: data.file,
      time: Date.now()
    });

    io.emit("msg", msg);
  });
});

server.listen(3000, () => console.log("Messenger OK"));
