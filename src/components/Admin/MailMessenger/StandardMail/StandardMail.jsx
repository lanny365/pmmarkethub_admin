import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import AdminNav from "../../Navigation/AdminNav";
import { MAX_MAIL_ATTACHMENT_BYTES, mailApi, validateMail } from "../../../../lib/mailApi";
import "../MailMessenger.css";
import "./StandardMail.css";

const EMPTY_MAIL = { to: "", cc: "", subject: "", body: "" };

const StandardMail = () => {
  const [sender, setSender] = useState({ emailAddress: "", senderName: "" });
  const [formData, setFormData] = useState(EMPTY_MAIL);
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [sending, setSending] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    mailApi
      .getSettings()
      .then((settings) =>
        setSender({
          emailAddress: settings.emailAddress || "",
          senderName: settings.senderName || "",
        })
      )
      .catch((error) => toast.error(error?.message || "Could not load your mail settings."));
  }, []);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleFileAttach = () => fileInputRef.current?.click();

  const handleFilesPicked = (event) => {
    const files = [...attachedFiles, ...Array.from(event.target.files || [])];
    event.target.value = ""; // lets the same file be picked again after a delete
    if (files.reduce((total, file) => total + file.size, 0) > MAX_MAIL_ATTACHMENT_BYTES) {
      toast.error("Attachments must be 8 MB or less in total.");
      return;
    }
    setAttachedFiles(files);
  };

  const handleFileDelete = () => {
    setAttachedFiles([]);
  };

  const handleSendEmail = async () => {
    const mail = { ...formData, files: attachedFiles };
    const problem = validateMail(mail);
    if (problem) {
      toast.error(problem);
      return;
    }

    setSending(true);
    try {
      await mailApi.sendStandard(mail);
      toast.success("Email sent.");
      setFormData(EMPTY_MAIL);
      setAttachedFiles([]);
    } catch (error) {
      toast.error(error?.message || "Could not send the email.");
    } finally {
      setSending(false);
    }
  };

  const isSendDisabled =
    sending || !formData.to.trim() || !formData.subject.trim() || !formData.body.trim();

  return (
    <div className="admin-container">
      <AdminNav />
      <div className="standard-mail-parent">
        <div className="standard-mail-card-full">
          <div className="standard-mail-header-blue">
            <span>STANDARD MAIL</span>
          </div>
          <div className="standard-mail-form">
            {/* Your Email Address */}
            <div className="standard-form-group">
              <label className="standard-label">YOUR EMAIL ADDRESS</label>
              <input
                type="email"
                className="standard-input"
                value={sender.emailAddress}
                placeholder="Not set"
                readOnly
              />
              <small className="standard-hint">
                Replies go to this address.{" "}
                <Link to="/admin/mail-messenger/standard-mail-settings">Change in settings</Link>
              </small>
            </div>

            {/* Your Sender Name */}
            <div className="standard-form-group">
              <label className="standard-label">YOUR SENDER NAME</label>
              <input
                type="text"
                className="standard-input"
                value={sender.senderName}
                placeholder="Not set"
                readOnly
              />
            </div>

            {/* TO */}
            <div className="standard-form-group">
              <label className="standard-label">TO:</label>
              <input
                type="text"
                className="standard-input"
                name="to"
                value={formData.to}
                onChange={handleInputChange}
                disabled={sending}
                placeholder="Enter recipient email (separate several with commas)"
              />
            </div>

            {/* CC */}
            <div className="standard-form-group">
              <label className="standard-label">CC:</label>
              <input
                type="text"
                className="standard-input"
                name="cc"
                value={formData.cc}
                onChange={handleInputChange}
                disabled={sending}
                placeholder="Enter CC email (optional)"
              />
            </div>

            {/* SUBJECT */}
            <div className="standard-form-group">
              <label className="standard-label">SUBJECT:</label>
              <input
                type="text"
                className="standard-input"
                name="subject"
                value={formData.subject}
                onChange={handleInputChange}
                disabled={sending}
                placeholder="Enter email subject"
              />
            </div>

            {/* Email Body */}
            <div className="standard-form-group">
              <label className="standard-label">EMAIL BODY</label>
              <textarea
                className="standard-textarea"
                name="body"
                value={formData.body}
                onChange={handleInputChange}
                disabled={sending}
                placeholder="Enter your message"
                rows={8}
              />
            </div>

            {/* Attachment Section */}
            <div className="standard-attachment-section">
              <div className="standard-attachment-info">
                <span className="standard-attachment-text">
                  ATTACHMENT: {attachedFiles.length} FILE(S) ATTACHED AT THIS TIME.
                </span>
                {attachedFiles.length > 0 && (
                  <ul className="standard-attachment-list">
                    {attachedFiles.map((file, index) => (
                      <li key={`${file.name}-${index}`}>{file.name}</li>
                    ))}
                  </ul>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                hidden
                onChange={handleFilesPicked}
              />
              <div className="standard-attachment-controls">
                <div
                  className="standard-attachment-box"
                  onClick={sending ? undefined : handleFileAttach}
                >
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#999"
                    strokeWidth="2"
                  >
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                </div>
                <div className="standard-attachment-buttons">
                  <button
                    className="standard-attach-btn"
                    onClick={handleFileAttach}
                    disabled={sending}
                  >
                    ATTACH FILES
                  </button>
                  <button
                    className="standard-delete-btn"
                    onClick={handleFileDelete}
                    disabled={sending || attachedFiles.length === 0}
                  >
                    DELETE
                  </button>
                </div>
              </div>
            </div>

            {/* Send Email Button */}
            <div className="standard-actions">
              <button
                className="standard-send-btn"
                onClick={handleSendEmail}
                disabled={isSendDisabled}
              >
                {sending ? "SENDING..." : "SEND EMAIL"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StandardMail;
