import { apiRequest, apiRequestMultipart } from "./config";

export const MAX_MAIL_ATTACHMENT_BYTES = 8 * 1024 * 1024;

const unwrap = (payload) => payload?.response ?? payload?.data ?? payload;

// "a@x.com; b@y.com" -> ["a@x.com", "b@y.com"]
export const splitAddresses = (value = "") =>
  String(value)
    .split(/[\s,;]+/)
    .map((address) => address.trim())
    .filter(Boolean);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Returns a message to show the user, or "" when the mail can be sent.
export const validateMail = ({ to, cc, subject, body, files = [] }) => {
  const recipients = splitAddresses(to);
  if (recipients.length === 0 || !subject?.trim() || !body?.trim()) {
    return "Please complete recipient, subject and message.";
  }
  const invalid = [...recipients, ...splitAddresses(cc)].find(
    (address) => !EMAIL_PATTERN.test(address)
  );
  if (invalid) return `"${invalid}" is not a valid email address.`;
  if (files.reduce((total, file) => total + file.size, 0) > MAX_MAIL_ATTACHMENT_BYTES) {
    return "Attachments must be 8 MB or less in total.";
  }
  return "";
};

export const mailApi = {
  getSettings: async () => unwrap(await apiRequest("/mail/settings")) || {},
  saveSettings: (settings) => apiRequest("/mail/settings", "PUT", settings),
  saveDisplayOption: (mailDisplayOption) =>
    apiRequest("/mail/display-option", "PUT", { mailDisplayOption }),

  // Sends a real email from the company mailbox; replies go to the sender's own address.
  sendStandard: ({ to, cc, subject, body, files = [] }) => {
    const formData = new FormData();
    formData.append("to", splitAddresses(to).join(","));
    const copies = splitAddresses(cc);
    if (copies.length > 0) formData.append("cc", copies.join(","));
    formData.append("subject", subject.trim());
    formData.append("body", body.trim());
    files.forEach((file) => formData.append("files", file));
    return apiRequestMultipart("/mail/standard/send", "POST", formData);
  },

  // Internal (staff to staff) mail. box: "inbox" | "sent"
  getMessages: async (box, page = 0, size = 20) =>
    unwrap(await apiRequest(`/mail/${box}?page=${page}&size=${size}`)) || {},
  getMessage: async (id) => unwrap(await apiRequest(`/mail/${id}`)),
  compose: (message) => apiRequest("/mail/compose", "POST", message),
  deleteMessage: (id) => apiRequest(`/mail/${id}`, "DELETE"),
  getUsers: async () => {
    const users = unwrap(await apiRequest("/mail/users"));
    return Array.isArray(users) ? users : [];
  },
};
