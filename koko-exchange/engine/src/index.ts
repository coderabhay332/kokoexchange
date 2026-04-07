import { createClient, } from "redis";
import { Engine } from "./trade/Engine";


async function main() {
    const engine = new Engine(); 
    const defaultUrl = process.env.NODE_ENV === 'production' ? 'redis://redis:6379' : 'redis://localhost:6379';
    const redisUrl = process.env.REDIS_URL || defaultUrl;
    const redisClient = createClient({ url: redisUrl });
    
    try {
        await redisClient.connect();
        console.log("connected to redis");
    } catch (error) {
        console.error("Failed to connect to Redis:", error);
        process.exit(1);
    }

    while (true) {
        try {
            const response = await redisClient.rPop("messages" as string)
            if (!response) {
                // No message, wait a bit before checking again
                await new Promise(resolve => setTimeout(resolve, 100));
            } else {
                console.log("Processing message:", response);
                engine.process(JSON.parse(response));
            }
        } catch (error) {
            console.error("Error processing message:", error);
        }
    }
}

main().catch(console.error);