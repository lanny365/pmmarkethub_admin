import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import AdminNav from "../../Navigation/AdminNav";
import { mailApi } from "../../../../lib/mailApi";
import "../MailMessenger.css";
import "./MailDisplayOption.css";

const OPTIONS = [
  { value: "INTERNAL", label: "INTERNAL MAIL", route: "/admin/mail-messenger/view-inbox-message" },
  { value: "STANDARD", label: "STANDARD MAIL", route: "/admin/mail-messenger/standard-mail" },
  { value: "OFFICE", label: "OFFICE MAIL", route: "/email-support" },
];

const MailDisplayOption = () => {
  const navigate = useNavigate();
  const [current, setCurrent] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    mailApi
      .getSettings()
      .then((settings) => setCurrent(settings.mailDisplayOption || ""))
      .catch(() => setCurrent("")); // only the highlight is lost
  }, []);

  const handleOptionClick = async (option) => {
    if (saving) return;
    setSaving(true);
    try {
      await mailApi.saveDisplayOption(option.value);
      navigate(option.route);
    } catch (error) {
      toast.error(error?.message || "Could not save the mail option.");
      setSaving(false);
    }
  };

  return (
    <div className="admin-container">
      <AdminNav />
      <div className="mail-display-parent">
        <div className="mail-display-card-full">
          <div className="mail-display-header-blue">
            <span>MAIL DISPLAY OPTION</span>
          </div>
          <div className="mail-display-options-container">
            {OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`mail-display-option-card ${current === option.value ? "selected" : ""}`}
                aria-pressed={current === option.value}
                disabled={saving}
                onClick={() => handleOptionClick(option)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MailDisplayOption;
