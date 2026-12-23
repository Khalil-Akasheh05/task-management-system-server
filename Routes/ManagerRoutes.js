import express from "express";
import pgClient from "../db.js";
import authentication from "../Middlewares/ManagerAuthentication.js";
import RolesAuthorization from "../Middlewares/RolesAuthorization.js";
import OwnDataOnly from "../Middlewares/OwnDataOnly.js";
import pg from "pg";

pg.types.setTypeParser(1082, (value) => value);

const ManagerRoutes = express.Router();

// Every route below needs a valid login token
ManagerRoutes.use(authentication);

// Employees use these two as well, so they come before the manager check
ManagerRoutes.get("/notifications/:id", OwnDataOnly, async (req, res) => {
  try {
    const result = await pgClient.query(
      "SELECT * FROM notifications where user_id = $1 AND status = 'not read' ORDER BY notification_date DESC",
      [req.params.id],
    );
    res.status(200).json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

ManagerRoutes.patch("/notifications/:id", async (req, res) => {
  try {
    const result = await pgClient.query(
      "UPDATE notifications SET status = 'read' WHERE id = $1 AND user_id = $2 RETURNING *",
      [req.params.id, req.user.id],
    );
    if (result.rows.length === 0) {
      return res.status(400).json({ message: "Notification not found" });
    }
    res.status(200).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Every route below also needs the manager role
ManagerRoutes.use(RolesAuthorization("manager"));

ManagerRoutes.get("/:id/stats", OwnDataOnly, async (req, res) => {
  try {
    const result = await pgClient.query(
      "SELECT COUNT(*) as total_tasks, COUNT(*) FILTER(WHERE status = 'pending' AND NOT(deadline::date < CURRENT_DATE)) AS pending_tasks, COUNT(*) FILTER(WHERE status = 'in progress') AS in_progress_tasks, COUNT(*) FILTER(WHERE status = 'completed') AS completed_tasks, COUNT(*) FILTER(WHERE deadline < CURRENT_DATE AND status != 'completed') AS overdue_tasks FROM tasks where assigned_by_id = $1",
      [req.params.id],
    );
    const total = Number(result.rows[0].total_tasks);
    const pending = Number(result.rows[0].pending_tasks);
    const in_progress = Number(result.rows[0].in_progress_tasks);
    const completed = Number(result.rows[0].completed_tasks);
    const overdue = Number(result.rows[0].overdue_tasks);
    const progress = total === 0 ? 0 : Math.round((completed / total) * 100);
    res.json({
      total_tasks: total,
      pending_tasks: pending,
      in_progress_tasks: in_progress,
      completed_tasks: completed,
      overdue_tasks: overdue,
      progress_percentage: progress,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

ManagerRoutes.get("/:id/tasks", OwnDataOnly, async (req, res) => {
  try {
    const result = await pgClient.query(
      `SELECT 
        tasks.id, 
        tasks.title, 
        tasks.priority, 
        tasks.assigned_to_id, 
        tasks.deadline, 
        tasks.status, 
        tasks.feedback_message, 
        u.full_name AS assigned_to_name,
        (tasks.deadline < CURRENT_DATE AND tasks.status != 'completed') as is_overdue
      FROM tasks
      LEFT JOIN users u ON tasks.assigned_to_id = u.id
      WHERE tasks.assigned_by_id = $1`,
      [req.params.id],
    );
    res.status(200).json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

ManagerRoutes.post("/:id", OwnDataOnly, async (req, res) => {
  const { title, description, assigned_to_id, deadline, priority } = req.body;
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const deadlineDate = new Date(deadline);
    if (deadlineDate < today) {
      return res.status(400).json({
        error: "Deadline cannot be in the past",
      });
    }
    const result = await pgClient.query(
      "INSERT INTO tasks (title, description, assigned_to_id, deadline, priority, assigned_by_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *",
      [title, description, assigned_to_id, deadline, priority, req.params.id],
    );
    const task = result.rows[0];
    if(task.assigned_to_id){await pgClient.query(
      "INSERT INTO notifications (user_id, task_id, message, notification_date) VALUES ($1, $2, $3, NOW())",
      [task.assigned_to_id, task.id, `You received a new task: ${task.title}`],
    );
  }
    res.status(200).json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

ManagerRoutes.put("/tasks/:taskId", async (req, res) => {
  const { title, description, assigned_to_id, deadline, priority } = req.body;
  try {
    const result = await pgClient.query(
      "UPDATE tasks SET title = $1, description = $2, assigned_to_id = $3, deadline = $4::date, priority = $5 WHERE id = $6 AND assigned_by_id = $7 RETURNING *",
      [
        title,
        description,
        assigned_to_id,
        deadline,
        priority,
        req.params.taskId,
        req.user.id,
      ],
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Task not found" });
    }
    const task = result.rows[0]
     if(task.assigned_to_id){await pgClient.query(
      "INSERT INTO notifications (user_id, task_id, message, notification_date) VALUES ($1, $2, $3, NOW())",
      [task.assigned_to_id, task.id, `You received a new task: ${task.title}`],
    );
  }
  res.status(200).json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

ManagerRoutes.delete("/tasks/:taskId", async (req, res) => {
  try {
     await pgClient.query(
      "DELETE FROM notifications WHERE task_id IN (SELECT id FROM tasks WHERE id = $1 AND assigned_by_id = $2)",
      [req.params.taskId, req.user.id]
    );
    const result = await pgClient.query(
      "DELETE FROM tasks WHERE id = $1 AND assigned_by_id = $2 RETURNING *",
      [req.params.taskId, req.user.id],
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Task not found" });
    }
    res.status(200).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

ManagerRoutes.get("/", async (req, res) => {
  try {
    const result = await pgClient.query(
      "SELECT id, full_name FROM users WHERE role = 'employee'",
    );
    res.status(200).json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

ManagerRoutes.patch("/:id", async (req, res) => {
  const { feedback_message } = req.body;
  try {
    const result = await pgClient.query(
      "UPDATE tasks SET feedback_message = $1 where id = $2 AND assigned_by_id = $3 RETURNING *",
      [feedback_message, req.params.id, req.user.id],
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Task not found" });
    }
    res.status(200).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

ManagerRoutes.get("/tasks/:taskId", authentication, async (req, res) => {
  try {
    const result = await pgClient.query(
      "SELECT * FROM tasks WHERE id = $1 AND assigned_by_id = $2",
      [req.params.taskId, req.user.id],
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Task not found" });
    }
    res.status(200).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default ManagerRoutes;
