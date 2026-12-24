import type { NextRequest } from "next/server";
import { refreshAcademySession } from "@/lib/academy/auth-proxy";

export function proxy(request: NextRequest) { return refreshAcademySession(request); }
export const config = { matcher: ["/academy/:path*"] };
