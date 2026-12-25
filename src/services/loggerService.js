const { run } = require('../db');

async function logActivity({ userId = null, type, details = '', ip = '' }) {
  await run(
    'INSERT INTO activity_logs (user_id, activity_type, details, ip_address) VALUES (?, ?, ?, ?)',
    [userId, type, details, ip]
  );
}

module.exports = { logActivity };
