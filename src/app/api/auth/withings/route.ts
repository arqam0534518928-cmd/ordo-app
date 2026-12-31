import type { NextRequest } from "next/server";
import { authorize } from "../../health-auth";

export function GET(request:NextRequest) { return authorize(request,"withings"); }
export const POST=GET;
export const DELETE=GET;
