import { apiRequest, apiRequestBlob, apiRequestMultipart, requireOk } from "./config";

const tryRequest = async (paths, method = "GET", body = null) => {
  let lastError = null;

  for (const path of paths) {
    let payload;
    try {
      payload = await apiRequest(path, method, body);
    } catch (err) {
      lastError = err;
      const status = Number(err?.status || 0);
      const message = String(err?.message || "").toLowerCase();
      const isNotFound =
        status === 404 ||
        message.includes("not found") ||
        message.includes("404") ||
        message.includes("no static resource") ||
        message.includes("no resource") ||
        message.includes("no handler found");
      const isServerError = status >= 500;
      const isForbidden = status === 403;
      const shouldTryNextPath = isNotFound || isServerError || isForbidden;
      if (!shouldTryNextPath) break;
      continue;
    }
    // The path exists and answered, so a failure in the body is final.
    return requireOk(payload);
  }

  throw lastError || new Error("Care API request failed");
};

const carePath = (legacyPath) => `/care-controller${legacyPath}`;

// "/api/support/attachments/{userId}/{file}"
export const isAttachmentUrl = (url) =>
  /^\/api\/support\/attachments\/[\w-]+\/(?!\.{1,2}$)[\w.-]+$/.test(String(url || ""));

export const careApi = {
  // Calls
  getIncomingCalls: () =>
    tryRequest([carePath("/calls/incoming"), "/support/calls/incoming"]),
  acceptCall: (callId) =>
    tryRequest(
      [carePath(`/calls/${callId}/accept`), `/support/calls/${callId}/accept`],
      "POST"
    ),
  declineCall: (callId) =>
    tryRequest(
      [carePath(`/calls/${callId}/decline`), `/support/calls/${callId}/decline`],
      "POST"
    ),
  endCall: (callId, payload) =>
    tryRequest(
      [carePath(`/calls/${callId}/end`), `/support/calls/${callId}/end`],
      "POST",
      payload
    ),
  getQueueCalls: () =>
    tryRequest([carePath("/calls/queue"), "/support/calls/queue"]),
  getIgnoredCalls: () =>
    tryRequest([carePath("/calls/ignored"), "/support/calls/ignored"]),
  restoreIgnoredCall: (callId) =>
    tryRequest(
      [carePath(`/calls/${callId}/restore`), `/support/calls/${callId}/restore`],
      "POST"
    ),
  deleteCall: (callId) =>
    tryRequest([carePath(`/calls/${callId}`), `/support/calls/${callId}`], "DELETE"),
  clearIgnoredCalls: () =>
    tryRequest([carePath("/calls/ignored/clear"), "/support/calls/ignored/clear"], "DELETE"),

  // Call logs and reports
  getCallLog: (filter = "ALL") => {
    const route =
      filter === "RECEIVED"
        ? "/call-log/received"
        : filter === "REJECTED"
        ? "/call-log/rejected"
        : filter === "MISSED"
        ? "/call-log/missed"
        : "/call-log";
    return tryRequest([carePath(route), `/support${route}`]);
  },
  getReceivedCallsReport: () =>
    tryRequest([carePath("/reports/received-calls"), "/support/reports/received-calls"]),
  getUnansweredCallsReport: () =>
    tryRequest([carePath("/reports/unanswered-calls"), "/support/reports/unanswered-calls"]),

  // Chat
  getChats: () =>
    tryRequest([
      "/support/chats",
      "/support/chat",
      carePath("/chats"),
      carePath("/chat"),
    ]),
  // Create a new chat conversation and get back its id so messages can be sent.
  createChat: (payload) =>
    tryRequest(
      ["/support/chats", carePath("/chats")],
      "POST",
      payload
    ),
  getChatsCount: () =>
    tryRequest([
      "/support/chats/count",
      "/support/chat/count",
      carePath("/chats/count"),
      carePath("/chat/count"),
    ]),
  getChatMessages: (chatId) =>
    tryRequest([
      `/support/chats/${chatId}/messages`,
      `/support/chat/${chatId}/messages`,
      carePath(`/chats/${chatId}/messages`),
      carePath(`/chat/${chatId}/messages`),
    ]),
  // Body: { message, attachmentUrl }
  sendChatMessage: async (chatId, payload) =>
    requireOk(await apiRequest(`/support/chats/${chatId}/messages`, "POST", payload)),
  // Stores a chat attachment and returns { url, fileName, contentType, size }. ownerId is
  // the customer's user id, so that they may open a file sent by staff.
  uploadAttachment: async (file, ownerId) => {
    const formData = new FormData();
    formData.append("file", file);
    if (ownerId) formData.append("ownerId", ownerId);
    const payload = await apiRequestMultipart("/support/attachments", "POST", formData);
    return payload?.response ?? payload?.data ?? payload;
  },
  // Attachment links are typed in by other users, so only our own attachment path is ever
  // requested: the call carries the staff member's token.
  getAttachment: async (url) => {
    if (!isAttachmentUrl(url)) throw new Error("This attachment link is not valid.");
    return apiRequestBlob(url.replace(/^\/api/, ""));
  },

  // Email
  getEmails: (page = 0, size = 20) =>
    tryRequest([
      `/support/emails?page=${page}&size=${size}`,
      carePath(`/emails?page=${page}&size=${size}`),
    ]),
  getEmailDetails: (ticketId) =>
    tryRequest([`/support/emails/${ticketId}`, carePath(`/emails/${ticketId}`)]),
  replyToEmail: async (ticketId, message) =>
    requireOk(await apiRequest(`/support/emails/${ticketId}/reply`, "POST", { message })),

  // Social media
  getSocialMedia: () => tryRequest([carePath("/social-media"), "/support/social-media"]),
  createSocialMedia: (payload) =>
    tryRequest(["/support/social-media", carePath("/social-media")], "POST", payload),
  updateSocialMedia: (id, payload) =>
    tryRequest([`/support/social-media/${id}`, carePath(`/social-media/${id}`)], "PUT", payload),
  deleteSocialMedia: (id) =>
    tryRequest([`/support/social-media/${id}`, carePath(`/social-media/${id}`)], "DELETE"),

  // Escalations
  createEscalation: (payload) =>
    tryRequest(["/support/escalations", carePath("/escalations")], "POST", payload),
  getEscalations: ({ department = "", status = "" } = {}) => {
    const params = new URLSearchParams();
    if (department) params.set("department", department);
    if (status) params.set("status", status);
    const query = params.toString() ? `?${params.toString()}` : "";
    return tryRequest([`/support/escalations${query}`, carePath(`/escalations${query}`)]);
  },
  resolveEscalation: (id) =>
    tryRequest([`/support/escalations/${id}/resolve`, carePath(`/escalations/${id}/resolve`)], "PATCH"),
  // Unread escalation pop-ups for the signed-in user.
  getMyEscalationAlerts: () => apiRequest("/support/escalations/alerts", "GET"),
  acknowledgeEscalationAlert: (notificationId) =>
    apiRequest(`/support/escalations/alerts/${notificationId}/ack`, "PATCH"),
};
