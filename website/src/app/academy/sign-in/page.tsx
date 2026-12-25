import { notFound, redirect } from "next/navigation";
import { academyAuthConfig } from "@/lib/academy/auth-config";
import { academyAuthClient } from "@/lib/academy/auth-server";
import { safeDestination } from "@/lib/academy/input";
import SignInForm from "./SignInForm";

export const dynamic = "force-dynamic";
export default async function SignInPage({searchParams}: {searchParams: Promise<{next?: string}>}) {
  if (!academyAuthConfig()) notFound();
  const next = safeDestination((await searchParams).next);
  const client = await academyAuthClient();
  const { data, error } = await client.auth.getUser();
  if (!error && data.user) redirect(next);
  return <div className="ac-wrap ac-page ac-workspace ac-auth-page">
    <header className="ac-page-head"><p className="ac-kicker">Invite-Only Access · Staging Gate</p>
      <h1 className="ac-display">Sign In to Realty by Rahul</h1><p>Public registration is closed. Only invited learners and authorized staff can sign in with a one-time email verification code.</p></header>
    <SignInForm next={next}/>
  </div>;
}
