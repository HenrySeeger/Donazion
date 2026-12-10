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

import {
    addWishlistItem,
    listWishlistCatalog,
    loadWishlist,
    removeWishlistItem,
    type WishlistItem
} from "./wishlistApi";

import {
    loadDashboard,
    type DashboardTotals
} from "./dashboardApi";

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

            <DonationCenterDashboard
                key={`dashboard-${session.token}`}
                token={session.token}
                onSessionExpired={handleSessionExpired}
            />
            <DonationCenterInventory
            token={session.token}
            onSessionExpired={handleSessionExpired}
        />
            <DonationCenterWishlist
                key={`wishlist-${session.token}`}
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
                return; }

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

// Reuse the catalog type returned by the API helper.
type WishlistCatalog = Awaited<
    ReturnType<typeof listWishlistCatalog>
>;

function DonationCenterWishlist({
    token,
    onSessionExpired
}: {
    token: string;
    onSessionExpired: (token: string) => void;
}) {

    const [catalog, setCatalog] =
        useState<WishlistCatalog | null>(null);

    const [catalogError, setCatalogError] = useState("");
    const [selectedID, setSelectedID] = useState("");

    const [wishlist, setWishlist] =
        useState<WishlistItem[] | null>(null);

    const [isAdding, setIsAdding] = useState(false);
    const [message, setMessage] = useState("");

    // Prevent simultaneous wishlist submissions.
    const submissionInProgress = useRef(false);

    // Ignore outdated responses after leaving the signed-in view.
    const active = useRef(true);

    const [wishlistError, setWishlistError] = useState("")
    const [removingID, setRemovingID] = useState<number | null>(null);

    const isWishlistLoading = wishlist === null && wishlistError === "";
    const isUpdatingWishlist = isAdding || removingID !== null;

    useEffect(() => {
        active.current = true;
        const controller = new AbortController();
        async function loadCatalog() {

            try {

                const items = await listWishlistCatalog(
                    controller.signal
                );

                if (!controller.signal.aborted) {
                    setCatalog(items);
                }

            } catch (error) {

                if (!controller.signal.aborted) {
                    setCatalogError(
                        error instanceof Error
                            ? error.message
                            : "Could not load catalog."
                    );
                }
            }
        }

        void loadCatalog();

        return () => {
            active.current = false;
            controller.abort();
        };

    }, []);

    // LOAD SAVED WISHLIST

    useEffect(() => {
        const controller = new AbortController();

        async function loadSavedWishlist() {
            try {
                const items = await loadWishlist(token, controller.signal);
                if (!controller.signal.aborted) {
                    setWishlist(items);
                }
            } catch (error) {

                if (controller.signal.aborted) return;

                if ( error instanceof DonationCenterApiError && error.statusCode === 401)
                {
                    onSessionExpired(token);
                    return;
                }

                setWishlistError(
                    error instanceof Error ? error.message: "could not load wishlist");

                }
            }

            void loadSavedWishlist();
            return () => controller.abort();
        }, [token, onSessionExpired]);


    // HANDLE ADD

    async function handleAdd(
        event: FormEvent<HTMLFormElement>
    ) {

        event.preventDefault();

        if (
            !selectedID ||
            isWishlistLoading ||
            submissionInProgress.current
        ) {
            return;
        }

        const itemID = Number(selectedID);

        // Confirm that the selection belongs to the loaded catalog.
        if (
            !catalog?.some(item => item.iid === itemID)
        ) {
            setMessage("Select a valid catalog item.");
            return;
        }

        submissionInProgress.current = true;
        setIsAdding(true);
        setMessage("");

        try {

            const updatedWishlist = await addWishlistItem(
                token,
                itemID
            );

            if (!active.current) return;

            setWishlist(updatedWishlist);
            setWishlistError("");
            setSelectedID("");
            setMessage("Item added to wishlist.");

        } catch (error) {

            if (!active.current) return;

            // Return to login when authentication expires.
            if (
                error instanceof DonationCenterApiError &&
                error.statusCode === 401
            ) {
                onSessionExpired(token);
                return;
            }

            setMessage(
                error instanceof Error
                    ? error.message
                    : "Could not add wishlist item."
            );

        } finally {

            submissionInProgress.current = false;

            if (active.current) {
                setIsAdding(false);
            }
        }
    }

    async function handleRemove(categoryItemID: number) {
        // same guard as add so only one wishlist updates at a time
        if (submissionInProgress.current) return;

        submissionInProgress.current = true;
        setRemovingID(categoryItemID);
        setMessage("");

        try {
            const updatedWishlist = await removeWishlistItem(token, categoryItemID);

            if (!active.current) return;

            // display the updated list when API confirms the removal
            setWishlist(updatedWishlist);
            setMessage("Item removed from wishlist.");
        } catch (error) {
            if (!active.current) return;

            if (error instanceof DonationCenterApiError && error.statusCode === 401) {
                onSessionExpired(token);
                return;
            }

            setMessage(
                error instanceof Error ? error.message: "Could not remove wishlist item.");

        } finally {
            submissionInProgress.current = false;

            if (active.current) {
                setRemovingID(null);
            }
        }
    }

    return (
        <section
            className={styles.inventory}
            aria-labelledby="wishlist-heading"
        >
            <h2 id="wishlist-heading">Wishlist</h2>

            {catalogError ? (
                <p role="alert">{catalogError}</p>
            ) : catalog === null ? (
                <p role="status">Loading catalog...</p>
            ) : catalog.length === 0 ? (
                <p>No catalog items available.</p>
            ) : (
                <form
                    className={styles.wishlistForm}
                    onSubmit={handleAdd}
                >
                    <label>
                        Catalog item

                        <select
                            value={selectedID}
                            onChange={(event) => {
                                setSelectedID(event.target.value);
                                setMessage("");
                            }}
                            disabled={isWishlistLoading || isUpdatingWishlist}
                            required
                        >
                            <option value="">
                                Select item
                            </option>

                            {catalog.map(item => (
                                <option
                                    key={item.iid}
                                    value={item.iid}
                                    disabled={wishlist?.some(
                                        entry =>
                                            entry.categoryItemID === item.iid
                                    )}
                                >
                                    {item.itemName} ({item.categoryName})
                                </option>
                            ))}
                        </select>
                    </label>

                    <button
                        type="submit"
                        disabled={!selectedID || isWishlistLoading || isUpdatingWishlist}
                    >
                        {isAdding
                            ? "Adding..."
                            : "Add to Wishlist"}
                    </button>
                </form>
            )}

            <p role="status">{message}</p>

            {/* {wishlist !== null && (
                <table className={styles.inventoryTable}>
                    <thead>
                        <tr>
                            <th scope="col">Catalog item ID</th>
                            <th scope="col">Item</th>
                            <th scope="col">Category</th>
                        </tr>
                    </thead>

                    <tbody>
                        {wishlist.map(item => (
                            <tr key={item.categoryItemID}>
                                <td>{item.categoryItemID}</td>
                                <td>{item.name ?? "Unavailable"}</td>
                                <td>{item.category ?? "Unavailable"}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )} */}

            {isWishlistLoading ? (
                <p role="status">Loading wishlist</p>
            ) : wishlistError ? (
                <p role="alert">{wishlistError}</p>
            ) : wishlist?.length === 0 ? (
                <p>No items in your wishlist</p>
            ) : wishlist && (
                <table className={styles.inventoryTable}>
                    <thead>
                        <tr>
                            <th scope="col">Catalog item ID</th>
                            <th scope="col">Items</th>
                            <th scope="col">Category</th>
                            <th scope="col">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {wishlist.map(item => (
                            <tr key={item.categoryItemID}>
                                <td>{item.categoryItemID}</td>
                                <td>{item.name ?? "Unavailible"}</td>
                                <td>{item.category ?? "Unavailible"}</td>
                                <td>
                                    <button
                                        type="button"
                                        disabled={isUpdatingWishlist}
                                        aria-label={`Remove ${item.name ?? `item ${item.categoryItemID}`} from wishlist`}
                                        onClick={() => void handleRemove(item.categoryItemID)}>
                                        {removingID === item.categoryItemID
                                            ? "Removing"
                                            : "Remove"}
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                    </table>
            )}
        </section>
    );
}

// Represents loaded dashboard totals or an error.
type DashboardResult =
    | DashboardTotals
    | { error: string };

function DonationCenterDashboard({
    token,
    onSessionExpired
}: {
    token: string;
    onSessionExpired: (expiredToken: string) => void;
}) {

    // A null result indicates that the dashboard is loading.
    const [result, setResult] =
        useState<DashboardResult | null>(null);

    useEffect(() => {

        const controller = new AbortController();

        async function fetchTotals() {

            try {
                const totals = await loadDashboard(
                    token,
                    controller.signal
                );

                // Ignores cancelled or outdated requests.
                if (controller.signal.aborted) {
                    return;
                }

                setResult(totals);

            } catch (error) {

                if (controller.signal.aborted) {
                    return;
                }

                // Returns to login when authentication fails.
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
                        : "Could not load dashboard."
                });
            }
        }

        void fetchTotals();

        return () => controller.abort();

    }, [token, onSessionExpired]);

    return (
        <section
            className={styles.inventory}
            aria-label="Donation center dashboard"
        >
            <h2>Dashboard</h2>

            {result === null ? (
                <p role="status">
                    Loading dashboard...
                </p>
            ) : "error" in result ? (
                <p role="status">
                    {result.error}
                </p>
            ) : (
                <table className={styles.inventoryTable}>
                    <thead>
                        <tr>
                            <th scope="col">Total Items</th>
                            <th scope="col">Total Inventory Value</th>
                        </tr>
                    </thead>

                    <tbody>
                        <tr>
                            <td>
                                {result.inventoryCount.toLocaleString("en-US")}
                            </td>

                            <td>
                                {result.inventoryValue.toLocaleString(
                                    "en-US",
                                    {
                                        style: "currency",
                                        currency: "USD"
                                    }
                                )}
                            </td>
                        </tr>
                    </tbody>
                </table>
            )}
        </section>
    );
}