import PublicHeader from "@/components/marketing/PublicHeader";
import { apiUrl } from "@/lib/api-url";
import React, { useRef, useState } from "react";
import { submitContactInquiry } from "@/lib/contact-submission.mjs";
import { useCapabilities } from "@/lib/capabilities";
import { ArrowRight } from "lucide-react";

export default function Contact() {
  const {
    data: capabilities,
    loading: capabilitiesLoading,
    error: capabilitiesError,
    refresh: refreshCapabilities,
  } = useCapabilities();
  const [checkingAgain, setCheckingAgain] = useState(false);
  const retryAvailability = async () => {
    if (checkingAgain) return;
    setCheckingAgain(true);
    try { await refreshCapabilities(); }
    finally { setCheckingAgain(false); }
  };
  const contactAvailable = !capabilitiesLoading && !capabilitiesError && Boolean(capabilities.contact);
  const [careerForm, setCareerForm] = useState({
    name: "",
    email: "",
    interest: "Research & Evidence",
    message: "",
    website: "",
  });
  const [careerStatus, setCareerStatus] = useState({
    submitting: false,
    error: "",
    sent: false,
  });
  const submissionLock = useRef(false);
  const submitCareer = async (event) => {
    event.preventDefault();
    if (submissionLock.current || careerStatus.submitting || !contactAvailable) return;
    submissionLock.current = true;
    setCareerStatus({ submitting: true, error: "", sent: false });
    try {
      await submitContactInquiry(apiUrl("/api/contact"), careerForm);
      setCareerStatus({ submitting: false, error: "", sent: true });
      setCareerForm({
        name: "",
        email: "",
        interest: "Research & Evidence",
        message: "",
        website: "",
      });
    } catch (error) {
      setCareerStatus({
        submitting: false,
        error: error.message || "Message delivery could not be confirmed.",
        sent: false,
      });
    } finally {
      submissionLock.current = false;
    }
  };

  return (
    <main className="eylo-company min-h-screen bg-[var(--company-surface)] text-[var(--company-ink)]">
      <PublicHeader />
      <section className="mx-auto max-w-4xl px-5 py-10 sm:px-8 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--company-muted)]">
          EYLO / CONTACT
        </p>
        <h1 className="mt-4 font-bold tracking-tight text-4xl text-[var(--company-ink)] sm:text-5xl">
          Get in touch.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-[var(--company-muted)]">
          Questions about EYLO, your research workflow or a possible
          collaboration? Tell us what you have in mind.
        </p>
        <div className="mt-8 rounded-2xl border border-[var(--company-border)] bg-[var(--company-soft)] p-5 sm:p-7">
          <h2 className="text-xl font-semibold text-[var(--company-ink)]">
            Start a conversation
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--company-muted)]">
            Share your question, tell us about your work or explore how we might
            collaborate.
          </p>
          {!capabilitiesLoading && !contactAvailable && (
            <div role="status" className="mt-5 space-y-3 rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] p-4">
              <p className="text-sm font-semibold text-[var(--company-ink)]">
                {capabilitiesError ? "We can't verify message delivery right now." : "Message delivery is not enabled right now."}
              </p>
              <p className="text-sm leading-6 text-[var(--company-muted)]">
                Your message has not been sent. You can check again without losing what you've written.
              </p>
              <button type="button" onClick={retryAvailability} disabled={checkingAgain || capabilitiesLoading}
                className="min-h-11 rounded-lg border border-[var(--company-border)] px-4 py-2 text-sm font-semibold text-[var(--company-ink)] hover:bg-[var(--company-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60">
                {checkingAgain ? "Checking…" : "Check availability again"}
              </button>
            </div>
          )}
          <form onSubmit={submitCareer} aria-label="Contact EYLO" className="mt-6 grid gap-4" aria-busy={careerStatus.submitting}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2 text-sm font-medium text-[var(--company-ink)]">
                Your name
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  value={careerForm.name}
                  disabled={careerStatus.submitting}
                  onChange={(e) =>
                    setCareerForm((s) => ({ ...s, name: e.target.value }))
                  }
                  autoComplete="name"
                  className="rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-[#7eb1d1]"
                />
              </label>
              <label className="grid gap-2 text-sm font-medium text-[var(--company-ink)]">
                Email
                <input
                  type="email"
                  required
                  maxLength={200}
                  value={careerForm.email}
                  disabled={careerStatus.submitting}
                  onChange={(e) =>
                    setCareerForm((s) => ({ ...s, email: e.target.value }))
                  }
                  autoComplete="email"
                  className="rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-[#7eb1d1]"
                />
              </label>
            </div>
            <label className="grid gap-2 text-sm font-medium text-[var(--company-ink)]">
              Area of interest
              <select
                value={careerForm.interest}
                  disabled={careerStatus.submitting}
                onChange={(e) =>
                  setCareerForm((s) => ({ ...s, interest: e.target.value }))
                }
                className="rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-[#7eb1d1]"
              >
                <option>Research & Evidence</option>
                <option>AI & Engineering</option>
                <option>Design & Partnerships</option>
                <option>Other</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm font-medium text-[var(--company-ink)]">
              A little about you
              <textarea
                required
                minLength={20}
                maxLength={2400}
                rows={5}
                value={careerForm.message}
                  disabled={careerStatus.submitting}
                onChange={(e) =>
                  setCareerForm((s) => ({ ...s, message: e.target.value }))
                }
                placeholder="What do you work on, and how might we collaborate?"
                className="resize-y rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-[#7eb1d1]"
              />
            </label>
            <div className="hidden" aria-hidden="true">
              <label>
                Website
                <input
                  tabIndex={-1}
                  autoComplete="off"
                  value={careerForm.website}
                  disabled={careerStatus.submitting}
                  onChange={(e) =>
                    setCareerForm((s) => ({ ...s, website: e.target.value }))
                  }
                />
              </label>
            </div>
            <p className="text-xs leading-5 text-[var(--company-muted)]">
              Your details will be used to review and reply to your enquiry.
              Please don't include sensitive personal information.
            </p>
            {careerStatus.error && (
              <p
                role="alert"
                className="text-sm text-red-700 dark:text-red-300"
              >
                {careerStatus.error}
              </p>
            )}
            {careerStatus.sent && (
              <p
                role="status"
                className="text-sm text-green-800 dark:text-green-300"
              >
                Thank you. The email provider accepted your message. Delivery to the EYLO inbox has not yet been confirmed.
              </p>
            )}
            <button
              type="submit"
              disabled={careerStatus.submitting || !contactAvailable}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl company-primary sm:w-fit px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--company-soft)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {careerStatus.submitting ? "Sending…" : "Send your message"}{" "}
              <ArrowRight size={16} />
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}
