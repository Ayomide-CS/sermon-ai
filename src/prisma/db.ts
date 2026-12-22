import "temporal-polyfill/full/global";
import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import type { Contract } from "./contract.d";
import contractJson from "./contract.json" with { type: "json" };

const databaseUrl = process.env.DATABASE_URL;
const contract = contractFromJson<Contract>(contractJson);

export const db: ReturnType<typeof postgres<Contract>> = databaseUrl
  ? postgres<Contract>({
      contract,
      url: databaseUrl,
    })
  : new Proxy({} as ReturnType<typeof postgres<Contract>>, {
      get() {
        throw new Error("DATABASE_URL is not set.");
      },
    });
