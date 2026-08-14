import { Router } from "express";
import { profileLead } from "../controllers/profile.controller";
import { createProfileBatch, getProfileBatch, listProfileBatches } from "../controllers/batch.controller";
import { analyzeMarket } from "../controllers/market.controller";
import { searchQualifiedLeads } from "../controllers/lead.controller";
import { searchMarketLeads } from "../controllers/market-lead.controller";

export const profileRouter = Router();
profileRouter.post("/profile", profileLead);
profileRouter.post("/profile/batches", createProfileBatch);
profileRouter.get("/profile/batches", listProfileBatches);
profileRouter.get("/profile/batches/:batchId", getProfileBatch);
profileRouter.post("/market-analysis", analyzeMarket);
profileRouter.post("/leads/search", searchQualifiedLeads);
profileRouter.post("/leads/market-search", searchMarketLeads);
