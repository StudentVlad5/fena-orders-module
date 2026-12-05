import { Request, Response, NextFunction } from "express";
import { productsService } from "../services/products.service.js";

export const productsController = {
  async getAll(_req: Request, res: Response, next: NextFunction) {
    try {
      const products = await productsService.getAllProducts();
      res.json(products);
    } catch (err) {
      next(err);
    }
  },
};
