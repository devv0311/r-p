"use client";

import { useActionState, useState } from "react";
import { requestCode, verifyCode, type SignInState } from "./actions";

export default function SignInForm({ next }: { next: string }) {
  const [email, setEmail] = useState("");
  const [request, requestAction, requesting] = useActionState(requestCode, {} as SignInState);
  const [verify, verifyAction, verifying] = useActionState(verifyCode, {} as SignInState);
  return <div className="ac-box">
    <form action={requestAction}>
      <label className="ac-field">Invited email address<input type="email" name="email" value={email}
        onChange={e => setEmail(e.target.value)} required autoComplete="email" maxLength={254}/></label>
      <button className="ac-button ac-secondary" disabled={requesting || verifying}>{requesting ? "Sending verification code..." : "Send 6-digit code"}</button>
      <p role="status">{request.notice || request.error}</p>
    </form>
    <form action={verifyAction}>
      <input type="hidden" name="email" value={email}/>
      <input type="hidden" name="next" value={next}/>
      <label className="ac-field">6-digit verification code<input name="code" inputMode="numeric" autoComplete="one-time-code"
        pattern="[0-9]{6,10}" maxLength={10} required/></label>
      <button className="ac-button ac-primary" disabled={verifying || requesting || !email}>{verifying ? "Verifying code..." : "Verify and sign in"}</button>
      <p role="alert">{verify.error}</p>
    </form>
  </div>;
}
