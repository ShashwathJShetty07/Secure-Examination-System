const express = require('express');
const bcrypt = require('bcryptjs');
const { requireRole } = require('../middleware/auth');
const { all, get, run } = require('../db');
const { logActivity } = require('../services/loggerService');
const { safeResultView } = require('../services/examService');

const router = express.Router();

router.use(requireRole('admin'));

async function renderDashboard(res, { success = null, error = null } = {}) {
  const exams = await all('SELECT * FROM exams ORDER BY id DESC');
  const logs = await all('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 20');
  const students = await all(
    'SELECT id, username, created_at FROM users WHERE role = ? ORDER BY id DESC LIMIT 20',
    ['student']
  );
  return res.render('adminDashboard', { exams, logs, students, success, error });
}

router.get('/', async (req, res) => {
  await renderDashboard(res);
});

router.get('/questions/:examId', async (req, res) => {
  const exam = await get('SELECT * FROM exams WHERE id = ?', [req.params.examId]);
  const questions = await all('SELECT * FROM questions WHERE exam_id = ? ORDER BY id DESC', [req.params.examId]);
  res.render('questionBank', { exam, questions, error: null });
});

router.post('/exams', async (req, res) => {
  const { title, durationMinutes, maxTabSwitches } = req.body;
  await run(
    'INSERT INTO exams (title, duration_minutes, max_tab_switches, one_attempt_only, created_by) VALUES (?, ?, ?, ?, ?)',
    [title, Number(durationMinutes), Number(maxTabSwitches || 3), 1, req.user.id]
  );
  await logActivity({ userId: req.user.id, type: 'EXAM_CREATED', details: `Exam: ${title}`, ip: req.ip });
  res.redirect('/admin');
});

router.post('/students', async (req, res) => {
  const username = (req.body.username || '').trim();
  const password = req.body.password || '';

  if (!username || !password) {
    return renderDashboard(res, { error: 'Username and password are required.' });
  }

  if (password.length < 6) {
    return renderDashboard(res, { error: 'Password must be at least 6 characters long.' });
  }

  const existing = await get('SELECT id FROM users WHERE username = ?', [username]);
  if (existing) {
    return renderDashboard(res, { error: 'Username already exists. Choose another one.' });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await run('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)', [username, passwordHash, 'student']);
  await logActivity({ userId: req.user.id, type: 'STUDENT_CREATED', details: `Student: ${username}`, ip: req.ip });

  return renderDashboard(res, { success: `Student "${username}" created successfully.` });
});

router.post('/questions/:examId/add', async (req, res) => {
  const { questionText, optionA, optionB, optionC, optionD, correctOption } = req.body;
  await run(
    'INSERT INTO questions (exam_id, question_text, option_a, option_b, option_c, option_d, correct_option) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [req.params.examId, questionText, optionA, optionB, optionC, optionD, correctOption]
  );
  await logActivity({ userId: req.user.id, type: 'QUESTION_ADDED', details: `Exam ${req.params.examId}`, ip: req.ip });
  res.redirect(`/admin/questions/${req.params.examId}`);
});

router.post('/questions/:examId/:questionId/edit', async (req, res) => {
  const { questionText, optionA, optionB, optionC, optionD, correctOption } = req.body;
  await run(
    `UPDATE questions
     SET question_text = ?, option_a = ?, option_b = ?, option_c = ?, option_d = ?, correct_option = ?
     WHERE id = ? AND exam_id = ?`,
    [questionText, optionA, optionB, optionC, optionD, correctOption, req.params.questionId, req.params.examId]
  );
  await logActivity({ userId: req.user.id, type: 'QUESTION_EDITED', details: `Q:${req.params.questionId}`, ip: req.ip });
  res.redirect(`/admin/questions/${req.params.examId}`);
});

router.post('/questions/:examId/:questionId/delete', async (req, res) => {
  await run('DELETE FROM questions WHERE id = ? AND exam_id = ?', [req.params.questionId, req.params.examId]);
  await logActivity({ userId: req.user.id, type: 'QUESTION_DELETED', details: `Q:${req.params.questionId}`, ip: req.ip });
  res.redirect(`/admin/questions/${req.params.examId}`);
});

router.get('/results', async (req, res) => {
  const rows = await all(
    `SELECT r.*, u.username, e.title
     FROM results r
     JOIN users u ON u.id = r.student_id
     JOIN exams e ON e.id = r.exam_id
     ORDER BY r.id DESC`
  );

  const results = rows.map((r) => ({ ...safeResultView(r), username: r.username, examTitle: r.title }));
  res.render('adminResults', { results });
});

module.exports = router;
