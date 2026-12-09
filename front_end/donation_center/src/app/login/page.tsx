"use client";

import {
    useEffect,
    useState,
    useRef,
    useCallback,
    type FormEvent
} from "react";

import {
    loginDonationCenter as loginCenter,
    type DonationCenterSession
} from "./loginApi";
import Link from "next/link"
import styles from "../page.module.css";
import {
    listInventory,
    type InventoryItem
} from "./inventoryApi";
import {
    removeDonationCenter as removeCenter
} from "./removalApi";

import {
    DonationCenterApiError
} from "../donationCenterApi";

export default function LoginPage() {

  // controls feedback
  const [message, setMessage] = useState("");

  //says if request is in progress
  const [isSubmitting, setIsSubmitting] = useState(false);

  // starts null, then after login hold a name and token
  const [session, setSession] =
    useState<DonationCenterSession | null>(null);

  const submissionInProgress = useRef(false);

// Returns the user to login when inventory authentication fails.
const handleSessionExpired = useCallback(
    (expiredToken: string) => {

        if (session?.token !== expiredToken) {
            return;
        }

        setSession(null);

        setMessage(
            "Your session is no longer valid. Please log in again."
        );

    },
    [session]
);

  // reads and validates form
  async function loginDonationCenter(
    event: FormEvent<HTMLFormElement>
) {

    event.preventDefault();

    // Prevents simultaneous login requests.
    if (submissionInProgress.current) {
        return;
    }

    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    const username = String(
        form.get("username") ?? ""
    );

    const password = String(
        form.get("password") ?? ""
    );

    submissionInProgress.current = true;

    setMessage("");
    setIsSubmitting(true);

    try {

        const authenticatedSession =
            await loginCenter(username, password);

        formElement.reset();

        setSession(authenticatedSession);

    } catch (error) {

        setMessage(
            error instanceof Error
                ? error.message
                : "Could not complete login."
        );

    } finally {

        submissionInProgress.current = false;

        setIsSubmitting(false);
    }
}

  async function removeDonationCenter() {

    if (
        !session ||
        isSubmitting ||
        submissionInProgress.current
    ) {
        return;
    }

    if (!window.confirm(
        "Are you sure you want to deactivate this donation center?"
    )) {
        return;
    }

    submissionInProgress.current = true;

    setMessage("");
    setIsSubmitting(true);

    try {

        const result = await removeCenter(session.token);

        setSession(null);

        setMessage(result.message);

    } catch (error) {

        if (
            error instanceof DonationCenterApiError &&
            error.statusCode === 401
        ) {

            setSession(null);

            setMessage(
                "Your session is no longer valid. Please log in again."
            );

        } else {

            setMessage(
                error instanceof Error
                    ? error.message
                    : "Could not complete removal request."
            );
        }

    } finally {

        submissionInProgress.current = false;

        setIsSubmitting(false);
    }
}

  // creates the interface

  return (
    <div className={styles.page}>
      <main className={`${styles.main} ${session ? styles.signedIn : ""}`}>
        {session ? (
          <>
            <h1> Signed in as {session.name} </h1>
            <DonationCenterInventory
            token={session.token}
            onSessionExpired={handleSessionExpired}
        />
            <button
              className={styles.removeButton}
              type="button"
              onClick={removeDonationCenter}
              disabled={isSubmitting}>

              {isSubmitting ? "Removing..." : "Remove Donation Center"}
            </button>
            <p role="status">{message}</p>
          </>
          ) : (
            <form
              className={styles.intro}
              onSubmit={loginDonationCenter}
              onChange={() => setMessage("")}>

              <h1> Donation Center Login </h1>

              <label>
                  Username <br/>
                  <input name="username" autoComplete="username" required />
              </label>

              <label>
                  Password <br/>
                  <input name="password" type="password" autoComplete="current-password" required />
              </label>

              <button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Signing in" : "Log in"}
              </button>

              <p role="status">{message}</p>
              <Link href= "/"> Register a donation center </Link>
            </form>
        )}
      </main>
    </div>
  );
}

// The request returns a page of items or an error
type InventoryResult = | {items: InventoryItem[]; hasNextPage: boolean} | {error: string };

const inventoryPageSize = 10;

function DonationCenterInventory({
    token,
    onSessionExpired
}: {
    token: string;
    onSessionExpired: (token: string) => void;
}) {
  const [page, setPage] = useState(1);
  //null means page loading
  const [result, setResult] = useState<InventoryResult | null>(null);
  const apiURL = process.env.NEXT_PUBLIC_DONAZION_API_URL;

  // load inventory when signed in view opens or page changes
useEffect(() => {

    if (!apiURL) return;

    const controller = new AbortController();

    async function loadInventory() {

        try {

            const data = await listInventory(
                token,
                page,
                inventoryPageSize,
                controller.signal
            );

            // Ignores outdated or cancelled responses.
            if (controller.signal.aborted) {
                return;
            }

            setResult({
                items: data.items,
                hasNextPage: data.hasNextPage
            });

        } catch (error) {

            if (controller.signal.aborted) {
                return;
            }

            // Returns to login if the backend rejects authentication.
            if (
                error instanceof DonationCenterApiError &&
                error.statusCode === 401
            ) {

                onSessionExpired(token);

                return;
            }

                        setResult({
                error: error instanceof Error
                    ? error.message
                    : "Could not load inventory."
            });
        }
    }

    void loadInventory();

    return () => controller.abort();

}, [apiURL, page, token, onSessionExpired]);

  function goToPage(nextPage:number) {
    //clear old rows
    setResult(null);
    setPage(nextPage);
  }

  return (
   <section
      className={styles.inventory}
      aria-label="Donation center inventory">
      <h2> Inventory</h2>

      {!apiURL ? (
        <p role="status">Donation center API URL is missing</p>
      ) : result === null ? ( <p role="status"> Loading inventory </p>
      ) : "error" in result ? ( <p role="status">{result.error}</p>
      ) : result.items.length === 0 ? ( <p role="status"> {page === 1 ? "No donated items in inventory" : "No items on this page" } </p>
      ) : (
        <table className={styles.inventoryTable}>
          <thead>
            <tr>
              <th scope="col">Catalog item ID</th>
              <th scope="col">Item</th>
              <th scope="col">Value</th>
            </tr>
          </thead>
          <tbody>
            {result.items.map((item, index) => (
              <tr key={index}>
                <td>{item.categoryItemID ?? "Unavailable"}</td>
                <td>{item.itemName ?? "Unavailable"}</td>
                <td>
                  {item.value === null
                    ? "Unavailable"
                    : item.value.toLocaleString("en-US", {
                        style: "currency",
                        currency: "USD",
                      })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className={styles.pagination}>
        <button
          type="button"
          onClick={() => goToPage(page - 1)}
          disabled={page === 1 || result === null}>
          Previous
        </button>

        <span>Page {page}</span>

        <button
          type="button"
          onClick={() => goToPage(page + 1)}
          disabled={!result || "error" in result || !result.hasNextPage}>
          Next
        </button>
      </div>
    </section>
  );
}
