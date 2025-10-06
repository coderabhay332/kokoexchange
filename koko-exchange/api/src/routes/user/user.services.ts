import { PrismaClient } from "@prisma/client";
const client = new PrismaClient();


export type User = {
    username: string;
    email: string;
    password: string;
}

export const createUser = async (user: User) => {

    const newUser = await client.user.create({
        data: {
            username: user.username,
            email: user.email,
            password: user.password
        }
    });
    return newUser;
}

export const getUserById = async (id: string) => {
    return client.user.findUnique({ where: { id } });
}

export const listUsers = async () => {
    return client.user.findMany({ orderBy: { createdAt: "desc" } });
}

export const updateUser = async (
    id: string,
    updates: Partial<Pick<User, "username" | "email" | "password">>
) => {
    return client.user.update({
        where: { id },
        data: updates   
    });
}

export const deleteUser = async (id: string) => {
    return client.user.delete({ where: { id } });
}

export const loginUser = async (user: User) => {
    return client.user.findFirst({ where: { email: user.email, password: user.password } });
}