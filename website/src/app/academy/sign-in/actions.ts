"use server";

import { redirect } from "next/navigation";
import { academyAuthClient } from "@/lib/academy/auth-server";
import { academyAuthConfig } from "@/lib/academy/auth-config";
import { cleanEmail, safeDestination } from "@/lib/academy/input";

export type SignInState = { error?: string; notice?: string };

export async function requestCode(_: SignInState, form: FormData): Promise<SignInState> {
  const config = academyAuthConfig();
  if (!config) return { error: "Sign-in is not yet available." };
  const email = cleanEmail(form.get("email"));
  if (!email) return { error: "Enter a valid email address." };
  const client = await academyAuthClient();
  // Generic result prevents distinguishing existing accounts from unregistered addresses.
  await client.auth.signInWithOtp({ email, options: { shouldCreateUser: config.signup } });
  return { notice: "If your address is eligible, a sign-in code will arrive by email shortly." };
}

export async function verifyCode(_: SignInState, form: FormData): Promise<SignInState> {
  const email = cleanEmail(form.get("email"));
  const token = form.get("code");
  if (!email || typeof token !== "string" || !/^\d{6,10}$/.test(token.trim())) {
    return { error: "Enter your email and the numeric code from your email." };
  }
  const client = await academyAuthClient();
  const { error, data } = await client.auth.verifyOtp({ email, token: token.trim(), type: "email" });
  if (error || !data.user) return { error: "This code could not be verified. Request a fresh code and try again." };
  redirect(safeDestination(form.get("next")));
}

export async function signOut() {
  const client = await academyAuthClient();
  // Local sign-out removes this browser's session; global revocation is not implied.
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) redirect("/academy/learn?signout=failed");
  redirect("/academy");
}
