import { Router } from "express";
import { customersController } from "../controllers/customers.controller.js";

export const customersRouter = Router();

customersRouter.get("/", customersController.getAll);
customersRouter.get("/by-email", customersController.getByEmail);
