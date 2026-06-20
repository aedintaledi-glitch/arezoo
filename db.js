const mongoose = require("mongoose");

mongoose.connect("mongodb://127.0.0.1:27017/arzoo");

const User = mongoose.model("User", {
  phone: String,
  bio: String,
  online: Boolean
});

const Message = mongoose.model("Message", {
  from: String,
  text: String,
  file: String,
  time: Number
});

const Admin = mongoose.model("Admin", {
  phone: String,
  role: String
});

const Ad = mongoose.model("Ad", {
  text: String,
  link: String,
  type: String,
  time: Number
});

module.exports = { User, Message, Admin, Ad };
