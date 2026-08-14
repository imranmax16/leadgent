import cors from "cors";
import express, { NextFunction, Request, Response } from "express";
import { resolve } from "path";
import { ZodError } from "zod";
import { env } from "./config/env";
import { profileRouter } from "./routes/profile.routes";

const app = express();
app.use(cors());
app.use(express.text({ type: ["text/csv", "application/csv"], limit: "1mb" }));
app.use(express.json({ limit: "1mb" }));
app.use(express.static(resolve(process.cwd(), "public")));
app.use("/api/v1", profileRouter);

app.use((error: unknown, _request: Request, response: Response, _next: NextFunction): void => {
  const status = error instanceof ZodError || (error instanceof Error && /domain must|CSV|Request body must/.test(error.message)) ? 400 : 502;
  const message = error instanceof Error ? error.message : "Unexpected server error.";
  response.status(status).json({ error: message });
});

app.listen(env.PORT, () => console.info(`Lead intelligence service listening on port ${env.PORT}`));
