import { WebSocketServer } from "ws";
import { UserManager } from "./UserManager";

const wss = new WebSocketServer({ port: 3001 });

console.log("WebSocket server starting on port 3001...");

wss.on("connection", (ws) => {
    console.log("New WebSocket connection established");
    UserManager.getInstance().addUser(ws);
});

wss.on("error", (error) => {
    console.error("WebSocket server error:", error);
});

process.on("SIGINT", () => {
    console.log("Shutting down WebSocket server...");
    wss.close(() => {
        process.exit(0);
    });
});

console.log("WebSocket server is running on port 3001");

