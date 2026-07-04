import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { URL } from "url";

try {
  process.loadEnvFile(".env");
} catch (error) {
  if (error.code !== "ENOENT") {
    throw error;
  }
}

const globalForPrisma = globalThis;

let poolConfig;
const dbUrl = process.env.DATABASE_URL;
if (dbUrl) {
  try {
    const parsed = new URL(dbUrl);
    poolConfig = {
      host: parsed.hostname,
      port: parseInt(parsed.port || "5432"),
      user: parsed.username,
      password: parsed.password,
      database: parsed.pathname.replace(/^\//, ""),
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    };
  } catch (e) {
    poolConfig = { connectionString: dbUrl, max: 10 };
  }
} else {
  poolConfig = { connectionString: dbUrl, max: 10 };
}

const pool =
  globalForPrisma.pool ||
  new Pool(poolConfig);

const adapter = new PrismaPg(pool);

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.pool = pool;
}
