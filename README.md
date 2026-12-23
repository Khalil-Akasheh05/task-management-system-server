# Task Management System - Server

The backend (REST API) of a task management app with three roles:

- **Admin**: adds, edits and deletes users.
- **Manager**: creates and assigns tasks, gives feedback, sees reports, and can ask an AI assistant about their tasks.
- **Employee**: sees their assigned tasks, updates the status, and edits their profile.

Managers and employees also get notifications when a task is assigned or completed.

The frontend is in a separate repo: [task-management-system-client](https://github.com/Khalil-Akasheh05/task-management-system-client).

**Built with:** Node.js, Express, PostgreSQL, JSON Web Tokens (JWT) and the Claude API.

## API overview

| Path | Who can use it |
| --- | --- |
| `/api/auth` | Everyone (login) |
| `/api/admin` | Admins |
| `/api/manager` | Managers |
| `/api/manager/notifications` | Any logged-in user |
| `/api/employee` | Employees |
| `/api/assistant` | Managers |

Login returns a token that lasts one hour. Send it with every other request:

```
Authorization: Bearer <token>
```

A missing or invalid token gets `401`. A valid token with the wrong role gets `403`.

## The AI assistant

A manager can ask questions such as "Which tasks are overdue?". The frontend sends `POST /api/assistant` with `{ "message": "..." }` and gets back `{ "reply": "..." }`.

### How tool use works

Claude cannot open the database. The server gives it a *tool* that it can ask for, and the server does the work:

1. The server sends Claude the question and a list of tools. There is one: `get_tasks`.
2. If Claude needs data, it answers with a request to use `get_tasks`.
3. The server runs the SQL query and sends the rows back to Claude.
4. Claude reads the rows and writes the answer.

The server repeats this for at most 5 calls to Claude per question.

Good to know:

- The manager's id comes from the login token, so a manager only gets their own tasks.
- The tool only reads data. The assistant cannot change anything.
- Each question is separate. The assistant does not remember earlier messages.
- The question and the task rows (title, priority, deadline, status, assignee name) are sent to the Claude API.

The code is in `Routes/AssistantRoutes.js`.

## Setup

You need Node.js 20 or newer, PostgreSQL 18, and an API key from the [Claude Console](https://platform.claude.com/).

1. Install the packages:

   ```
   npm install
   ```

2. Create the database. `database.sql` is a PostgreSQL dump in custom format, so load it with `pg_restore`, not `psql`:

   ```
   createdb -U postgres task_management
   pg_restore -U postgres --no-owner -d task_management database/database.sql
   ```

3. Copy `.env.example` to `.env` and fill it in:

   | Name | Value |
   | --- | --- |
   | `PORT` | `5000` (the frontend expects this port) |
   | `DATABASE_URL` | `postgresql://USER:PASSWORD@localhost:5432/task_management` |
   | `JWT_SECRET` | A long random string |
   | `ANTHROPIC_API_KEY` | Your Claude API key |

   Never commit `.env`.

4. Start the server:

   ```
   npm run dev
   ```

5. Start the frontend by following the steps in its repo (`npm install`, then `npm run dev`).

## Known limitation

This is a learning project. Passwords are stored as plain text, so do not use real passwords or deploy it as it is.
