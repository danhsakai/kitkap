import { NextResponse } from "next/server";
import { ApiError } from "./errors.js";

export function json(data, status = 200) {
  return NextResponse.json(data, { status });
}

export function created(data) {
  return json(data, 201);
}

export function noContent() {
  return new Response(null, { status: 204 });
}

export function withErrorHandling(handler) {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      if (error instanceof ApiError) {
        return json({ error: error.message, ...error.props }, error.status);
      }

      console.error(error);
      return json({ error: "Internal server error" }, 500);
    }
  };
}
