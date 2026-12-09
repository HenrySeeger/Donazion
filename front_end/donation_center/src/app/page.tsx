"use client";

import {
    useState,
    useRef,
    type FormEvent
} from "react";

import {
    registerDonationCenter as registerCenter
} from "./registrationApi";
import Link from "next/link"
import styles from "./page.module.css";

export default function Home() {
  const [message, setMessage] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);

  const submissionInProgress = useRef(false);

  async function registerDonationCenter(
    event: FormEvent<HTMLFormElement>
) {

    event.preventDefault();

    // Prevents duplicate registration requests.
    if (submissionInProgress.current) {
        return;
    }

    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    const latitude = String(
        form.get("latitude") ?? ""
    ).trim();

    const longitude = String(
        form.get("longitude") ?? ""
    ).trim();

    const registration = {
        name: String(form.get("name") ?? ""),
        streetAddress: String(
            form.get("streetAddress") ?? ""
        ),
        latitude: latitude === ""
            ? NaN
            : Number(latitude),
        longitude: longitude === ""
            ? NaN
            : Number(longitude),
        username: String(form.get("username") ?? ""),
        password: String(form.get("password") ?? "")
    };

    submissionInProgress.current = true;

    setMessage("");
    setIsSubmitting(true);

    try {

        const result = await registerCenter(registration);

        // Clears the form only after confirmed success.
        formElement.reset();

        setMessage(result.message);

    } catch (error) {

        setMessage(
            error instanceof Error
                ? error.message
                : "Could not complete registration."
        );

    } finally {

        submissionInProgress.current = false;

        setIsSubmitting(false);
    }
}

  return (
    
    <div className={styles.page}>

      <main  className={styles.main}>

        <form
    
          className={styles.intro}
          onSubmit={registerDonationCenter}
          onChange={() => setMessage("")}>

          <h1> Register Donation Center </h1>

          <label>
            Donation center name <br/>
            <input name="name" autoComplete= "organization" required />
          </label>

          <label>
            Street Address <br/>
            <input name="streetAddress" autoComplete="street-address" required />
          </label>

          <label>
            Latitude <br/>
            <input name="latitude" type="number" step="any" min="-90" max="90" required />
          </label>

          <label>
            Longitude <br/>
            <input name="longitude" type="number" step="any" min="-180" max="180" required />
          </label>

          <label>
            Username <br/>
            <input name="username" autoComplete="username" required />
          </label>

          <label>
            Password <br/>
            <input name="password" type="password" autoComplete="new-password" required />
          </label>

          <button type="submit" disabled={isSubmitting}> 
            {isSubmitting ? "Submitting" : "Register"}
          </button>

          <p role="status">{message}</p>
          <Link href="/login">Already registered? Log in</Link>

        </form>
 
      </main>
 
    </div>
  );

}