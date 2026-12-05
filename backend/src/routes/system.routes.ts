import { Router } from "express";
import { systemController } from "../controllers/system.controller.js";

export const systemRouter = Router();

systemRouter.get("/email-simulation", systemController.getEmailSimulation);
systemRouter.post("/email-simulation", systemController.setEmailSimulation);
