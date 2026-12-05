import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const existingCountriesCount = await prisma.countryDict.count();
  const existingProductsCount = await prisma.product.count();

  if (existingCountriesCount > 0 || existingProductsCount > 0) {
    console.log("Database already seeded. Skipping.");
    return;
  }

  console.log("Seeding dictionaries...");

  await prisma.currencyDict.createMany({
    data: [
      { code: "GBP", symbol: "£", name: "British Pound Sterling" },
      { code: "EUR", symbol: "€", name: "Euro" },
    ],
  });

  await prisma.countryDict.createMany({
    data: [
      {
        code: "GB",
        name: "United Kingdom",
        vatRatePercent: 20,
        currencyCode: "GBP",
      },
      { code: "IE", name: "Ireland", vatRatePercent: 23, currencyCode: "EUR" },
    ],
  });

  await prisma.categoryDict.createMany({
    data: [
      { code: "furniture", name: "Furniture" },
      { code: "electronics", name: "Electronics" },
    ],
  });

  console.log("Seeding customers and coupons...");

  await prisma.customer.create({
    data: {
      id: "cust-gb-001",
      name: "Alice Smith",
      email: "alice.smith@example.co.uk",
      deliveryCountryCode: "GB",
      orderCurrencyCode: "GBP",
      completedOrdersCount: 3,
      abandonedOrdersCount: 1,
      discountCoupons: {
        create: [
          {
            code: "TECH15",
            expired: false,
            discountPercentage: 15,
            categoryCode: "electronics",
          },
          {
            code: "WELCOME10",
            expired: false,
            discountPercentage: 10,
            categoryCode: null,
          },
          {
            code: "OLD20",
            expired: true,
            discountPercentage: 20,
            categoryCode: null,
          },
        ],
      },
    },
  });

  await prisma.customer.create({
    data: {
      id: "cust-ie-002",
      name: "Liam O'Connor",
      email: "liam.oconnor@example.ie",
      deliveryCountryCode: "IE",
      orderCurrencyCode: "EUR",
      completedOrdersCount: 1,
      abandonedOrdersCount: 0,
      discountCoupons: {
        create: [
          {
            code: "HOME20",
            expired: false,
            discountPercentage: 20,
            categoryCode: "furniture",
          },
        ],
      },
    },
  });

  await prisma.customer.create({
    data: {
      id: "cust-gb-003",
      name: "Bob Jones",
      email: "bob.jones@example.co.uk",
      deliveryCountryCode: "GB",
      orderCurrencyCode: "GBP",
      completedOrdersCount: 0,
      abandonedOrdersCount: 2,
    },
  });

  console.log("Seeding products...");

  await prisma.product.createMany({
    data: [
      {
        id: "prod-001",
        name: "Ergonomic Standing Desk",
        shortDescription: "Dual-motor height adjustable oak desk (160x80 cm)",
        inStock: 5,
        allowSellingWhenOutOfStock: false,
        categoryCode: "furniture",
        gbpMinor: 45000,
        eurMinor: 52000,
      },
      {
        id: "prod-002",
        name: '27" 4K IPS Monitor',
        shortDescription: "USB-C hub monitor with 99% sRGB color accuracy",
        inStock: 2,
        allowSellingWhenOutOfStock: false,
        categoryCode: "electronics",
        gbpMinor: 32000,
        eurMinor: 37500,
      },
      {
        id: "prod-003",
        name: "Mechanical Wireless Keyboard",
        shortDescription:
          "Tactile switches, aluminum frame, multi-device Bluetooth",
        inStock: 0,
        allowSellingWhenOutOfStock: true,
        categoryCode: "electronics",
        gbpMinor: 11000,
        eurMinor: 12900,
      },
      {
        id: "prod-004",
        name: "Limited Edition Velvet Armchair",
        shortDescription: "Handcrafted emerald velvet lounge chair",
        inStock: 0,
        allowSellingWhenOutOfStock: false,
        categoryCode: "furniture",
        gbpMinor: 68000,
        eurMinor: 79000,
      },
      {
        id: "prod-005",
        name: "Desk Cable Management Kit",
        shortDescription: "Under-desk tray, velcro straps and magnetic clips",
        inStock: 25,
        allowSellingWhenOutOfStock: false,
        categoryCode: null,
        gbpMinor: 2500,
        eurMinor: 3000,
      },
      {
        id: "prod-006",
        name: "UK Plug Smart Power Strip",
        shortDescription: "4 AC outlets + 3 USB-C PD ports (UK Type G only)",
        inStock: 12,
        allowSellingWhenOutOfStock: false,
        categoryCode: "electronics",
        gbpMinor: 3999,
        eurMinor: null,
      },
    ],
  });

  console.log("Seed completed successfully.");
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
