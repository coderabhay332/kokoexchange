import { Router } from "express";
import { createUser, getUser, getUsers, putUser, removeUser, loginUser } from "./user.controllers";
import cors from "cors";

export const userRouter = Router();

userRouter.use(cors())

userRouter.post("/", createUser);
userRouter.post("/login", loginUser);
userRouter.get("/", getUsers);
userRouter.get("/:id", getUser);
userRouter.put("/:id", putUser);
userRouter.delete("/:id", removeUser);



