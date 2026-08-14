import { env } from "./config/env";
import { app } from "./app";

app.listen(env.PORT, () => console.info(`Lead intelligence service listening on port ${env.PORT}`));
