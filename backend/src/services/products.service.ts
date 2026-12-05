import { prisma } from "../config/prisma.js";

export const productsService = {
  async getAllProducts() {
    return prisma.product.findMany({
      include: { category: true },
      orderBy: { name: "asc" },
    });
  },
};
