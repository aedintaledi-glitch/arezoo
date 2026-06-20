const express = require('express');
const app = express();

app.use(express.json());

// ذخیره موقت OTP ها
let otpStore = {};

// ساخت OTP
function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000);
}

//
// 📱 ارسال OTP
//
app.post('/send', (req, res) => {
  const { phone } = req.body;

  if (!phone) {
    return res.json({ ok: false, msg: "شماره لازم است" });
  }

  const code = generateOTP();

  otpStore[phone] = {
    code,
    time: Date.now()
  };

  console.log(`OTP برای ${phone}: ${code}`);

  res.json({
    ok: true,
    msg: "کد ساخته شد (داخل ترموکس ببین)"
  });
});

//
// 🔐 تایید OTP
//
app.post('/verify', (req, res) => {
  const { phone, code } = req.body;

  const data = otpStore[phone];

  if (!data) {
    return res.json({ ok: false, msg: "کدی وجود ندارد" });
  }

  if (data.code != code) {
    return res.json({ ok: false, msg: "کد اشتباه است" });
  }

  delete otpStore[phone];

  res.json({
    ok: true,
    msg: "ورود موفق 🎉"
  });
});

app.listen(3000, '0.0.0.0', () => {
  console.log("OTP server running on port 3000");
});
