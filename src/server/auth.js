const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET || "dev-only-insecure-secret-change-me";
const TOKEN_TTL = "8h";

function signToken(user) {
  return jwt.sign(
    { name: user.name, access: user.access_level },
    JWT_SECRET,
    { subject: String(user.id), expiresIn: TOKEN_TTL }
  );
}

// Verifies the Bearer token and attaches the decoded claims to req.user.
// req.user.name is what every write route uses for approved_by / user_name —
// never a client-supplied field — so it can't be spoofed by the request body.
function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Missing or malformed Authorization header" });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = { name: decoded.name, access: decoded.access };
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

module.exports = { signToken, requireAuth, JWT_SECRET };
