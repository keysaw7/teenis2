import { DEFAULT_SERVER_PORT } from "@teenis2/shared";
import { createServer } from "./server.ts";

const port = Number(process.env.PORT) || DEFAULT_SERVER_PORT;
await createServer().listen(port);
console.log(`Serveur de jeu prêt sur le port ${port}`);
