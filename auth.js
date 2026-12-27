import { createHash, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const SESSION_TTL = 12 * 60 * 60 * 1000;
const DUMMY_SALT = randomBytes(16);
const DUMMY_HASH = randomBytes(64);

function safeEqualBytes(a, b) {
  if (!Buffer.isBuffer(a) || !Buffer.isBuffer(b) || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function createAuthStore(pool = null) {
  const users = new Map();
  const sessions = new Map();

  async function hashPassword(password, salt) {
    return scrypt(password, salt, 64);
  }

  function tokenHash(token) {
    return createHash('sha256').update(token).digest('hex');
  }

  async function createSession(email) {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_TTL);

    if (pool) {
      await pool.query(
        'INSERT INTO auth_sessions (token_hash, email, expires_at) VALUES ($1, $2, $3)',
        [tokenHash(token), email, expiresAt]
      );
    } else {
      sessions.set(token, { email, expiresAt: expiresAt.getTime() });
    }

    return { token, email, expiresIn: SESSION_TTL / 1000 };
  }

  async function register(email, password) {
    if (typeof email !== 'string' || typeof password !== 'string')
      throw Error('Email and password are required');

    email = email.trim().toLowerCase();

    if (email.length > 254 || email.includes('\0') || password.includes('\0'))
      throw Error('Enter a valid email address');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw Error('Enter a valid email address');

    if (password.length < 10 || password.length > 128)
      throw Error('Password must be between 10 and 128 characters');

    if (!pool && users.has(email))
      throw Error('An account with this email already exists');

    const salt = randomBytes(16);
    const hash = await hashPassword(password, salt);

    if (pool) {
      try {
        await pool.query(
          'INSERT INTO auth_users (email, salt, password_hash) VALUES ($1, $2, $3)',
          [email, salt, hash]
        );
      } catch (error) {
        if (error.code === '23505')
          throw Error('An account with this email already exists');
        throw error;
      }
    } else {
      users.set(email, { email, salt, hash });
    }

    return createSession(email);
  }

  async function login(email, password) {
    if (typeof email !== 'string' || typeof password !== 'string')
      throw Error('Invalid email or password');

    email = email.trim().toLowerCase();

    if (email.length > 254 || email.includes('\0') || password.includes('\0')) {
      await hashPassword(password, DUMMY_SALT);
      throw Error('Invalid email or password');
    }

    const result = pool
      ? await pool.query(
          'SELECT email, salt, password_hash FROM auth_users WHERE email = $1',
          [email]
        )
      : null;

    const user = pool
      ? result.rows[0]
      : users.get(email);

    const salt = user ? user.salt : DUMMY_SALT;
    const storedHash = user ? (pool ? user.password_hash : user.hash) : DUMMY_HASH;
    const attempted = await hashPassword(password, salt);

    if (!user || !safeEqualBytes(storedHash, attempted))
      throw Error('Invalid email or password');

    return createSession(email);
  }

  async function authenticate(token) {
    if (typeof token !== 'string' || !token) return null;

    if (pool) {
      const hash = tokenHash(token);
      const result = await pool.query(
        'SELECT email FROM auth_sessions WHERE token_hash = $1 AND expires_at > now()',
        [hash]
      );

      if (!result.rows.length) {
        await pool.query(
          'DELETE FROM auth_sessions WHERE token_hash = $1 AND expires_at <= now()',
          [hash]
        );
        return null;
      }

      return { email: result.rows[0].email };
    }

    const session = sessions.get(token);
    if (!session) return null;

    if (Date.now() >= session.expiresAt) {
      sessions.delete(token);
      return null;
    }

    return { email: session.email };
  }

  async function createTestUser() {
    const email = `eval-${randomUUID()}@test.invalid`;

    if (pool) {
      await pool.query(
        'INSERT INTO auth_users (email, salt, password_hash) VALUES ($1, $2, $3)',
        [email, randomBytes(16), randomBytes(64)]
      );
    } else {
      users.set(email, {
        email,
        salt: randomBytes(16),
        hash: randomBytes(64)
      });
    }

    return createSession(email);
  }

  async function logout(token) {
    if (typeof token !== 'string' || !token) return false;

    if (pool) {
      const result = await pool.query(
        'DELETE FROM auth_sessions WHERE token_hash = $1 RETURNING token_hash',
        [tokenHash(token)]
      );
      return result.rowCount > 0;
    }

    return sessions.delete(token);
  }

  return { register, login, authenticate, logout, createTestUser };
}
