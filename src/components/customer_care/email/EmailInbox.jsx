import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import './emails.css';
import { careApi } from '../../../lib/careApi';
import { MAX_MAIL_ATTACHMENT_BYTES, mailApi, validateMail } from '../../../lib/mailApi';
import SupportAttachment from '../SupportAttachment';
import {
  FaClock,
  FaEnvelope,
  FaExclamationCircle,
  FaExclamationTriangle,
  FaInbox,
  FaPaperclip,
  FaPaperPlane,
  FaPlus,
  FaReply,
  FaSearch,
  FaSpinner,
  FaSync,
  FaUser
} from 'react-icons/fa';
import { MdArrowBack } from 'react-icons/md';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';

const EMAIL_PAGE_SIZE = 20;

const normalizeEmail = (email, index = 0) => ({
  id: email.ticketId || email.id || email.ticketid || `email-${Date.now()}-${index}`,
  subject: email.subject || email.title || email.Subject || 'No Subject',
  from: email.from || email.sender || email.customerEmail || email.From || 'Unknown Sender',
  fromName: email.fromName || email.senderName || email.customerName || 'Customer',
  to: email.to || email.recipient || email.To || 'Support Team',
  message: email.message || email.body || email.content || email.Message || '',
  date: email.date || email.createdAt || email.timestamp || email.Date || new Date().toISOString(),
  // A ticket counts as unread until support has dealt with it.
  unread: email.status === 'PENDING',
  priority: email.priority || email.urgency || 'normal',
  attachmentUrls: Array.isArray(email.attachmentUrls) ? email.attachmentUrls : [],
  category: email.category || email.type || 'support',
  previousReplies: email.replies || email.thread || email.history || []
});

const pickEmailList = (payload) => {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.emails)) return payload.emails;
  if (payload.data && Array.isArray(payload.data)) return payload.data;
  const firstArrayKey = Object.keys(payload).find((key) => Array.isArray(payload[key]));
  if (firstArrayKey) return payload[firstArrayKey];
  if (typeof payload === 'object') return [payload];
  return [];
};

const formatEmailDate = (dateString) => {
  if (!dateString) return 'No date';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return 'No date';

  const now = new Date();
  const diffDays = Math.floor((now - date) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return format(date, 'HH:mm');
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return format(date, 'EEE');
  return format(date, 'dd/MM/yy');
};

const EmailInbox = () => {
  const [emails, setEmails] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState(null);
  const [emailDetailCache, setEmailDetailCache] = useState({});

  const [replyMessage, setReplyMessage] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const [composeOpen, setComposeOpen] = useState(false);
  const [composeForm, setComposeForm] = useState({ to: '', subject: '', message: '' });
  const [composeFiles, setComposeFiles] = useState([]);
  const [composing, setComposing] = useState(false);

  const [activeTab, setActiveTab] = useState('inbox');
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fetchEmails = async (page = 0, silent = false) => {
    try {
      if (!silent) setLoading(true);
      setRefreshing(true);
      setError('');

      const response = await careApi.getEmails(page, EMAIL_PAGE_SIZE);
      const payload = response?.data || response?.response || response;
      const list = pickEmailList(payload);
      const normalized = list.map((email, index) => normalizeEmail(email, index));

      setEmails(normalized);
      setTotalPages(Math.max(1, Number(payload?.totalPages) || 1));
    } catch (err) {
      setError(`Failed to load emails: ${err?.message || 'Unknown error'}`);
      setEmails([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchEmailDetails = async (ticketId) => {
    if (!ticketId) return;
    if (emailDetailCache[ticketId]) {
      setSelectedEmail(emailDetailCache[ticketId]);
      return;
    }

    try {
      setLoading(true);
      setError('');
      const response = await careApi.getEmailDetails(ticketId);
      const payload = response?.data || response?.response || response;
      const detail = normalizeEmail(payload);

      setSelectedEmail(detail);
      setEmailDetailCache((prev) => ({ ...prev, [ticketId]: detail }));
    } catch (err) {
      setError(`Failed to load email: ${err?.message || 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSendReply = async () => {
    if (!selectedEmail) return setError('No email selected');
    if (!replyMessage.trim()) return setError('Please enter a reply message');

    try {
      setSendingReply(true);
      setError('');

      const response = await careApi.replyToEmail(selectedEmail.id, replyMessage.trim());

      setSuccess('Reply sent successfully');
      setReplyMessage('');

      // The answered ticket comes back with its new status.
      const ticket = response?.response;
      if (ticket?.id) {
        const answered = normalizeEmail(ticket);
        setEmails((prev) => prev.map((email) => (email.id === answered.id ? answered : email)));
        setSelectedEmail((prev) => (prev?.id === answered.id ? answered : prev));
        setEmailDetailCache((prev) => ({ ...prev, [answered.id]: answered }));
      }
    } catch (err) {
      setError(`Failed to send reply: ${err?.message || 'Unknown error'}`);
    } finally {
      setSendingReply(false);
    }
  };

  const handleComposeSend = async () => {
    const mail = {
      to: composeForm.to,
      subject: composeForm.subject,
      body: composeForm.message,
      files: composeFiles
    };
    const problem = validateMail(mail);
    if (problem) return setError(problem);

    try {
      setComposing(true);
      setError('');

      await mailApi.sendStandard(mail);

      setSuccess('Email sent successfully');
      setComposeOpen(false);
      setComposeForm({ to: '', subject: '', message: '' });
      setComposeFiles([]);
      fetchEmails(currentPage, true);
    } catch (err) {
      setError(`Failed to send compose email: ${err?.message || 'Unknown error'}`);
    } finally {
      setComposing(false);
    }
  };

  const handleComposeFiles = (event) => {
    const files = [...composeFiles, ...Array.from(event.target.files || [])];
    event.target.value = '';
    if (files.reduce((total, file) => total + file.size, 0) > MAX_MAIL_ATTACHMENT_BYTES) {
      return setError('Attachments must be 8 MB or less in total.');
    }
    setComposeFiles(files);
  };

  const unreadCount = useMemo(() => emails.filter((email) => email.unread).length, [emails]);
  const attachmentCount = useMemo(() => emails.filter((email) => email.attachmentUrls.length > 0).length, [emails]);

  const filteredEmails = useMemo(() => {
    const text = deferredSearchTerm.trim().toLowerCase();
    return emails.filter((email) => {
      const matchesSearch =
        text.length === 0 ||
        email.subject.toLowerCase().includes(text) ||
        email.from.toLowerCase().includes(text) ||
        email.message.toLowerCase().includes(text);

      const matchesTab =
        activeTab === 'inbox' ||
        (activeTab === 'unread' && email.unread);

      const matchesCategory =
        categoryFilter === 'all' || (email.category || '').toLowerCase() === categoryFilter.toLowerCase();

      return matchesSearch && matchesTab && matchesCategory;
    });
  }, [emails, deferredSearchTerm, activeTab, categoryFilter]);

  useEffect(() => {
    fetchEmails(currentPage);
    const interval = setInterval(() => fetchEmails(currentPage, true), 30000);
    return () => clearInterval(interval);
  }, [currentPage]);

  useEffect(() => {
    const timer = setTimeout(() => setSearchTerm(searchInput), 180);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!error && !success) return undefined;
    const timer = setTimeout(() => {
      setError('');
      setSuccess('');
    }, 5000);
    return () => clearTimeout(timer);
  }, [error, success]);

  return (
    <div className="email-support-page">
      {(error || success) && (
        <div className={`email-toast ${error ? 'toast-error' : 'toast-success'}`}>
          <div className="toast-content">
            {error ? <FaExclamationCircle /> : <FaEnvelope />}
            <span>{error || success}</span>
          </div>
          <button type="button" onClick={() => { setError(''); setSuccess(''); }} aria-label="Dismiss">x</button>
        </div>
      )}

      <div className="email-shell">
        <header className="email-shell-header">
          <div className="email-shell-title">
            <Link to="/care" className="back-chip">
              <MdArrowBack /> Back
            </Link>
            <h2>Email Support</h2>
          </div>
          <button type="button" className="refresh-btn" onClick={() => fetchEmails(currentPage)} disabled={refreshing}>
            {refreshing ? <FaSpinner className="spinner" /> : <FaSync />}
            {refreshing ? 'Refreshing' : 'Refresh'}
          </button>
        </header>

        <div className="email-layout">
          <aside className="email-sidebar">
            <button type="button" className="compose-btn" onClick={() => setComposeOpen(true)}>
              <FaPlus /> Compose
            </button>

            <div className="sidebar-tabs">
              <button type="button" className={`sidebar-tab ${activeTab === 'inbox' ? 'active' : ''}`} onClick={() => setActiveTab('inbox')}>
                <FaInbox /> Inbox <span className="tab-count">{emails.length}</span>
              </button>
              <button type="button" className={`sidebar-tab ${activeTab === 'unread' ? 'active' : ''}`} onClick={() => setActiveTab('unread')}>
                <FaEnvelope /> Unread <span className="tab-count">{unreadCount}</span>
              </button>
            </div>

            <div className="sidebar-stats">
              <h5>Mailbox Summary</h5>
              <div className="stat-item"><span>Total</span><strong>{emails.length}</strong></div>
              <div className="stat-item"><span>Unread</span><strong>{unreadCount}</strong></div>
              <div className="stat-item"><span>Attachments</span><strong>{attachmentCount}</strong></div>
            </div>
          </aside>

          <main className="email-main">
            <div className="email-toolbar">
              <div className="search-box">
                <FaSearch />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Search by subject, sender, or message"
                />
              </div>

              <div className="toolbar-actions">
                <select className="filter-select" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                  <option value="all">All Categories</option>
                  <option value="support">Support</option>
                  <option value="billing">Billing</option>
                  <option value="technical">Technical</option>
                  <option value="urgent">Urgent</option>
                </select>

                <div className="pagination-controls">
                  <button type="button" onClick={() => setCurrentPage((prev) => Math.max(0, prev - 1))} disabled={currentPage === 0 || loading}>
                    Previous
                  </button>
                  <span>Page {currentPage + 1} of {totalPages}</span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((prev) => Math.min(totalPages - 1, prev + 1))}
                    disabled={currentPage >= totalPages - 1 || loading}
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>

            <section className="email-list">
              {loading && emails.length === 0 ? (
                <div className="loading-state">
                  <FaSpinner className="spinner" />
                  <p>Loading emails...</p>
                </div>
              ) : filteredEmails.length === 0 ? (
                <div className="empty-state">
                  <FaEnvelope />
                  <h4>No emails found</h4>
                  <p>Try another filter or refresh inbox.</p>
                </div>
              ) : (
                <>
                  <div className="list-header">
                    <span>Showing {filteredEmails.length} of {emails.length} emails</span>
                  </div>
                  {filteredEmails.map((email) => (
                    <div
                      key={email.id}
                      className={`email-item ${email.unread ? 'unread' : ''} ${selectedEmail?.id === email.id ? 'selected' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => fetchEmailDetails(email.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') fetchEmailDetails(email.id);
                      }}
                    >
                      <span className="sender-avatar"><FaUser /></span>

                      <span className="email-summary">
                        <strong>{email.from}</strong>
                        <span className="email-subject">
                          {email.subject}
                          {email.priority === 'high' && <FaExclamationTriangle className="priority-icon" />}
                        </span>
                      </span>

                      <span className="email-attachment">{email.attachmentUrls.length > 0 ? <FaPaperclip /> : null}</span>
                      <span className="email-time">{formatEmailDate(email.date)}</span>
                    </div>
                  ))}
                </>
              )}
            </section>
          </main>

          {selectedEmail && (
            <section className="email-details">
              <div className="details-header">
                <div>
                  <h3>{selectedEmail.subject}</h3>
                  <p>{selectedEmail.category}</p>
                </div>
                <button type="button" className="close-details" onClick={() => setSelectedEmail(null)}>x</button>
              </div>

              <div className="details-body">
                <div className="sender-info-large">
                  <span className="sender-avatar-large"><FaUser /></span>
                  <div>
                    <h4>{selectedEmail.fromName}</h4>
                    <p>{selectedEmail.from}</p>
                    <small className="email-date"><FaClock /> {format(new Date(selectedEmail.date), 'PPP p')}</small>
                  </div>
                </div>

                <div className="email-message">{selectedEmail.message || 'No message content'}</div>

                {selectedEmail.attachmentUrls.length > 0 && (
                  <div className="email-attachments">
                    <h5><FaPaperclip /> Attachments ({selectedEmail.attachmentUrls.length})</h5>
                    <div className="attachment-list">
                      {selectedEmail.attachmentUrls.map((url) => (
                        <div key={url} className="attachment-item">
                          <SupportAttachment url={url} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="reply-section">
                  <h5><FaReply /> Reply</h5>
                  <textarea
                    className="reply-textarea"
                    placeholder="Type your reply message..."
                    value={replyMessage}
                    onChange={(event) => setReplyMessage(event.target.value)}
                    rows={6}
                    disabled={sendingReply}
                  />

                  <div className="reply-actions">
                    <div className="reply-buttons">
                      <button
                        type="button"
                        className="cancel-btn"
                        disabled={sendingReply}
                        onClick={() => setReplyMessage('')}
                      >
                        Cancel
                      </button>
                      <button type="button" className="send-btn" disabled={sendingReply || !replyMessage.trim()} onClick={handleSendReply}>
                        {sendingReply ? <FaSpinner className="spinner" /> : <FaPaperPlane />}
                        {sendingReply ? 'Sending...' : 'Send Reply'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>

      {composeOpen && (
        <div className="compose-modal-overlay" onClick={() => !composing && setComposeOpen(false)}>
          <div className="compose-modal" onClick={(event) => event.stopPropagation()}>
            <div className="compose-modal-header">
              <h3>Compose Email</h3>
              <button type="button" className="close-details" onClick={() => !composing && setComposeOpen(false)}>x</button>
            </div>
            <div className="compose-modal-body">
              <label htmlFor="compose-to">To</label>
              <input
                id="compose-to"
                type="email"
                value={composeForm.to}
                onChange={(event) => setComposeForm((prev) => ({ ...prev, to: event.target.value }))}
                placeholder="customer@email.com"
                className="compose-input"
              />

              <label htmlFor="compose-subject">Subject</label>
              <input
                id="compose-subject"
                type="text"
                value={composeForm.subject}
                onChange={(event) => setComposeForm((prev) => ({ ...prev, subject: event.target.value }))}
                placeholder="Email subject"
                className="compose-input"
              />

              <label htmlFor="compose-message">Message</label>
              <textarea
                id="compose-message"
                value={composeForm.message}
                onChange={(event) => setComposeForm((prev) => ({ ...prev, message: event.target.value }))}
                placeholder="Type your email message..."
                className="compose-textarea"
                rows={8}
              />

              <div className="compose-attachment">
                <label htmlFor="compose-attachment-input" className="upload-label">
                  <FaPaperclip /> Attach File
                </label>
                <input id="compose-attachment-input" type="file" multiple onChange={handleComposeFiles} hidden disabled={composing} />
                {composeFiles.length > 0 && (
                  <>
                    <span className="attachment-name">{composeFiles.map((file) => file.name).join(', ')}</span>
                    <button type="button" className="cancel-btn" disabled={composing} onClick={() => setComposeFiles([])}>
                      Remove
                    </button>
                  </>
                )}
              </div>

              <div className="compose-actions">
                <button type="button" className="cancel-btn" disabled={composing} onClick={() => setComposeOpen(false)}>
                  Cancel
                </button>
                <button type="button" className="send-btn" disabled={composing} onClick={handleComposeSend}>
                  {composing ? <FaSpinner className="spinner" /> : <FaPaperPlane />}
                  {composing ? 'Sending...' : 'Send Email'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EmailInbox;
