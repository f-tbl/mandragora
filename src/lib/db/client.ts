import { type Db, MongoClient } from "mongodb";
import { dbEnv } from "@/lib/env";

// Survives dev hot reloads, which would otherwise open a new pool on every edit.
const globalForMongo = globalThis as { mongoClient?: Promise<MongoClient> };

export async function getDb(): Promise<Db> {
  globalForMongo.mongoClient ??= new MongoClient(dbEnv().MONGODB_URI)
    .connect()
    .catch((err) => {
      globalForMongo.mongoClient = undefined;
      throw err;
    });
  // Database name comes from the URI path (".../mandragora").
  return (await globalForMongo.mongoClient).db();
}

/** For scripts: lets the process exit once the work is done. */
export async function closeDb() {
  const client = globalForMongo.mongoClient;
  globalForMongo.mongoClient = undefined;
  if (client) await (await client).close();
}
