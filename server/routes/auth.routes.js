const express = require("express");
const bcrypt = require("bcryptjs");
const { getDb, queryOne } = require("../db");
const { signToken } = require("../auth");

const router = express.Router();

// Public route — mounted in index.js BEFORE the blanket requireAuth
// middleware, since this is the one endpoint that has to work without a
// token yet.
router.post("/login", async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(401).json({ error: "Invalid username or password" });
    }

    const db = await getDb();
    const user = queryOne(
      db,
      "SELECT * FROM users WHERE lower(name) = lower(?)",
      [username]
    );
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: "Invalid username or password" });
    }

    const token = signToken(user);
    res.json({ token, user: { name: user.name, access: user.access_level } });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
