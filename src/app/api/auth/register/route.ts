import { requestEmailLink } from "@/lib/emailAuth";

export function POST(request: Request) {
  return requestEmailLink(request, "register");
}
