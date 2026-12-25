const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { get, run } = require('../db');
const { logActivity } = require('../services/loggerService');

const router = express.Router();

router.get('/login', (req, res) => {
  if (req.user) {
    return res.redirect(req.user.role === 'admin' ? '/admin' : '/student');
  }
  return res.render('login', { error: null });
});

router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  const user = await get('SELECT * FROM users WHERE username = ?', [username]);

  if (!user) {
    return res.render('login', { error: 'Invalid credentials' });
  }

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    return res.render('login', { error: 'Account is locked. Try again later.' });
  }

  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) {
    const failed = user.failed_attempts + 1;
    let lockedUntil = null;
    if (failed >= 5) {
      lockedUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    }

    await run('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?', [failed, lockedUntil, user.id]);
    await logActivity({
      userId: user.id,
      type: 'LOGIN_FAILED',
      details: `Failed login count: ${failed}`,
      ip: req.ip
    });

    return res.render('login', { error: lockedUntil ? 'Account locked for 15 minutes.' : 'Invalid credentials' });
  }

  const sessionToken = crypto.randomBytes(24).toString('hex');
  await run('UPDATE users SET failed_attempts = 0, locked_until = NULL, active_session_id = ? WHERE id = ?', [sessionToken, user.id]);

  req.session.userId = user.id;
  req.session.sessionToken = sessionToken;

  await logActivity({ userId: user.id, type: 'LOGIN_SUCCESS', details: 'User logged in', ip: req.ip });

  return res.redirect(user.role === 'admin' ? '/admin' : '/student');
});

router.post('/logout', async (req, res) => {
  if (req.user) {
    await run('UPDATE users SET active_session_id = NULL WHERE id = ?', [req.user.id]);
    await logActivity({ userId: req.user.id, type: 'LOGOUT', details: 'User logged out', ip: req.ip });
  }

  req.session.destroy(() => {
    res.redirect('/login');
  });
});

module.exports = router;
