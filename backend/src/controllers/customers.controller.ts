import { Request, Response, NextFunction } from "express";
import { customersService } from "../services/customers.service.js";

export const customersController = {
  async getAll(_req: Request, res: Response, next: NextFunction) {
    try {
      const customers = await customersService.getAllCustomers();
      res.json(customers);
    } catch (err) {
      next(err);
    }
  },

  async getByEmail(req: Request, res: Response, next: NextFunction) {
    try {
      const email = String(req.query.email ?? "");
      const customer = await customersService.getCustomerByEmail(email);
      res.json(customer);
    } catch (err) {
      next(err);
    }
  },
};
