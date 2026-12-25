const { get } = require('../db');

async function attachUser(req, res, next) {
  if (!req.session.userId) {
    res.locals.currentUser = null;
    return next();
  }

  const user = await get('SELECT id, username, role, active_session_id FROM users WHERE id = ?', [req.session.userId]);
  if (!user || !req.session.sessionToken || user.active_session_id !== req.session.sessionToken) {
    req.session.destroy(() => {});
    res.locals.currentUser = null;
    return next();
  }

  req.user = user;
  res.locals.currentUser = user;
  return next();
}

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.redirect('/login');
  }
  return next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) {
      return res.redirect('/login');
    }
    if (req.user.role !== role) {
      return res.status(403).send('Forbidden');
    }
    return next();
  };
}

module.exports = { attachUser, requireAuth, requireRole };
