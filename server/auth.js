import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "12h";

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || !String(secret).trim()) {
    throw new Error("JWT_SECRET is required");
  }
  return String(secret).trim();
}

export function getAdminConfig() {
  const username = process.env.ADMIN_USERNAME?.trim();
  const passwordHash = process.env.ADMIN_PASSWORD_HASH?.trim();
  if (!username || !passwordHash) {
    throw new Error("ADMIN_USERNAME and ADMIN_PASSWORD_HASH are required");
  }
  return { username, passwordHash };
}

export function signAuthToken(username) {
  return jwt.sign({ sub: username, username }, getJwtSecret(), { expiresIn: JWT_EXPIRES_IN });
}

export function verifyAuthToken(token) {
  return jwt.verify(token, getJwtSecret());
}

export function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    const token = header.slice(7).trim();
    if (!token) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    const payload = verifyAuthToken(token);
    req.user = { username: payload.username || payload.sub };
    next();
  } catch {
    return res.status(401).json({ error: "Unauthorized" });
  }
}

export async function handleLogin(req, res) {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: "Username and password are required" });
  }
  try {
    const admin = getAdminConfig();
    if (String(username).trim() !== admin.username) {
      return res.status(401).json({ error: "Invalid username or password" });
    }
    const ok = await bcrypt.compare(String(password), admin.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: "Invalid username or password" });
    }
    const token = signAuthToken(admin.username);
    return res.json({ token, username: admin.username });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Login failed" });
  }
}
