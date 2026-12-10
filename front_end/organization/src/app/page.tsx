'use client'

import React from 'react';
import styles from "./page.module.css";
import { useRouter } from 'next/navigation';
import { loginOrganization } from './loginApi';

export default function Home() {
  const router = useRouter();

  const [orgID, setOrgID] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(false);

    // Handles Organization login.
  async function login(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    // Prevent repeated login submissions.
    if (loading) return;

    setError("");

    const id = Number(orgID);

    if (!Number.isSafeInteger(id) || id <= 0) {
      setError("Please enter a valid Organization ID.");
      return;
    }

    if (password === "") {
      setError("Please enter your password.");
      return;
    }

    setLoading(true);

    try {
      const token = await loginOrganization(
        id,
        password
      );

      // Stores the token only after successful authentication.
      sessionStorage.setItem(
        "organizationToken",
        token
      );

      setPassword("");

      router.replace("/dashboard");

    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to log in. Please try again."
      );

    } finally {
      setLoading(false);
    }
  }

  return (
    <main className={styles.loginPage}>

      <header className={styles.loginHeader}>
        <span className={styles.brandName}>Donazion</span>
        <span>Organization Portal</span>
      </header>

      <div className={styles.loginContent}>

        <section className={styles.loginCard}>

          <div className={styles.loginIcon} aria-hidden="true">
            <svg
              width="32"
              height="32"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="4" y="3" width="16" height="18" rx="2" />
              <path d="M9 21v-4h6v4" />
              <path d="M8 7h2M14 7h2M8 11h2M14 11h2" />
            </svg>
          </div>

          <div className={styles.loginHeading}>
            <h1>Organization Login</h1>
            <p>Sign in to manage your donation network.</p>
          </div>

          <form
            onSubmit={login}
            className={styles.loginForm}
          >
            <div className={styles.formField}>
              <label htmlFor="orgID">
                Organization ID
              </label>

              <input
                id="orgID"
                type="number"
                min="1"
                placeholder="Enter your organization ID"
                value={orgID}
                onChange={(event) => setOrgID(event.target.value)}
                required
              />
            </div>

            <div className={styles.formField}>
              <label htmlFor="password">Password</label>

              <input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>

            <button type="submit" disabled={loading}>
              {loading ? "Logging in..." : "Login"}
            </button>

            {error && (
              <p role="alert">{error}</p>
            )}
          </form>

          <div className={styles.loginCardFooter}>
            Donazion Organization Management
          </div>

        </section>

        <p className={styles.loginTagline}>
          Connecting donations with communities.
        </p>

      </div>

    </main>
  );
}
