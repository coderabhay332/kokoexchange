import { PrismaClient } from "@prisma/client";
import { Client } from 'pg'; 
import dotenv from 'dotenv';

dotenv.config();

// Use Neon.tech connection string from environment variables
const DATABASE_URL = process.env.DATABASE_URL;
const DIRECT_URL = process.env.DIRECT_URL;

export const client = new PrismaClient({
    datasourceUrl: DATABASE_URL,
});
console.log(DATABASE_URL);


// Try to connect to Prisma client
client.$connect().then(() => {
    console.log("✅ Connected to Neon.tech database via Prisma");
}).catch((error) => {
    console.warn("Warning: Could not connect to Prisma client:", error instanceof Error ? error.message : String(error));
    console.log("Make sure your DATABASE_URL environment variable is set correctly for Neon.tech");
});

// For direct PostgreSQL queries (materialized views), we need to parse the connection string
let pgClient: Client | null = null;

if (DATABASE_URL) {
    try {
        // Parse the Neon.tech connection string
        const url = new URL(DATABASE_URL);
        const host = url.hostname;
        const port = parseInt(url.port) || 5432;
        const database = url.pathname.slice(1); // Remove leading slash
        const username = url.username;
        const password = url.password;

        pgClient = new Client({
            host,
            port,
            database,
            user: username,
            password,
            ssl: { rejectUnauthorized: false } // Required for Neon.tech
        });

        // Try to connect to PostgreSQL
        pgClient.connect().then(() => {
            console.log("✅ Connected to Neon.tech database via direct PostgreSQL client");
        }).catch((error) => {
            console.warn("Warning: Could not connect to PostgreSQL:", error instanceof Error ? error.message : String(error));
            console.log("This is expected if the database is not accessible or views don't exist yet.");
        });
    } catch (error) {
        console.warn("Warning: Could not parse DATABASE_URL:", error instanceof Error ? error.message : String(error));
        console.log("Make sure your DATABASE_URL is a valid PostgreSQL connection string");
    }
} else {
    console.warn("Warning: DATABASE_URL environment variable is not set");
    console.log("Please set your Neon.tech connection string in the DATABASE_URL environment variable");
}

async function refreshViews() {
    if (!pgClient) {
        console.log("Skipping materialized view refresh - PostgreSQL client not available");
        return;
    }

    try {
        await pgClient.query('REFRESH MATERIALIZED VIEW klines_1m');
        await pgClient.query('REFRESH MATERIALIZED VIEW klines_1h');
        await pgClient.query('REFRESH MATERIALIZED VIEW klines_1w');
        console.log("✅ Materialized views refreshed successfully");
    } catch (error) {
        console.warn("Warning: Could not refresh materialized views:", error instanceof Error ? error.message : String(error));
        console.log("This is expected if the views don't exist yet or there are permission issues.");
    }
}

// Initial refresh
refreshViews().catch((error) => {
    console.warn("Initial view refresh failed:", error instanceof Error ? error.message : String(error));
});

// Set up interval to refresh views every 10 seconds
setInterval(() => {
    refreshViews();
}, 1000 * 10);

console.log("🚀 Database service started - attempting to refresh materialized views every 10 seconds");
console.log("📊 Using Neon.tech database with Prisma ORM");
console.log("💡 Make sure your DATABASE_URL environment variable is set with your Neon.tech connection string");