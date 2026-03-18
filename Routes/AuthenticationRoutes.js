import express from "express";
import pgClient from "../db.js";
import jwt from "jsonwebtoken"

const AuthenticationRoutes = express.Router();

AuthenticationRoutes.post("/", async(req, res)=>{
    const { email, password } = req.body;
    if(!email || !password){
        return res.status(400).json({message: "Email and Password are required"})
    }
    try{
        const result = await pgClient.query("SELECT id, full_name, role FROM users where email = $1 AND password = $2", [email, password]);
        if(result.rows.length === 0){
            return res.status(401).json({message: "Invalid email or password"})
        }
        const user = result.rows[0];
        
        const token = jwt.sign(
            {
                id: user.id,
                role: user.role
            },
            process.env.JWT_SECRET,
            {expiresIn: "1h"}
        );
        res.status(200).json({token, user});
    } catch(err){
        res.status(500).json({error: err.message})
    }
})

export default AuthenticationRoutes;
