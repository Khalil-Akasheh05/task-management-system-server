import express from "express";
import Anthropic from "@anthropic-ai/sdk";
import pgClient from "../db.js";
import authentication from "../Middlewares/ManagerAuthentication.js";
import RolesAuthorization from "../Middlewares/RolesAuthorization.js";

const AssistantRoutes = express.Router();
const client = new Anthropic();

AssistantRoutes.use(authentication);
AssistantRoutes.use(RolesAuthorization("manager"));

// The action Claude can use
const tools = [
  {
    name: "get_tasks",
    description:
      "Get all tasks created by the logged-in manager, with assignee, deadline, status and whether each is overdue.",
    input_schema: { type: "object", properties: {} },
  },
];

const getTasks = async (managerId) => {
  const result = await pgClient.query(
    `SELECT tasks.id, tasks.title, tasks.priority, tasks.deadline, tasks.status,
      u.full_name AS assigned_to,
      (tasks.deadline < CURRENT_DATE AND tasks.status != 'completed') AS is_overdue
    FROM tasks LEFT JOIN users u ON tasks.assigned_to_id = u.id
    WHERE tasks.assigned_by_id = $1`,
    [managerId]
  );
  return result.rows;
};

AssistantRoutes.post("/", async (req, res) => {
  const { message } = req.body ?? {};
  if (!message) return res.status(400).json({ message: "Message is required" });

  try {
    const messages = [{ role: "user", content: message }];

    for (let i = 0; i < 5; i++) {
      const response = await client.messages.create({
        model: "claude-haiku-5-5",
        max_tokens: 1024,
        system: "You help a manager with their tasks. Only use data from the tools.",
        tools,
        messages,
      });

      // No action needed: send the answer
      if (response.stop_reason !== "tool_use") {
        const reply = response.content
          .filter((b) => b.type === "text")
          .map((b) => b.text)
          .join("");
        return res.json({ reply });
      }

      // Claude asked for tasks: get them and send them back
      messages.push({ role: "assistant", content: response.content });
      const results = [];
      for (const block of response.content) {
        if (block.type === "tool_use") {
          const tasks = await getTasks(req.user.id);
          results.push({
            type: "tool_result",
            tool_use_id: block.id,
            content: JSON.stringify(tasks),
          });
        }
      }
      messages.push({ role: "user", content: results });
    }

    res.status(500).json({ message: "The assistant took too many steps" });
  } catch (err) {
    console.error("Claude Error:", err);
    res.status(500).json({ message: "Failed to communicate with AI" });
  }
});

export default AssistantRoutes;