import express from "express";
import cors from "cors";
import morgan from "morgan";
import dotenv from "dotenv";
import pgClient from "./db.js";
import AdminRoutes from "./Routes/AdminRoutes.js";
import EmployeeRoutes from "./Routes/EmployeeRoutes.js";
import ManagerRoutes from "./Routes/ManagerRoutes.js";
import AuthenticationRoutes from "./Routes/AuthenticationRoutes.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT;

app.use(cors());
app.use(express.json());
app.use(morgan("dev"));

// app.get("/", (req, res) => {
//   res.send("Hello There!");
// });

app.use("/api/admin", AdminRoutes);
app.use("/api/employee", EmployeeRoutes);
app.use("/api/manager", ManagerRoutes);
app.use("/api/auth", AuthenticationRoutes);

pgClient.connect().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
});
