const path = require('path');
const express = require('express');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const helmet = require('helmet');

const { port, sessionSecret } = require('./config');
const { initDb } = require('./db');
const { attachUser, requireAuth } = require('./middleware/auth');
const { antiCheatHeaders } = require('./middleware/antiCheat');

const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const studentRoutes = require('./routes/studentRoutes');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use('/public', express.static(path.join(__dirname, '..', 'public')));

app.use(
  session({
    store: new SQLiteStore({ db: 'sessions.db', dir: path.join(__dirname, '..', 'data') }),
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: false, maxAge: 1000 * 60 * 60 }
  })
);

app.use(attachUser);
app.use(antiCheatHeaders);

app.get('/', (req, res) => {
  if (!req.user) return res.redirect('/login');
  return res.redirect(req.user.role === 'admin' ? '/admin' : '/student');
});

app.use('/', authRoutes);
app.use('/admin', requireAuth, adminRoutes);
app.use('/student', requireAuth, studentRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send('Internal server error');
});

initDb().then(() => {
  app.listen(port, () => {
    console.log(`Secure Online Examination System running on http://localhost:${port}`);
  });
});
