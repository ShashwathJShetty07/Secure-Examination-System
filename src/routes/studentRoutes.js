const express = require('express');
const { requireRole } = require('../middleware/auth');
const { all, get, run } = require('../db');
const { logActivity } = require('../services/loggerService');
const {
  buildShuffledExam,
  serializeForAttempt,
  finalizeAttempt,
  safeResultView,
  newAttemptToken
} = require('../services/examService');

const router = express.Router();

router.use(requireRole('student'));

router.get('/', async (req, res) => {
  const exams = await all('SELECT * FROM exams ORDER BY id DESC');
  const resultRows = await all('SELECT * FROM results WHERE student_id = ? ORDER BY id DESC', [req.user.id]);
  const results = resultRows.map(safeResultView);
  res.render('studentDashboard', { exams, results });
});

router.post('/exam/:examId/start', async (req, res) => {
  const examId = Number(req.params.examId);
  const exam = await get('SELECT * FROM exams WHERE id = ?', [examId]);
  if (!exam) return res.status(404).send('Exam not found');

  const existingResult = await get('SELECT id FROM results WHERE exam_id = ? AND student_id = ?', [examId, req.user.id]);
  if (exam.one_attempt_only && existingResult) {
    return res.status(403).send('One attempt already used');
  }

  const existingAttempt = await get('SELECT * FROM attempts WHERE exam_id = ? AND student_id = ?', [examId, req.user.id]);
  if (existingAttempt && existingAttempt.status === 'in_progress') {
    return res.redirect(`/student/exam/${examId}`);
  }

  if (!existingAttempt) {
    const shuffled = await buildShuffledExam(examId);
    const payload = serializeForAttempt(shuffled);
    const token = newAttemptToken();

    await run(
      `INSERT INTO attempts (exam_id, student_id, started_at, status, tab_switch_count, attempt_token, shuffled_payload)
       VALUES (?, ?, ?, 'in_progress', 0, ?, ?)`,
      [examId, req.user.id, new Date().toISOString(), token, payload]
    );
    await logActivity({ userId: req.user.id, type: 'EXAM_STARTED', details: `Exam ${examId}`, ip: req.ip });
  }

  return res.redirect(`/student/exam/${examId}`);
});

router.get('/exam/:examId', async (req, res) => {
  const examId = Number(req.params.examId);
  const exam = await get('SELECT * FROM exams WHERE id = ?', [examId]);
  const attempt = await get('SELECT * FROM attempts WHERE exam_id = ? AND student_id = ?', [examId, req.user.id]);

  if (!attempt || attempt.status !== 'in_progress') {
    return res.redirect('/student');
  }

  const questions = JSON.parse(attempt.shuffled_payload).map((q) => ({
    questionId: q.questionId,
    questionText: q.questionText,
    options: q.options
  }));

  const endAt = new Date(new Date(attempt.started_at).getTime() + exam.duration_minutes * 60 * 1000).toISOString();

  return res.render('examAttempt', {
    exam,
    attempt,
    questions,
    endAt,
    maxTabSwitches: exam.max_tab_switches
  });
});

router.post('/exam/:examId/submit', async (req, res) => {
  const examId = Number(req.params.examId);
  const attempt = await get('SELECT * FROM attempts WHERE exam_id = ? AND student_id = ?', [examId, req.user.id]);
  if (!attempt || attempt.status !== 'in_progress') return res.redirect('/student');

  const exam = await get('SELECT * FROM exams WHERE id = ?', [examId]);
  const allowedUntil = new Date(new Date(attempt.started_at).getTime() + exam.duration_minutes * 60 * 1000).getTime();
  const now = Date.now();
  const status = now > allowedUntil ? 'auto_submitted' : 'submitted';

  const answers = req.body.answers || {};
  await finalizeAttempt({
    attemptId: attempt.id,
    examId,
    studentId: req.user.id,
    answers,
    endedAt: new Date().toISOString(),
    status
  });

  await logActivity({ userId: req.user.id, type: 'EXAM_SUBMITTED', details: `Exam ${examId} (${status})`, ip: req.ip });
  return res.redirect('/student');
});

router.post('/exam/:examId/cheat', async (req, res) => {
  const examId = Number(req.params.examId);
  const attempt = await get('SELECT * FROM attempts WHERE exam_id = ? AND student_id = ?', [examId, req.user.id]);
  const exam = await get('SELECT * FROM exams WHERE id = ?', [examId]);

  if (!attempt || attempt.status !== 'in_progress') {
    return res.json({ ok: false, submitted: false });
  }

  const newCount = attempt.tab_switch_count + 1;
  await run('UPDATE attempts SET tab_switch_count = ? WHERE id = ?', [newCount, attempt.id]);
  await logActivity({ userId: req.user.id, type: 'TAB_SWITCH', details: `Exam ${examId}; count ${newCount}`, ip: req.ip });

  if (newCount >= exam.max_tab_switches) {
    await finalizeAttempt({
      attemptId: attempt.id,
      examId,
      studentId: req.user.id,
      answers: {},
      endedAt: new Date().toISOString(),
      status: 'auto_submitted'
    });
    await logActivity({ userId: req.user.id, type: 'AUTO_SUBMIT_CHEAT', details: `Exam ${examId}`, ip: req.ip });
    return res.json({ ok: true, submitted: true });
  }

  return res.json({ ok: true, submitted: false, count: newCount });
});

router.get('/results', async (req, res) => {
  const rows = await all(
    `SELECT r.*, e.title
     FROM results r
     JOIN exams e ON e.id = r.exam_id
     WHERE r.student_id = ?
     ORDER BY r.id DESC`,
    [req.user.id]
  );

  const results = rows.map((r) => ({ ...safeResultView(r), examTitle: r.title }));
  return res.render('studentResults', { results });
});

module.exports = router;
