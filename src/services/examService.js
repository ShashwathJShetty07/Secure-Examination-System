const crypto = require('crypto');
const { all, get, run } = require('../db');
const { encrypt, decrypt, sign } = require('./cryptoService');

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function buildShuffledExam(examId) {
  const rows = await all(
    'SELECT id, question_text, option_a, option_b, option_c, option_d, correct_option FROM questions WHERE exam_id = ? ORDER BY RANDOM()',
    [examId]
  );

  return rows.map((q) => {
    const options = [
      { key: 'A', text: q.option_a },
      { key: 'B', text: q.option_b },
      { key: 'C', text: q.option_c },
      { key: 'D', text: q.option_d }
    ];
    const shuffledOptions = shuffleArray(options);

    return {
      questionId: q.id,
      questionText: q.question_text,
      options: shuffledOptions,
      correctOriginal: q.correct_option
    };
  });
}

function serializeForAttempt(questions) {
  return JSON.stringify(
    questions.map((q) => ({
      questionId: q.questionId,
      questionText: q.questionText,
      options: q.options,
      correctOriginal: q.correctOriginal
    }))
  );
}

function calculateScore(serializedPayload, answers) {
  const questions = JSON.parse(serializedPayload);
  let score = 0;

  for (const q of questions) {
    const selected = answers[String(q.questionId)] || '';
    const optionObj = q.options.find((opt) => opt.key === selected);
    if (optionObj && optionObj.key === q.correctOriginal) {
      score += 1;
    }
  }

  return { score, total: questions.length };
}

async function finalizeAttempt({ attemptId, examId, studentId, answers, endedAt, status }) {
  const attempt = await get('SELECT * FROM attempts WHERE id = ?', [attemptId]);
  if (!attempt || attempt.status === 'submitted') {
    return null;
  }

  const parsedAnswers = typeof answers === 'string' ? JSON.parse(answers) : answers;
  const { score, total } = calculateScore(attempt.shuffled_payload, parsedAnswers || {});

  const encryptedScore = encrypt(JSON.stringify({ score, answers: parsedAnswers || {} }));
  const integrity = sign(`${examId}:${studentId}:${encryptedScore}:${total}:${endedAt}`);

  await run('UPDATE attempts SET ended_at = ?, status = ? WHERE id = ?', [endedAt, status || 'submitted', attemptId]);
  await run(
    'INSERT INTO results (exam_id, student_id, score_cipher, total_questions, submitted_at, integrity_hash) VALUES (?, ?, ?, ?, ?, ?)',
    [examId, studentId, encryptedScore, total, endedAt, integrity]
  );

  return { score, total };
}

function safeResultView(resultRow) {
  const computed = sign(`${resultRow.exam_id}:${resultRow.student_id}:${resultRow.score_cipher}:${resultRow.total_questions}:${resultRow.submitted_at}`);
  const tampered = computed !== resultRow.integrity_hash;
  let parsed = { score: 0 };

  if (!tampered) {
    parsed = JSON.parse(decrypt(resultRow.score_cipher));
  }

  return {
    examId: resultRow.exam_id,
    studentId: resultRow.student_id,
    score: tampered ? 'INVALID' : parsed.score,
    total: resultRow.total_questions,
    submittedAt: resultRow.submitted_at,
    tampered
  };
}

function newAttemptToken() {
  return crypto.randomBytes(24).toString('hex');
}

module.exports = {
  buildShuffledExam,
  serializeForAttempt,
  finalizeAttempt,
  safeResultView,
  newAttemptToken
};
