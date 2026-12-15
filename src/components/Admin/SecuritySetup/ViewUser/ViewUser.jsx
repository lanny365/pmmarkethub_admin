import React, { useEffect, useMemo, useState } from "react";
import AdminNav from "../../Navigation/AdminNav";
import "../shared/SecurityStandard.css";
import { fetchSecurityUsers } from "../shared/securityUtils";
import { apiRequest } from "../../../../lib/config";
import { useAuth } from "../../../../context/AuthContext";

const isActive = (user) => !user.raw?.status || user.raw.status === "ACTIVE";
const sameEmail = (a, b) =>
  String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

const roleClass = (role) => {
  const value = String(role || "").toLowerCase().replace(/\s+/g, "_");
  if (["super_admin", "admin", "user", "rider"].includes(value)) {
    return `security-pill role-${value}`;
  }
  return "security-pill role-default";
};

const ViewUser = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [success, setSuccess] = useState("");
  // The action waiting for confirmation: { type: "delete" | "deactivate" | "activate", user }
  const [pending, setPending] = useState(null);
  const [typedEmail, setTypedEmail] = useState("");
  const [working, setWorking] = useState(false);
  const [actionError, setActionError] = useState("");
  const { user: currentUser } = useAuth();
  const isSuperAdmin =
    String(currentUser?.role || currentUser?.userType || "").toUpperCase() === "SUPER_ADMIN";

  useEffect(() => {
    let cancelled = false;

    const loadUsers = async () => {
      setLoading(true);
      setError("");

      try {
        const rows = await fetchSecurityUsers();
        if (!cancelled) {
          setUsers(rows);
        }
      } catch (loadError) {
        if (!cancelled) {
          setUsers([]);
          setError(loadError?.message || "Failed to load users. Please refresh the page.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadUsers();

    return () => {
      cancelled = true;
    };
  }, []);

  const ask = (type, user) => {
    setPending({ type, user });
    setTypedEmail("");
    setActionError("");
    setSuccess("");
  };

  const runAction = async () => {
    const { type, user } = pending;
    setWorking(true);
    setActionError("");

    try {
      if (type === "delete") {
        await apiRequest(`/admin/security/users/${user.id}`, "DELETE");
        setUsers((current) => current.filter((item) => item.id !== user.id));
        setSuccess(`${user.email} was deleted.`);
      } else {
        const status = type === "activate" ? "ACTIVE" : "INACTIVE";
        await apiRequest("/admin/security/users/status", "PUT", { email: user.email, status });
        setUsers((current) =>
          current.map((item) =>
            item.id === user.id ? { ...item, raw: { ...item.raw, status } } : item
          )
        );
        setSuccess(
          type === "activate"
            ? `${user.email} can sign in again.`
            : `${user.email} was deactivated and can no longer sign in.`
        );
      }
      setPending(null);
    } catch (requestError) {
      setActionError(requestError?.message || "That did not work. Please try again.");
    } finally {
      setWorking(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return users;

    return users.filter((user) =>
      [user.email, user.department, user.role, user.firstName, user.lastName]
        .join(" ")
        .toLowerCase()
        .includes(query)
    );
  }, [search, users]);

  return (
    <div className="security-page">
      <AdminNav />
      <main className="security-page-main">
        <section className="security-hero">
          <div>
            <p className="security-hero-kicker">Security Setup</p>
            <h1>View Users</h1>
            <p>
              Review all users in one standard table, including email, department,
              and assigned role.
            </p>
          </div>
          <div className="security-hero-stat">
            <span>Total Users</span>
            <strong>{loading ? "..." : users.length}</strong>
          </div>
        </section>

        {error ? (
          <div className="security-alert security-alert-error">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")}>
              Close
            </button>
          </div>
        ) : null}

        {success ? (
          <div className="security-alert security-alert-success" role="status">
            <span>{success}</span>
            <button type="button" onClick={() => setSuccess("")}>
              Close
            </button>
          </div>
        ) : null}

        <section className="security-card">
          <div className="security-card-header">
            <div>
              <h2>User Directory</h2>
              <p>Search the current user list by email, department, or role.</p>
            </div>
            <span className="security-badge">{filteredUsers.length} shown</span>
          </div>
          <div className="security-card-body">
            <div className="security-form-grid" style={{ marginBottom: "18px" }}>
              <div className="security-field">
                <label htmlFor="searchUsers">Search Users</label>
                <input
                  id="searchUsers"
                  className="security-input"
                  type="text"
                  placeholder="Search by email, name, department, or role"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
            </div>

            <div className="security-table-wrap">
              <table className="security-table">
                <thead>
                  <tr>
                    <th>S/N</th>
                    <th>Email</th>
                    <th>Name</th>
                    <th>Department</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="7">Loading users...</td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan="7">
                        <div className="security-empty">
                          No users matched the current search.
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((user, index) => (
                      <tr key={user.id}>
                        <td>{index + 1}</td>
                        <td>{user.email}</td>
                        <td>{`${user.firstName} ${user.lastName}`.trim() || "N/A"}</td>
                        <td>{user.department}</td>
                        <td>
                          <span className={roleClass(user.role)}>{user.role}</span>
                        </td>
                        <td>{isActive(user) ? "Active" : "Deactivated"}</td>
                        <td>
                          {sameEmail(user.email, currentUser?.email) ? (
                            "You"
                          ) : (
                            <div className="security-actions">
                              {isSuperAdmin || user.role !== "SUPER_ADMIN" ? (
                                <button
                                  type="button"
                                  className="security-btn security-btn-secondary"
                                  onClick={() => ask(isActive(user) ? "deactivate" : "activate", user)}
                                >
                                  {isActive(user) ? "Deactivate" : "Activate"}
                                </button>
                              ) : null}
                              {isSuperAdmin ? (
                                <button
                                  type="button"
                                  className="security-btn security-btn-danger"
                                  onClick={() => ask("delete", user)}
                                >
                                  Delete
                                </button>
                              ) : null}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>

      {pending ? (
        <div className="security-modal-backdrop">
          <div
            className="security-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="userActionTitle"
          >
            <h3 id="userActionTitle">
              {pending.type === "delete"
                ? "Delete this user?"
                : pending.type === "activate"
                  ? "Activate this user?"
                  : "Deactivate this user?"}
            </h3>
            <p>
              <strong>{pending.user.email}</strong>
              <br />
              {pending.type === "delete"
                ? "The account and its personal details will be permanently removed. This cannot be undone. Users with orders or payments cannot be deleted, only deactivated."
                : pending.type === "activate"
                  ? "They will be able to sign in again."
                  : "They will be signed out and unable to sign in until you activate them again. Their records are kept."}
            </p>
            {pending.type === "delete" ? (
              <div className="security-field" style={{ marginBottom: "16px" }}>
                <label htmlFor="confirmDeleteEmail">Type their email to confirm</label>
                <input
                  id="confirmDeleteEmail"
                  className="security-input"
                  type="text"
                  autoComplete="off"
                  value={typedEmail}
                  onChange={(event) => setTypedEmail(event.target.value)}
                />
              </div>
            ) : null}
            {actionError ? (
              <div className="security-alert security-alert-error" role="alert">
                <span>{actionError}</span>
              </div>
            ) : null}
            <div className="security-actions">
              <button
                type="button"
                className="security-btn security-btn-secondary"
                onClick={() => setPending(null)}
                disabled={working}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`security-btn ${pending.type === "activate" ? "security-btn-primary" : "security-btn-danger"}`}
                onClick={runAction}
                disabled={
                  working || (pending.type === "delete" && !sameEmail(typedEmail, pending.user.email))
                }
              >
                {working
                  ? "Please wait..."
                  : pending.type === "delete"
                    ? "Delete user"
                    : pending.type === "activate"
                      ? "Activate"
                      : "Deactivate"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default ViewUser;
