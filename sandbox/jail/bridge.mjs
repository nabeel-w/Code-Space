// Connects /run/bridge/socket, which src/server/live/guard.mjs uses from outside the
// jail, to the server inside. Runs as its own user, see jail.sh.
import { connect, createServer } from "node:net";

createServer((outside) => {
  const inside = connect(3000, "127.0.0.1");
  outside.pipe(inside).pipe(outside);
  outside.on("error", () => {}).on("close", () => inside.destroySoon());
  inside.on("error", () => {}).on("close", () => outside.destroySoon());
}).listen("/run/bridge/socket");
