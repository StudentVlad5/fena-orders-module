import { Request, Response } from "express";
import { emailService } from "../services/email.service.js";

export const systemController = {
  getEmailSimulation(_req: Request, res: Response) {
    res.json({ simulateEmailFailure: emailService.getSimulateFailure() });
  },

  setEmailSimulation(req: Request, res: Response) {
    const simulate = Boolean(req.body?.simulateEmailFailure);
    emailService.setSimulateFailure(simulate);
    res.json({ simulateEmailFailure: emailService.getSimulateFailure() });
  },
};
