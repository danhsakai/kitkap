import { badRequest } from "./errors.js";

export async function readJson(request) {
  try {
    return await request.json();
  } catch (error) {
    throw badRequest("Invalid JSON body");
  }
}

export function pickAllowed(data, allowedFields) {
  return Object.entries(data ?? {})
    .filter(([key, value]) => allowedFields.includes(key) && value !== undefined)
    .reduce((acc, [key, value]) => {
      acc[key] = value;
      return acc;
    }, {});
}
