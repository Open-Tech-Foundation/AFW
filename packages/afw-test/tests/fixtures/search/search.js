import { defineSearch } from "@opentf/afw";
import { z } from "zod";

export const search = defineSearch(z.object({
  page: z.coerce.number().int().min(1).default(1),
  sort: z.enum(["name", "date"]).default("name"),
  tag: z.array(z.string()).default([]),
}), { arrays: ["tag"] });
