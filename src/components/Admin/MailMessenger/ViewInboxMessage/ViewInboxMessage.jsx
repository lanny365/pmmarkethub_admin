import React, { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import AdminNav from "../../Navigation/AdminNav";
import { useAuth } from "../../../../context/AuthContext";
import { mailApi } from "../../../../lib/mailApi";
import "../MailMessenger.css";
import "../StandardMail/StandardMail.css";
import "../SentMail/SentMail.css";
import "./ViewInboxMessage.css";

const VIEWS = [
  { key: "inbox", label: "INBOX" },
  { key: "sent", label: "SENT MESSAGE" },
  { key: "compose", label: "COMPOSE" },
];

const EMPTY_MESSAGE = { recipientId: "", subject: "", message: "" };

const personName = (person) =>
  [person?.firstName, person?.lastName].filter(Boolean).join(" ") || person?.email || "Unknown";

const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-NG", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

// Internal (staff to staff) mail: inbox, sent, read, compose and delete.
const ViewInboxMessage = ({ initialView = "inbox" }) => {
  const { user } = useAuth();
  const [activeView, setActiveView] = useState(initialView);
  const [page, setPage] = useState(0);
  const [mails, setMails] = useState([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedMail, setSelectedMail] = useState(null);
  const [users, setUsers] = useState([]);
  const [draft, setDraft] = useState(EMPTY_MESSAGE);
  const [busy, setBusy] = useState(false);

  const isCompose = activeView === "compose";

  const loadMails = useCallback(async (isCurrent = () => true) => {
    if (activeView === "compose") return;
    setLoading(true);
    setError("");
    try {
      const result = await mailApi.getMessages(activeView, page);
      if (!isCurrent()) return;
      setMails(Array.isArray(result.content) ? result.content : []);
      setTotalPages(Math.max(1, result.totalPages || 1));
    } catch (loadError) {
      if (!isCurrent()) return;
      setMails([]);
      setError(loadError?.message || "Could not load messages.");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [activeView, page]);

  useEffect(() => {
    let current = true;
    loadMails(() => current);
    return () => {
      current = false;
    };
  }, [loadMails]);

  useEffect(() => {
    if (!isCompose || users.length > 0) return;
    mailApi
      .getUsers()
      .then(setUsers)
      .catch((loadError) => toast.error(loadError?.message || "Could not load users."));
  }, [isCompose, users.length]);

  const showView = (view) => {
    if (view === activeView && page === 0) {
      setSelectedMail(null);
      loadMails();
      return;
    }
    setActiveView(view);
    setPage(0);
    setMails([]);
    setSelectedMail(null);
  };

  const openMail = async (mail) => {
    setSelectedMail(mail);
    try {
      // Reading it through the API is what marks an inbox message as read.
      const full = await mailApi.getMessage(mail.id);
      setSelectedMail((open) => (open?.id === mail.id ? full : open));
      setMails((list) =>
        list.map((item) => (item.id === mail.id ? { ...item, isRead: full.isRead } : item))
      );
    } catch (openError) {
      toast.error(openError?.message || "Could not open the message.");
    }
  };

  const deleteMail = async () => {
    if (!window.confirm("Delete this message?")) return;
    setBusy(true);
    try {
      await mailApi.deleteMessage(selectedMail.id);
      toast.success("Message deleted.");
      setSelectedMail(null);
      if (mails.length === 1 && page > 0) setPage(page - 1);
      else await loadMails();
    } catch (deleteError) {
      toast.error(deleteError?.message || "Could not delete the message.");
    } finally {
      setBusy(false);
    }
  };

  const replyToMail = () => {
    const subject = selectedMail.subject || "";
    setDraft({
      recipientId: String(selectedMail.sender?.id || ""),
      subject: /^re:/i.test(subject) ? subject : `Re: ${subject}`,
      message: "",
    });
    showView("compose");
  };

  const sendMail = async () => {
    setBusy(true);
    try {
      await mailApi.compose({
        recipientId: Number(draft.recipientId),
        subject: draft.subject.trim(),
        message: draft.message.trim(),
      });
      toast.success("Message sent.");
      setDraft(EMPTY_MESSAGE);
      showView("sent");
    } catch (sendError) {
      toast.error(sendError?.message || "Could not send the message.");
    } finally {
      setBusy(false);
    }
  };

  const updateDraft = (event) => {
    const { name, value } = event.target;
    setDraft((current) => ({ ...current, [name]: value }));
  };

  const recipients = users.filter(
    (entry) => String(entry.email).toLowerCase() !== String(user?.email || "").toLowerCase()
  );

  const renderCompose = () => (
    <div className="sent-mail-detail">
      <div className="standard-form-group">
        <label className="standard-label" htmlFor="mailRecipient">TO:</label>
        <select
          id="mailRecipient"
          name="recipientId"
          className="standard-input"
          value={draft.recipientId}
          onChange={updateDraft}
          disabled={busy}
        >
          <option value="">Choose a user</option>
          {recipients.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {personName(entry)} - {entry.email}
            </option>
          ))}
        </select>
      </div>
      <div className="standard-form-group">
        <label className="standard-label" htmlFor="mailSubject">SUBJECT:</label>
        <input
          id="mailSubject"
          name="subject"
          type="text"
          className="standard-input"
          maxLength={255}
          value={draft.subject}
          onChange={updateDraft}
          disabled={busy}
        />
      </div>
      <div className="standard-form-group">
        <label className="standard-label" htmlFor="mailMessage">MESSAGE:</label>
        <textarea
          id="mailMessage"
          name="message"
          className="standard-textarea"
          rows={8}
          value={draft.message}
          onChange={updateDraft}
          disabled={busy}
        />
      </div>
      <button
        type="button"
        className="standard-attach-btn"
        onClick={sendMail}
        disabled={busy || !draft.recipientId || !draft.subject.trim() || !draft.message.trim()}
      >
        {busy ? "SENDING..." : "SEND"}
      </button>
    </div>
  );

  const renderDetail = () => (
    <div className="sent-mail-detail">
      <div className="sent-detail-row">
        <div className="sent-detail-label">{activeView === "sent" ? "TO:" : "FROM:"}</div>
        <div className="sent-detail-value">
          {personName(activeView === "sent" ? selectedMail.recipient : selectedMail.sender)}
        </div>
      </div>
      <div className="sent-detail-row">
        <div className="sent-detail-label">DATE:</div>
        <div className="sent-detail-value">{formatDate(selectedMail.sentAt)}</div>
      </div>
      <div className="sent-detail-row">
        <div className="sent-detail-label">SUBJECT:</div>
        <div className="sent-detail-value">{selectedMail.subject}</div>
      </div>
      <div className="sent-detail-row">
        <div className="sent-detail-label">MESSAGE:</div>
        <div className="sent-detail-message-box">{selectedMail.message}</div>
      </div>
      <div className="inbox-mail-actions">
        <button type="button" className="standard-attach-btn" onClick={() => setSelectedMail(null)}>
          BACK
        </button>
        {activeView === "inbox" && (
          <button type="button" className="standard-attach-btn" onClick={replyToMail}>
            REPLY
          </button>
        )}
        <button type="button" className="standard-delete-btn" onClick={deleteMail} disabled={busy}>
          DELETE
        </button>
      </div>
    </div>
  );

  const renderList = () => {
    if (loading) return <p className="inbox-mail-state">Loading messages...</p>;
    if (error) {
      return (
        <div className="inbox-mail-state">
          <p>{error}</p>
          <button type="button" className="standard-attach-btn" onClick={() => loadMails()}>
            TRY AGAIN
          </button>
        </div>
      );
    }
    if (mails.length === 0) return <p className="inbox-mail-state">No messages.</p>;

    return (
      <>
        <div className="inbox-mail-list">
          {mails.map((mail) => (
            <div
              key={mail.id}
              className={`inbox-mail-item ${activeView === "inbox" && !mail.isRead ? "unread" : ""}`}
              role="button"
              tabIndex={0}
              onClick={() => openMail(mail)}
              onKeyDown={(event) => {
                if (event.key === "Enter") openMail(mail);
              }}
            >
              <div className="inbox-mail-sender">
                {personName(activeView === "sent" ? mail.recipient : mail.sender)}
              </div>
              <div className="inbox-mail-subject">{mail.subject}</div>
              <div className="inbox-mail-date">{formatDate(mail.sentAt)}</div>
            </div>
          ))}
        </div>
        {totalPages > 1 && (
          <div className="inbox-mail-actions inbox-mail-pager">
            <button
              type="button"
              className="standard-attach-btn"
              onClick={() => setPage(page - 1)}
              disabled={page === 0}
            >
              PREVIOUS
            </button>
            <span>
              Page {page + 1} of {totalPages}
            </span>
            <button
              type="button"
              className="standard-attach-btn"
              onClick={() => setPage(page + 1)}
              disabled={page >= totalPages - 1}
            >
              NEXT
            </button>
          </div>
        )}
      </>
    );
  };

  return (
    <div className="admin-container">
      <AdminNav />
      <div className="inbox-view-parent">
        <div className="inbox-view-sidebar">
          {VIEWS.map((view) => (
            <div
              key={view.key}
              className={`inbox-sidebar-item ${activeView === view.key ? "active" : ""}`}
              role="button"
              tabIndex={0}
              onClick={() => showView(view.key)}
              onKeyDown={(event) => {
                if (event.key === "Enter") showView(view.key);
              }}
            >
              {view.label}
            </div>
          ))}
        </div>

        <div className="inbox-view-content">
          <div className="inbox-mail-card-full">
            <div className="inbox-mail-header-blue">
              <span>INTERNAL MAIL: {VIEWS.find((view) => view.key === activeView)?.label}</span>
            </div>
            {isCompose ? renderCompose() : selectedMail ? renderDetail() : renderList()}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ViewInboxMessage;
