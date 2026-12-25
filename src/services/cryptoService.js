const crypto = require('crypto');
const { aesSecret } = require('../config');

function encrypt(text) {
  const iv = crypto.randomBytes(16);
  const key = Buffer.from(aesSecret, 'utf8');
  const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
  let encrypted = cipher.update(String(text), 'utf8', 'base64');
  encrypted += cipher.final('base64');
  return `${iv.toString('base64')}:${encrypted}`;
}

function decrypt(payload) {
  const [iv64, cipherText] = payload.split(':');
  const iv = Buffer.from(iv64, 'base64');
  const key = Buffer.from(aesSecret, 'utf8');
  const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
  let decrypted = decipher.update(cipherText, 'base64', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

function sign(value) {
  return crypto.createHmac('sha256', aesSecret).update(value).digest('hex');
}

module.exports = { encrypt, decrypt, sign };
