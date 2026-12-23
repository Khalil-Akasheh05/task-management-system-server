import express from "express";
import pgClient from "../db.js";
import authentication from "../Middlewares/ManagerAuthentication.js";
import RolesAuthorization from "../Middlewares/RolesAuthorization.js";
import OwnDataOnly from "../Middlewares/OwnDataOnly.js";

const EmployeeRoutes = express.Router();

// Every route below needs a valid login token
EmployeeRoutes.use(authentication);
// ...and the employee role
EmployeeRoutes.use(RolesAuthorization("employee"));

EmployeeRoutes.get("/:id/tasks", OwnDataOnly, async (req, res) => {
  try {
    const result = await pgClient.query(
      "SELECT tasks.id, tasks.title, tasks.deadline, tasks.status, tasks.feedback_message, tasks.priority, u.full_name AS assigned_by_name from tasks JOIN users u ON tasks.assigned_by_id = u.id WHERE tasks.assigned_to_id = $1 AND NOT (tasks.deadline::date < CURRENT_DATE AND tasks.status != 'completed') ORDER BY tasks.deadline ASC",
      [req.params.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

EmployeeRoutes.put("/:id", OwnDataOnly, async (req, res) => {
  const { full_name, email, password } = req.body;

  try {
    const result = await pgClient.query(
      "UPDATE users SET full_name = $1, email = $2, password = $3 WHERE id = $4 RETURNING *",
      [full_name, email, password, req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "User not found" });
    }
    res.status(200).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

EmployeeRoutes.get("/:id/stats", OwnDataOnly, async (req, res) => {
  try {
    const result = await pgClient.query(
      "SELECT COUNT(*) AS total_tasks, COUNT(*) FILTER(WHERE status = 'completed') AS completed_tasks FROM tasks WHERE assigned_to_id = $1",
      [req.params.id]
    );
    const total = Number(result.rows[0].total_tasks);
    const completed = Number(result.rows[0].completed_tasks);

    const progress = total === 0 ? 0 : Math.round((completed / total) * 100);
    res.json({
      progress_percentage: progress,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

EmployeeRoutes.patch("/tasks/:taskId", async (req, res) => {
  const { status } = req.body;
  try {
    const result = await pgClient.query(
      "UPDATE tasks SET status = $1 WHERE id = $2 AND assigned_to_id = $3 RETURNING *",
      [status, req.params.taskId, req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Task not found" });
    }
    const task = result.rows[0]

    if(status === "completed"){
      await pgClient.query("INSERT INTO notifications (user_id, task_id ,message, notification_date) VALUES ($1, $2, $3, NOW())", [task.assigned_by_id, req.params.taskId, `Task "${task.title}" has been completed`])
    }
    res.status(200).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

EmployeeRoutes.get("/:id", OwnDataOnly, async(req, res)=>{
  try{
    const result = await pgClient.query("SELECT * FROM users WHERE id = $1", [req.params.id])
    if(result.rows.length === 0){
      return res.status(404).json({message: "User not found"})
    }
    res.status(200).json(result.rows[0])
  } catch(err){
    res.status(500).json({error: err.message})
  }
})

export default EmployeeRoutes;
