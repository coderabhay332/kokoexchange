import { Request, Response } from "express";
import {
    createUser as createUserService,
    getUserById,
    listUsers,
    updateUser,
    deleteUser,
    loginUser as loginUserService
} from "./user.services";

export const loginUserController = async (req: Request, res: Response) => {
    try {
        const user = await loginUserService(req.body);
        res.json(user);
    } catch (e: any) {
        res.status(400).json({ message: e?.message ?? "Failed to login user" });
    }
}

export const createUser = async (req: Request, res: Response) => {
    try {
        const user = await createUserService(req.body);
        res.status(201).json(user);
    } catch (e: any) {
        res.status(400).json({ message: e?.message ?? "Failed to create user" });
    }
}

export const getUser = async (req: Request, res: Response) => {
    try {
        const user = await getUserById(req.params.id);
        if (!user) return res.status(404).json({ message: "User not found" });
        res.json(user);
    } catch (e: any) {
        res.status(400).json({ message: e?.message ?? "Failed to fetch user" });
    }
}

export const getUsers = async (_req: Request, res: Response) => {
    try {
        const users = await listUsers();
        res.json(users);
    } catch (e: any) {
        res.status(400).json({ message: e?.message ?? "Failed to list users" });
    }
}

export const putUser = async (req: Request, res: Response) => {
    try {
        const updated = await updateUser(req.params.id, req.body);
        res.json(updated);
    } catch (e: any) {
        res.status(400).json({ message: e?.message ?? "Failed to update user" });
    }
}

export const removeUser = async (req: Request, res: Response) => {
    try {
        const removed = await deleteUser(req.params.id);
        res.json(removed);
    } catch (e: any) {
        res.status(400).json({ message: e?.message ?? "Failed to delete user" });
    }
}

export const loginUser = async (req: Request, res: Response) => {
    try {
        const user = await loginUserService(req.body);
        res.json(user);
    } catch (e: any) {
        res.status(400).json({ message: e?.message ?? "Failed to login user" });
    }
}