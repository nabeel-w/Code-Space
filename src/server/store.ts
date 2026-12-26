import "server-only";
import { db, type Database } from "@/db";
import { env } from "@/env";
import { createVault, parseKeys, type Vault } from "./crypto/vault";

/** What is needed to read and write users' private data. */
export type Store = { db: Database; vault: Vault };

let vault: Vault | undefined;

export const store = (): Store => ({
  db: db(),
  vault: (vault ??= createVault(parseKeys(env().ENCRYPTION_KEYS))),
});
