import { prisma } from "../config/prisma.js";
import { BusinessError } from "../types/errors.js";

export const customersService = {
  async getAllCustomers() {
    return prisma.customer.findMany({
      include: {
        deliveryCountry: true,
        orderCurrency: true,
        discountCoupons: true,
      },
      orderBy: { name: "asc" },
    });
  },

  async getCustomerByEmail(emailInput: string) {
    const email = emailInput.trim().toLowerCase();
    if (!email) {
      throw new BusinessError(400, "Email query parameter is required.");
    }

    const customer = await prisma.customer.findUnique({
      where: { email },
      include: {
        deliveryCountry: true,
        orderCurrency: true,
        discountCoupons: true,
      },
    });

    if (!customer) {
      throw new BusinessError(
        404,
        `Customer with email "${emailInput}" not found.`,
      );
    }

    return customer;
  },
};
