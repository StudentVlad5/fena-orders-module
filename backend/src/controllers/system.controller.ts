import { Request, Response, NextFunction } from "express";
import { emailService } from "../services/email.service.js";

export const systemController = {
  async getEmailSimulation(_req: Request, res: Response, next: NextFunction) {
    try {
      const simulateEmailFailure = await emailService.getSimulateFailure();
      res.json({ simulateEmailFailure });
    } catch (err) {
      next(err);
    }
  },

  async setEmailSimulation(req: Request, res: Response, next: NextFunction) {
    try {
      const simulate = Boolean(req.body?.simulateEmailFailure);
      await emailService.setSimulateFailure(simulate);
      const current = await emailService.getSimulateFailure();
      res.json({ simulateEmailFailure: current });
    } catch (err) {
      next(err);
    }
  },
};
