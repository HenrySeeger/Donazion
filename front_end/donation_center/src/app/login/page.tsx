"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link"
import styles from "../page.module.css";

export default function LoginPage() {

  // controls feedback
  const [message, setMessage] = useState("");

  //says if request is in progress
  const [isSubmitting, setIsSubmitting] = useState(false);

  // starts null, then after login hold a name and token
  const [session, setSession] = useState <{ name: string; token: string } | null>(null)
 
  // reads and validates form
  async function loginDonationCenter(event: FormEvent<HTMLFormElement>) {

    event.preventDefault(); // stops browser submission so we can fetch()
    
    const form = new FormData(event.currentTarget);

    const login = {

      //streetAddress: String(form.get("streetAddress") ?? "").trim(),
      //latitude: Number(form.get("latitude")),
      //longitude: Number(form.get("longitude")),
      username: String(form.get("username") ?? "").trim(),
      password: String(form.get("password") ?? ""),

    };

    // checks for blank fields
    if (!login.username || !login.password.trim()) {
        setMessage("Enter username and password");
        return;
    }

    const apiURL = process.env.NEXT_PUBLIC_DONAZION_API_URL;

    if (!apiURL) {
        setMessage("Login API URL missing")
        return;
    }

    setMessage("");
    setIsSubmitting(true);

    try {

      // allows fallback messages to work if JSON cant be read
      const response = await fetch(`${apiURL}/loginDonationCenter`, {

        method: "POST", 
        headers: { "Content-Type": "application/json"},
        body: JSON.stringify(login),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        setMessage(result?.error || result?.message || "Login failed");
        return;
      }

      // sin in name and removal request token
      if (
        typeof result?.name !== "string" || !result.name ||
        typeof result.token !== "string" || !result.token ) {
        setMessage("The API returned an unexpected response");
        return;
        }
      
      setSession({ name: result.name, token: result.token });
    } catch {
      setMessage("Could not reach the login API");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function removeDonationCenter() {

    // require active page sesion, prevent duplicates
    if (!session || isSubmitting) return;
    if (!window.confirm(
      "Are you sure you want to deactivate this donation center?"
    )) return;

    const apiURL = process.env.NEXT_PUBLIC_DONAZION_API_URL;

    if (!apiURL) {
      setMessage("Donation center API URL missing");
      return;
    }

    setMessage("");
    setIsSubmitting(true);

    try {

  // code test ignore
  //     const response = new Response(
  // JSON.stringify({
  //   statusCode: 200,
  //   body: JSON.stringify({ active: false }),
  // }),
  // { status: 200 }
  // );
const response = await fetch(`${apiURL}/removeDonationCenter`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${session.token}`,
  },
});

      // REAL ONE
      // const response = await fetch(`${apiURL}/removeDonationCenter`, {
      //   method: "POST",
      //   headers: {
      //     "Content-Type": "application/json",
      //     //backend uses login token to identify donation center
      //     Authorization: `Bearer ${session.token}`,
      //   },
      // });

// Parses the API response, including wrapped Lambda responses.
const payload = await response.json();

const result =
  typeof payload?.body === "string"
    ? JSON.parse(payload.body)
    : payload?.body ?? payload;

const statusCode = Number(
  payload?.statusCode ?? response.status
);

// Verifies that the backend successfully deactivated the center.
if (
  !response.ok ||
  !Number.isInteger(statusCode) ||
  statusCode < 200 ||
  statusCode >= 300 ||
  result?.active !== false
) {
  setMessage(
    result?.error ||
    result?.message ||
    "Could not remove donation center."
  );
  return;
}

      // clearing session brings back login form
      setSession(null);
      setMessage("Donation center registration deactivated.");
    } catch {
      setMessage("Could not complete removal request.");
    } finally {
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
            <DonationCenterInventory token={session.token} />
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

// inventory row returned by api or null
type InventoryItem = {
  categoryItemID: number | null;
  itemName: string | null;
  value: number | null;
};
// The request returns a page of items or an error
type InventoryResult = | {items: InventoryItem[]; hasNextPage: boolean} | {error: string };

const inventoryPageSize = 10;

function DonationCenterInventory({token}: {token:string}) {
  const [page, setPage] = useState(1);
  //null means page loading
  const [result, setResult] = useState<InventoryResult | null>(null);
  const apiURL = process.env.NEXT_PUBLIC_DONAZION_API_URL;

  // load inventory when signed in view opens or page changes
  useEffect(() => {
    if (!apiURL) return;
  
    const controller = new AbortController();

    // build url query string 
    const query = new URLSearchParams({
      page: String(page),
      pageSize: String(inventoryPageSize),
    });

    async function loadInventory() {
      // send login token for identification
      try {
        const response = await fetch(`${apiURL}/listInventory?${query}`, {
          headers: {Authorization: `Bearer ${token}`},
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => null);

        // Ignore responses from cancelled requests.
        if (controller.signal.aborted) return;

        // Support both direct and wrapped Lambda responses.
        const data =
          typeof payload?.body === "string"
            ? JSON.parse(payload.body)
            : payload?.body ?? payload;

        const statusCode = Number(
          payload?.statusCode ?? response.status
        );

        // Check both HTTP and Lambda status codes.
        if (
          !response.ok ||
          !Number.isInteger(statusCode) ||
          statusCode < 200 ||
          statusCode >= 300
        ) {
          setResult({
            error: data?.error ||
              data?.message ||
              "Could not load inventory"
          });
          return;
        }

        // check for fields needed by the table and next button
        if (!Array.isArray(data?.items) || typeof data.hasNextPage !== "boolean") {
          setResult({ error: "Inventory API returned an unexpected response"});
          return;
        }

        setResult({items: data.items, hasNextPage: data.hasNextPage});

      } catch {

        if (!controller.signal.aborted) {
          setResult({error: "Could not reach inventory API"});
        }
      }
    }

    void loadInventory();

    return () => controller.abort();
  }, [apiURL, page, token]);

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