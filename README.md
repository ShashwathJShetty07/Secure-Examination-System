# Secure Online Examination System (INS Mini Project)

Web-based exam platform built with Node.js, Express, EJS, and SQLite.

## What this project includes
- Role-based login (`admin`, `student`)
- Session-based authentication with single active session tracking
- Login protection (failed-attempt counter + temporary lockout)
- Admin exam management (create exam, add/edit/delete questions)
- Student exam flow (start attempt, timed submission, one-attempt policy)
- Anti-cheat signal (tab switch count and auto-submit threshold)
- Encrypted result payload + integrity hash verification
- Activity logs for key user actions
- Modernized UI with dashboard side navigation for admin/student pages

## Tech stack
- Backend: Express 4
- Template engine: EJS
- Database: SQLite3
- Security: `helmet`, `bcryptjs`, signed integrity checks, encrypted score storage
- Sessions: `express-session` + `connect-sqlite3`

## Project structure
```
src/
   server.js
   config.js
   db.js
   middleware/
      auth.js
      antiCheat.js
   routes/
      authRoutes.js
      adminRoutes.js
      studentRoutes.js
   services/
      cryptoService.js
      examService.js
      loggerService.js
   views/
      login.ejs
      adminDashboard.ejs
      adminResults.ejs
      questionBank.ejs
      studentDashboard.ejs
      studentResults.ejs
      examAttempt.ejs
public/
   css/styles.css
   js/exam.js
data/
   exam.db
   sessions.db
```

## Setup and run
1. Install Node.js 18+
2. From project root, install dependencies:
    - `npm install`
3. Start the server:
    - `npm start`
4. Open:
    - `http://localhost:3000`

## Default users (auto-created on first run)
- Admin: `admin` / `Admin@123`
- Student: `student1` / `Student@123`

## Scripts
- `npm start` → runs `node src/server.js`
- `npm run dev` → currently same as start

## Main routes
- Public/Auth:
   - `GET /login`
   - `POST /login`
   - `POST /logout`
- Admin:
   - `GET /admin`
   - `POST /admin/exams`
   - `GET /admin/questions/:examId`
   - `POST /admin/questions/:examId/add`
   - `POST /admin/questions/:examId/:questionId/edit`
   - `POST /admin/questions/:examId/:questionId/delete`
   - `GET /admin/results`
- Student:
   - `GET /student`
   - `POST /student/exam/:examId/start`
   - `GET /student/exam/:examId`
   - `POST /student/exam/:examId/submit`
   - `POST /student/exam/:examId/cheat`
   - `GET /student/results`

## Data initialization behavior
At startup (`initDb()`), the app automatically:
- creates all required tables if missing,
- inserts default users if missing,
- seeds one sample exam with sample questions if no exam exists.

## Configuration
Environment variables (optional):
- `PORT` (default: `3000`)
- `SESSION_SECRET` (default: dev fallback in `src/config.js`)
- `AES_SECRET` (default: dev fallback in `src/config.js`, trimmed to 32 chars)

For production, set strong values for `SESSION_SECRET` and `AES_SECRET`.

## Troubleshooting
- `EADDRINUSE: address already in use :::3000`
   - Another process is already using port 3000.
   - Stop that process, or run with a different port:
      - PowerShell: `$env:PORT=3001; npm start`
