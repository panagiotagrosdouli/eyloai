import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

/** The email travels in memory to the account forms. It never enters the address bar. */
export default function StartWithEmail({ copy, signedIn }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  return (
    <section id="start" aria-labelledby="start-heading" className="stage-start px-5 sm:px-9 lg:px-16">
      <div>
        <div className="stage-start-copy">
          <h2 id="start-heading">{copy("Make room for your next idea.")}</h2>
          <p>{copy("Your papers, projects and conversations with EYRA are saved in your own private workspace. Searching for papers needs no account.")}</p>
        </div>
        {signedIn ? (
          <div className="stage-start-card">
            <Link to="/home" className="start-main">{copy("Open your workspace")}</Link>
          </div>
        ) : (
          <form className="stage-start-card" onSubmit={(event) => { event.preventDefault(); navigate("/register", { state: { email: email.trim() } }); }}>
            <label htmlFor="start-email">{copy("Your email")}</label>
            <input id="start-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
            <button type="submit" className="start-main">{copy("Create my workspace")}</button>
            <Link to="/login" state={{ email: email.trim() }} className="start-other">{copy("I already have an account")}</Link>
            <p>{copy("Sign in with a password, or with a link we email you.")}</p>
          </form>
        )}
      </div>
    </section>
  );
}
