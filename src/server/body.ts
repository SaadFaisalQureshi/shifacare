import type { z } from "zod";
import { ApiError } from "./http";

/** Parses and validates a JSON request body with zod (ZodError -> 400 via handle()). */
export async function parseBody<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, "Body must be valid JSON");
  }
  return schema.parse(raw);
}
