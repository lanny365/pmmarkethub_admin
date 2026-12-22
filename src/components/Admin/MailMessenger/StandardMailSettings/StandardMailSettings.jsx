import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import AdminNav from "../../Navigation/AdminNav";
import { mailApi } from "../../../../lib/mailApi";
import "../MailMessenger.css";
import "./StandardMailSettings.css";

const StandardMailSettings = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    yourEmailAddress: "",
    yourSenderName: "",
    emailAddress: "",
    emailPassword: "",
    emailSenderName: "",
    userPassword: "",
  });
  const [savedSmtpEmail, setSavedSmtpEmail] = useState("");
  const [passwordSaved, setPasswordSaved] = useState(false);
  // Saving stays off until the current settings are on screen, so a failed load can
  // never overwrite them with blanks.
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      const settings = await mailApi.getSettings();
      setFormData({
        yourEmailAddress: settings.emailAddress || "",
        yourSenderName: settings.senderName || "",
        emailAddress: settings.smtpEmailAddress || "",
        emailPassword: "",
        emailSenderName: settings.smtpSenderName || "",
        userPassword: "",
      });
      setSavedSmtpEmail(settings.smtpEmailAddress || "");
      setPasswordSaved(Boolean(settings.smtpPasswordSet));
      setLoaded(true);
    } catch (error) {
      toast.error(error?.message || "Could not load your mail settings.");
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const smtpEmail = formData.emailAddress.trim();
  const needsUserPassword = Boolean(formData.emailPassword) || smtpEmail !== savedSmtpEmail;

  const handleSaveInformation = async () => {
    if (needsUserPassword && !formData.userPassword) {
      toast.error("Enter your login password to change the email account.");
      return;
    }

    const settings = {
      emailAddress: formData.yourEmailAddress.trim(),
      senderName: formData.yourSenderName.trim(),
      smtpEmailAddress: smtpEmail,
      smtpSenderName: formData.emailSenderName.trim(),
    };
    if (formData.emailPassword) settings.smtpEmailPassword = formData.emailPassword;
    if (needsUserPassword) settings.userPassword = formData.userPassword;

    setSaving(true);
    try {
      await mailApi.saveSettings(settings);
      toast.success("Mail settings saved.");
      setFormData((prev) => ({ ...prev, emailPassword: "", userPassword: "" }));
      await loadSettings();
    } catch (error) {
      toast.error(error?.message || "Could not save your mail settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-container">
      <AdminNav />
      <div className="standard-settings-parent">
        <div className="standard-settings-card-full">
          <div className="standard-settings-header-blue">
            <span>STANDARD MAIL SETTING</span>
          </div>
          <div className="standard-settings-form">
            {/* Top Section */}
            <div className="standard-settings-top-section">
              <div className="standard-form-group">
                <label className="standard-label">YOUR EMAIL ADDRESS:</label>
                <input
                  type="email"
                  className="standard-input"
                  name="yourEmailAddress"
                  value={formData.yourEmailAddress}
                  onChange={handleInputChange}
                  placeholder="Enter your email address"
                />
              </div>
              <div className="standard-form-group">
                <label className="standard-label">YOUR SENDER NAME:</label>
                <input
                  type="text"
                  className="standard-input"
                  name="yourSenderName"
                  value={formData.yourSenderName}
                  onChange={handleInputChange}
                  placeholder="Enter sender name"
                />
              </div>
            </div>

            {/* Middle Section - Personal Email Settings */}
            <div className="standard-settings-middle-section">
              <h2 className="standard-settings-section-title">
                PERSONAL EMAIL SETTING PAGE: EMAIL SETTINGS
              </h2>
              <div className="standard-settings-warning">
                INFOMATION SAVE ON THIS PAGE ARE KEPT CONFIDENTIAL AND PRIVATE
              </div>
              <div className="standard-settings-fields">
                <div className="standard-form-group">
                  <label className="standard-label">EMAIL ADDRESS:</label>
                  <input
                    type="email"
                    className="standard-input"
                    name="emailAddress"
                    value={formData.emailAddress}
                    onChange={handleInputChange}
                    placeholder="Enter email address"
                  />
                  {passwordSaved && (
                    <small className="standard-hint">
                      {smtpEmail !== savedSmtpEmail && !formData.emailPassword
                        ? "Saving this without a new email password removes the saved one."
                        : "If you change this, enter the new email password too."}
                    </small>
                  )}
                  {!passwordSaved && (
                    <small className="standard-hint">
                      Optional. Without it, your emails go out from the company mailbox.
                    </small>
                  )}
                </div>
                <div className="standard-form-group">
                  <label className="standard-label">EMAIL PASSWORD:</label>
                  <input
                    type="password"
                    className="standard-input"
                    name="emailPassword"
                    value={formData.emailPassword}
                    onChange={handleInputChange}
                    placeholder={passwordSaved && smtpEmail === savedSmtpEmail ? "Saved - leave blank to keep it" : "Enter email password"}
                    autoComplete="new-password"
                  />
                </div>
                <div className="standard-form-group">
                  <label className="standard-label">EMAIL SENDER NAME:</label>
                  <input
                    type="text"
                    className="standard-input"
                    name="emailSenderName"
                    value={formData.emailSenderName}
                    onChange={handleInputChange}
                    placeholder="Enter email sender name"
                  />
                </div>
                <div className="standard-form-group">
                  <label className="standard-label">USER PASSWORD:</label>
                  <input
                    type="password"
                    className="standard-input"
                    name="userPassword"
                    value={formData.userPassword}
                    onChange={handleInputChange}
                    placeholder={needsUserPassword ? "Required: your login password" : "Your login password"}
                    autoComplete="current-password"
                  />
                </div>
              </div>
              <button
                type="button"
                className="standard-save-btn"
                onClick={handleSaveInformation}
                disabled={!loaded || saving}
              >
                {saving ? "SAVING..." : "SAVE INFORMATION"}
              </button>
            </div>

            <div className="standard-settings-bottom-section">
              <button
                type="button"
                className="standard-attach-btn"
                onClick={() => navigate("/admin/mail-messenger/standard-mail")}
              >
                WRITE AN EMAIL
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StandardMailSettings;
