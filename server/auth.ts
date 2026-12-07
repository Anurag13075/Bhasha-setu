import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { getGeminiApiKey } from './env.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Use /tmp on Vercel (where deployment directories are read-only) and .data locally
const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'bhasha-setu-data')
  : path.resolve(__dirname, '..', '.data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

// In-memory fallback store so auth never throws EROFS on read-only filesystems
let memoryUsers: StoredUser[] = [];

function getSigningKey(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) {
    return process.env.SESSION_SECRET.trim();
  }
  const seed = getGeminiApiKey() || 'bhasha-setu-ephemeral-signing-seed';
  return crypto.createHash('sha256').update(`bhasha-setu:${seed}`).digest('hex');
}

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

function readUsers(): StoredUser[] {
  try {
    if (fs.existsSync(USERS_FILE)) {
      const raw = fs.readFileSync(USERS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryUsers = parsed as StoredUser[];
        return memoryUsers;
      }
    }
  } catch {
    // Fall back to in-memory store
  }
  return [...memoryUsers];
}

function writeUsers(users: StoredUser[]): void {
  memoryUsers = [...users];
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
  } catch {
    // On read-only serverless environments, keep working seamlessly via memory + signed token claims
  }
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

interface TokenPayload {
  sub: string;
  exp: number;
  profile?: PublicUser;
}

function signToken(user: PublicUser): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: user.id,
      exp: Date.now() + TOKEN_TTL_MS,
      profile: user,
    } satisfies TokenPayload)
  ).toString('base64url');

  const sig = crypto.createHmac('sha256', getSigningKey()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningKey())
    .update(payloadB64)
    .digest('base64url');

  const actualBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (actualBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) return null;

  try {
    const decoded = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as TokenPayload;
    if (!decoded.sub || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) {
      return null;
    }
    return decoded;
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

  const publicUser = toPublicUser(newUser);
  return {
    user: publicUser,
    token: signToken(publicUser),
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

  const publicUser = toPublicUser(found);
  return {
    user: publicUser,
    token: signToken(publicUser),
  };
}

export function getUserFromBearer(authHeader?: string): PublicUser | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) return null;

  const users = readUsers();
  const found = users.find((u) => u.id === payload.sub);
  if (found) return toPublicUser(found);
  return payload.profile ?? null;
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
  const payload = verifyToken(authHeader.slice(7).trim());
  if (!payload) {
    throw new Error('Session expired. Please log in again.');
  }

  const users = readUsers();
  const idx = users.findIndex((u) => u.id === payload.sub);

  if (idx === -1) {
    if (!payload.profile) {
      throw new Error('Account not found.');
    }
    const base = payload.profile;
    return {
      ...base,
      name: updates.name ? String(updates.name).trim().slice(0, 60) : base.name,
      role: updates.role === 'teacher' || updates.role === 'student' ? updates.role : base.role,
      preferredLanguage: updates.preferredLanguage
        ? String(updates.preferredLanguage).trim().slice(0, 40)
        : base.preferredLanguage,
      grade: updates.grade ? String(updates.grade).trim().slice(0, 40) : base.grade,
      schoolOrVillage:
        updates.schoolOrVillage !== undefined
          ? String(updates.schoolOrVillage).trim().slice(0, 80)
          : base.schoolOrVillage,
    };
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
