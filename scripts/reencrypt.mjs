// Encrypts every saved value again with the first key in ENCRYPTION_KEYS.
// Run it after adding a new key, and before removing the old one. Safe to repeat.
import { existsSync } from "node:fs";
import pg from "pg";
import {
  agentContext,
  createVault,
  parseKeys,
  snippetContext,
  variableContext,
} from "../src/server/crypto/vault.ts";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const vault = createVault(parseKeys(process.env.ENCRYPTION_KEYS ?? ""));

const TABLES = [
  { table: "snippet", key: "id", value: "content", context: snippetContext },
  { table: "variable", key: "name", value: "value", context: variableContext },
];

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
});
await client.connect();
try {
  for (const { table, key, value, context } of TABLES) {
    const { rows } = await client.query(
      `select user_id, ${key} as key, ${value} as value from ${table}`,
    );
    let changed = 0;
    for (const row of rows.filter((entry) => vault.isStale(entry.value))) {
      const where = context(row.user_id, row.key);
      const sealed = vault.encrypt(vault.decrypt(row.value, where), where);
      // Matching the old value leaves anything saved in the meantime alone.
      const result = await client.query(
        `update ${table} set ${value} = $1 where user_id = $2 and ${key} = $3 and ${value} = $4`,
        [sealed, row.user_id, row.key, row.value],
      );
      changed += result.rowCount;
    }
    console.log(`${table}: ${changed} of ${rows.length} encrypted again`);
  }

  const { rows } = await client.query("select id, credentials from agent_connection");
  for (const { id, credentials } of rows.filter((row) => vault.isStale(row.credentials))) {
    const sealed = vault.encrypt(vault.decrypt(credentials, agentContext(id)), agentContext(id));
    await client.query(
      "update agent_connection set credentials = $1 where id = $2 and credentials = $3",
      [sealed, id, credentials],
    );
    console.log("agent_connection: encrypted again");
  }
} finally {
  await client.end();
}
