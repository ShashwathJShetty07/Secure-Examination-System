const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const { dbPath } = require('./config');

const db = new sqlite3.Database(dbPath);

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

async function initDb() {
  await run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'student')),
    failed_attempts INTEGER DEFAULT 0,
    locked_until TEXT,
    active_session_id TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  await run(`CREATE TABLE IF NOT EXISTS exams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL,
    max_tab_switches INTEGER DEFAULT 3,
    one_attempt_only INTEGER DEFAULT 1,
    created_by INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(created_by) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    exam_id INTEGER NOT NULL,
    question_text TEXT NOT NULL,
    option_a TEXT NOT NULL,
    option_b TEXT NOT NULL,
    option_c TEXT NOT NULL,
    option_d TEXT NOT NULL,
    correct_option TEXT NOT NULL CHECK (correct_option IN ('A','B','C','D')),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(exam_id) REFERENCES exams(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    exam_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    status TEXT NOT NULL DEFAULT 'in_progress',
    tab_switch_count INTEGER DEFAULT 0,
    attempt_token TEXT UNIQUE NOT NULL,
    shuffled_payload TEXT,
    UNIQUE(exam_id, student_id),
    FOREIGN KEY(exam_id) REFERENCES exams(id),
    FOREIGN KEY(student_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    exam_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    score_cipher TEXT NOT NULL,
    total_questions INTEGER NOT NULL,
    submitted_at TEXT NOT NULL,
    integrity_hash TEXT NOT NULL,
    FOREIGN KEY(exam_id) REFERENCES exams(id),
    FOREIGN KEY(student_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    activity_type TEXT NOT NULL,
    details TEXT,
    ip_address TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  )`);

  const admin = await get('SELECT id FROM users WHERE username = ?', ['admin']);
  if (!admin) {
    const hash = await bcrypt.hash('Admin@123', 12);
    await run('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)', ['admin', hash, 'admin']);
  }

  const student = await get('SELECT id FROM users WHERE username = ?', ['student1']);
  if (!student) {
    const hash = await bcrypt.hash('Student@123', 12);
    await run('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)', ['student1', hash, 'student']);
  }

  const exam = await get('SELECT id FROM exams LIMIT 1');
  if (!exam) {
    const inserted = await run(
      'INSERT INTO exams (title, duration_minutes, max_tab_switches, one_attempt_only, created_by) VALUES (?, ?, ?, ?, ?)',
      ['Sample Secure Exam', 15, 3, 1, 1]
    );

    const sampleQuestions = [
      ['Which protocol secures web traffic?', 'HTTP', 'FTP', 'HTTPS', 'SMTP', 'C'],
      ['Strong password storage uses?', 'Plaintext', 'Hashing', 'Base64', 'URL encoding', 'B'],
      ['SQL injection is prevented by?', 'Prepared statements', 'More RAM', 'CDN', 'Caching', 'A']
    ];

    for (const q of sampleQuestions) {
      await run(
        'INSERT INTO questions (exam_id, question_text, option_a, option_b, option_c, option_d, correct_option) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [inserted.lastID, q[0], q[1], q[2], q[3], q[4], q[5]]
      );
    }
  }
}

module.exports = { db, run, get, all, initDb };
