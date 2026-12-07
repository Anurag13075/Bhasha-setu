import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '..', '.data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

// Ephemeral fallback secret if SESSION_SECRET is not provided in environment
const SIGNING_KEY = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface StoredUser {
  id: string;
  email: string;
  name: string;
  role: 'teacher' | 'student';
  preferredLanguage: string;
  grade: string;
  schoolOrVillage: string;
  passwordHash: string;
  salt: string;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: 'teacher' | 'student';
  preferredLanguage: string;
  grade: string;
  schoolOrVillage: string;
  createdAt: string;
}

function ensureStore(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(USERS_FILE)) {
    fs.writeFileSync(USERS_FILE, '[]', 'utf8');
  }
}

function readUsers(): StoredUser[] {
  ensureStore();
  try {
    const raw = fs.readFileSync(USERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredUser[]) : [];
  } catch {
    return [];
  }
}

function writeUsers(users: StoredUser[]): void {
  ensureStore();
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
}

function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    preferredLanguage: user.preferredLanguage,
    grade: user.grade,
    schoolOrVillage: user.schoolOrVillage,
    createdAt: user.createdAt,
  };
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function signToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      exp: Date.now() + TOKEN_TTL_MS,
    })
  ).toString('base64url');

  const sig = crypto.createHmac('sha256', SIGNING_KEY).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', SIGNING_KEY)
    .update(payloadB64)
    .digest('base64url');

  const actualBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (actualBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    if (!decoded.sub || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) {
      return null;
    }
    return decoded.sub;
  } catch {
    return null;
  }
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function signupUser(input: {
  email: string;
  password: string;
  name?: string;
  role?: string;
  preferredLanguage?: string;
  grade?: string;
  schoolOrVillage?: string;
}): { user: PublicUser; token: string } {
  const email = String(input.email ?? '').trim().toLowerCase();
  const password = String(input.password ?? '');

  if (!EMAIL_REGEX.test(email) || email.length > 160) {
    throw new Error('Please enter a valid email address.');
  }
  if (password.length < 6 || password.length > 128) {
    throw new Error('Password must be at least 6 characters long.');
  }

  const users = readUsers();
  if (users.some((u) => u.email === email)) {
    throw new Error('An account with this email already exists. Please log in instead.');
  }

  const role: 'teacher' | 'student' = input.role === 'teacher' ? 'teacher' : 'student';
  const fallbackName = email.split('@')[0]?.slice(0, 40) || 'Learner';
  const name = String(input.name ?? '').trim().slice(0, 60) || fallbackName;
  const preferredLanguage = String(input.preferredLanguage ?? 'Hindi').trim().slice(0, 40) || 'Hindi';
  const grade = String(input.grade ?? 'Class 3').trim().slice(0, 40) || 'Class 3';
  const schoolOrVillage =
    String(input.schoolOrVillage ?? '').trim().slice(0, 80) || 'Bhasha Setu Learning Space';

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt);

  const newUser: StoredUser = {
    id: `usr_${crypto.randomUUID()}`,
    email,
    name,
    role,
    preferredLanguage,
    grade,
    schoolOrVillage,
    passwordHash,
    salt,
    createdAt: new Date().toISOString(),
  };

  users.push(newUser);
  writeUsers(users);

  return {
    user: toPublicUser(newUser),
    token: signToken(newUser.id),
  };
}

export function loginUser(input: {
  email: string;
  password: string;
}): { user: PublicUser; token: string } {
  const email = String(input.email ?? '').trim().toLowerCase();
  const password = String(input.password ?? '');

  if (!EMAIL_REGEX.test(email) || !password) {
    throw new Error('Invalid email or password.');
  }

  const users = readUsers();
  const found = users.find((u) => u.email === email);
  if (!found || !verifyPassword(password, found.salt, found.passwordHash)) {
    throw new Error('Invalid email or password.');
  }

  return {
    user: toPublicUser(found),
    token: signToken(found.id),
  };
}

export function getUserFromBearer(authHeader?: string): PublicUser | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const userId = verifyToken(token);
  if (!userId) return null;

  const users = readUsers();
  const found = users.find((u) => u.id === userId);
  return found ? toPublicUser(found) : null;
}

export function updateAuthenticatedUser(
  authHeader: string | undefined,
  updates: {
    name?: string;
    role?: string;
    preferredLanguage?: string;
    grade?: string;
    schoolOrVillage?: string;
  }
): PublicUser {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Authentication required.');
  }
  const userId = verifyToken(authHeader.slice(7).trim());
  if (!userId) {
    throw new Error('Session expired. Please log in again.');
  }

  const users = readUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) {
    throw new Error('Account not found.');
  }

  const current = users[idx];
  const next: StoredUser = {
    ...current,
    name: updates.name ? String(updates.name).trim().slice(0, 60) : current.name,
    role:
      updates.role === 'teacher' || updates.role === 'student'
        ? updates.role
        : current.role,
    preferredLanguage: updates.preferredLanguage
      ? String(updates.preferredLanguage).trim().slice(0, 40)
      : current.preferredLanguage,
    grade: updates.grade ? String(updates.grade).trim().slice(0, 40) : current.grade,
    schoolOrVillage:
      updates.schoolOrVillage !== undefined
        ? String(updates.schoolOrVillage).trim().slice(0, 80)
        : current.schoolOrVillage,
  };

  users[idx] = next;
  writeUsers(users);
  return toPublicUser(next);
}
