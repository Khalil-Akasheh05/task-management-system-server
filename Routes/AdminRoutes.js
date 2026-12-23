import express from "express";
import pgClient from "../db.js";
import RolesAuthorization from "../Middlewares/RolesAuthorization.js";
import authentication from "../Middlewares/ManagerAuthentication.js";

const AdminRoutes = express.Router();

// Every route below needs a valid login token
AdminRoutes.use(authentication);
// ...and the admin role
AdminRoutes.use(RolesAuthorization("admin"));

AdminRoutes.post("/", async (req, res) => {
  const { full_name, email, password, role } = req.body;
  if(!full_name || !email || !password || !role){
    return res.status(400).json({message: "Missing required fields"})
  }
  try {
    const result = await pgClient.query(
      "INSERT INTO users (full_name, email, password, role) VALUES ($1, $2, $3, $4) RETURNING *",
      [full_name, email, password, role]
    );
    res.status(200).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

AdminRoutes.delete("/:id", async (req, res) => {
  try {
    const result = await pgClient.query(
      "DELETE FROM users WHERE id = $1 RETURNING *",
      [req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "User not found" });
    }
    res.status(200).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

AdminRoutes.put("/:id", async (req, res) => {
  const { full_name, email, password, role } = req.body;

  try {
    const result = await pgClient.query(
      "UPDATE users SET full_name = $1, email = $2, password = $3, role = $4 WHERE id = $5 RETURNING *",
      [full_name, email, password, role, req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "User not found" });
    }
    res.status(200).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

AdminRoutes.get("/", async (req, res) => {
  try {
    const result = await pgClient.query("SELECT * FROM users");
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

AdminRoutes.get("/:id", async(req, res)=>{
  try{
    const result = await pgClient.query("SELECT * FROM users WHERE id = $1", [req.params.id])
    if(result.rows.length === 0){
      return res.status(404).json({message: "User not found"})
    }
    res.status(200).json(result.rows[0])
  }catch(err){
    res.status(500).json({error: err.message})
  }
})

export default AdminRoutes;
