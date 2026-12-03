const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const validate = require('./validate');

const WEEK = 7 * 24 * 60 * 60 * 1000;
const COOKIE = 'session';
const ROUNDS = 12;
// Compared against when the email is unknown, so both failures take similar time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', ROUNDS);

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

const cookieOptions = () => ({
  httpOnly: true,                                   // page scripts cannot read it
  sameSite: 'lax',                                  // not sent on cross-site writes
  secure: Boolean(process.env.VERCEL) || process.env.NODE_ENV === 'production',
  path: '/',
});

function readToken(req) {
  const match = (req.headers.cookie || '').match(/(?:^|;\s*)session=([a-f0-9]{64})/);
  return match ? match[1] : null;
}

function addAuthRoutes(app, db) {
  async function startSession(res, userId) {
    const token = crypto.randomBytes(32).toString('hex');
    await db.query('DELETE FROM sessions WHERE expires_at < now()');
    await db.query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
      [sha256(token), userId, new Date(Date.now() + WEEK).toISOString()]);
    res.cookie(COOKIE, token, { ...cookieOptions(), maxAge: WEEK });
  }

  // Puts the signed-in user on req.user, or answers 401.
  async function requireUser(req, res, next) {
    const token = readToken(req);
    const { rows } = token
      ? await db.query(
          `SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id
           WHERE s.token_hash = $1 AND s.expires_at > now()`, [sha256(token)])
      : { rows: [] };
    if (!rows.length) return res.status(401).json({ error: 'Please sign in' });
    req.user = rows[0];
    next();
  }

  app.post('/api/register', async (req, res) => {
    const email = validate.email(req.body?.email);
    if (email.error) return res.status(400).json({ error: email.error });
    const password = validate.password(req.body.password);
    if (password.error) return res.status(400).json({ error: password.error });

    const hash = await bcrypt.hash(password.value, ROUNDS);
    const { rows } = await db.query(
      `INSERT INTO users (email, password_hash) VALUES ($1, $2)
       ON CONFLICT (email) DO NOTHING RETURNING id, email`, [email.value, hash]);
    if (!rows.length) return res.status(409).json({ error: 'That email is already registered' });
    await startSession(res, rows[0].id);
    res.status(201).json({ email: rows[0].email });
  });

  app.post('/api/login', async (req, res) => {
    const email = validate.email(req.body?.email);
    const password = validate.password(req.body?.password);
    const { rows } = email.value
      ? await db.query('SELECT id, email, password_hash FROM users WHERE email = $1', [email.value])
      : { rows: [] };
    const ok = await bcrypt.compare(password.value || '', rows[0]?.password_hash || DUMMY_HASH);
    if (!rows.length || !ok) return res.status(401).json({ error: 'Wrong email or password' });
    await startSession(res, rows[0].id);
    res.json({ email: rows[0].email });
  });

  app.post('/api/logout', async (req, res) => {
    const token = readToken(req);
    if (token) await db.query('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)]);
    res.clearCookie(COOKIE, cookieOptions());
    res.status(204).end();
  });

  app.get('/api/me', requireUser, (req, res) => res.json({ email: req.user.email }));

  return requireUser;
}

module.exports = { addAuthRoutes };
