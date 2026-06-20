const express = require("express");
const cors = require("cors");
const { Admin, User } = require("./db");

const app = express();
app.use(cors());

const SUPER_PHONE = "09927356917";

app.get("/dashboard", async (req, res) => {
  const { phone } = req.query;

  if (phone !== SUPER_PHONE) {
    return res.status(403).json({ error: "no access" });
  }

  const admins = await Admin.find();
  const users = await User.find();

  res.json({ admins, users });
});

app.listen(5000, () => console.log("Super OK"));
