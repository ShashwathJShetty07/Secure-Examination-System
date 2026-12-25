const path = require('path');

module.exports = {
  port: process.env.PORT || 3000,
  sessionSecret: process.env.SESSION_SECRET || 'dev_session_secret_change_me',
  aesSecret: (process.env.AES_SECRET || '0123456789abcdef0123456789abcdef').slice(0, 32),
  dbPath: path.join(__dirname, '..', 'data', 'exam.db')
};
