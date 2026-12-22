import * as XLSX from "xlsx";
import { apiRequest, requireOk } from "../../../lib/config";

const EXPORT_PAGE_SIZE = 200;

const formatDate = (value) => {
  if (!value) return "N/A";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-GB");
};

const formatCustomer = (customer, index) => ({
  id: customer.id || customer.customerId || `temp-${index}`,
  firstName: customer.firstName || customer.firstname || customer.givenName || "",
  surname:
    customer.surname || customer.lastName || customer.lastname || customer.familyName || "",
  email: customer.email || customer.emailAddress || "",
  gender: customer.gender || customer.sex || "",
  accountNumber: customer.accountNumber || customer.accountNo || customer.account || "",
  status: customer.status || (customer.suspended ? "Suspended" : "Verified"),
  branchName:
    customer.branchName ||
    customer.branch?.branchName ||
    customer.branch?.name ||
    customer.branchCode ||
    customer.branch?.branchCode ||
    "",
  reason:
    customer.reasonForSuspension || customer.suspensionReason || customer.reason || "Suspended",
  dateCreated: customer.createdAt || customer.createdDate || customer.dateCreated || "",
  dateSuspended: customer.updatedAt || customer.suspendedDate || customer.dateCreated || "",
});

// Export columns: [heading, width, value]
const COLUMNS = {
  date: ["Date", 16, (c) => formatDate(c.dateSuspended || c.dateCreated)],
  name: ["Full Name", 28, (c) => `${c.firstName} ${c.surname}`.trim()],
  email: ["Email", 30, (c) => c.email],
  branch: ["Branch", 20, (c) => c.branchName],
  gender: ["Gender", 10, (c) => c.gender.charAt(0).toUpperCase()],
  accountNumber: ["Account Number", 20, (c) => c.accountNumber],
  status: ["Status", 16, (c) => c.status],
  reason: ["Reason", 34, (c) => c.reason],
};

const REPORTS = {
  "walk-in": {
    endpoint: "/admin/customers/walk-in/report",
    title: "Walk-In Customers Information Report",
    sheet: "Walk-In Customers",
    file: "walkin-customers",
    columns: ["name", "email", "branch", "gender", "accountNumber", "status"],
  },
  online: {
    endpoint: "/admin/customers/online/report",
    title: "Online Customers Information Report",
    sheet: "Online Customers",
    file: "online-customers",
    columns: ["name", "email", "gender", "accountNumber", "status"],
  },
  "suspended-walk-in": {
    endpoint: "/admin/customers/walk-in/suspended/report",
    title: "Suspended Walk-In Customer Report",
    sheet: "Suspended Walk-In",
    file: "suspended-walk-in-customers",
    columns: ["date", "name", "gender", "accountNumber", "reason"],
  },
  "suspended-online": {
    endpoint: "/admin/customers/online/suspended/report",
    title: "Suspended Online Customer Report",
    sheet: "Suspended Online",
    file: "suspended-online-customers",
    columns: ["date", "name", "gender", "accountNumber", "reason"],
  },
};

// True when the name, email or account number contains the text typed in the search box.
export const matchesSearch = (customer, searchTerm) => {
  const term = String(searchTerm || "").trim().toLowerCase();
  return [`${customer.firstName} ${customer.surname}`, customer.email, customer.accountNumber].some(
    (value) => String(value).toLowerCase().includes(term)
  );
};

// One page of a customer report. report: a key of REPORTS
export const fetchCustomerPage = async (report, { page, size, startDate, endDate }) => {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (startDate) params.append("startDate", startDate);
  if (endDate) params.append("endDate", endDate);

  const payload = requireOk(await apiRequest(`${REPORTS[report].endpoint}?${params}`, "GET"));
  const result = payload?.response ?? payload?.data ?? payload;
  const rows = Array.isArray(result) ? result : result?.content;
  const list = Array.isArray(rows) ? rows : [];
  return {
    customers: list.map(formatCustomer),
    total: Number(result?.totalElements) || list.length,
  };
};

// Exports every row of the filtered report, not just the page on screen.
// Returns the number of rows written.
export const exportCustomerReport = async (report, { startDate, endDate, searchTerm = "" }) => {
  const { title, sheet, file, columns } = REPORTS[report];
  const all = [];
  let total = 0;
  let page = 0;
  do {
    const result = await fetchCustomerPage(report, {
      page,
      size: EXPORT_PAGE_SIZE,
      startDate,
      endDate,
    });
    if (result.customers.length === 0) break;
    all.push(...result.customers);
    total = result.total;
    page += 1;
  } while (all.length < total);

  const customers = all.filter((customer) => matchesSearch(customer, searchTerm));
  if (customers.length === 0) return 0;

  const fields = columns.map((key) => COLUMNS[key]);
  const worksheet = XLSX.utils.aoa_to_sheet([
    [title],
    ["Generated At", new Date().toLocaleString()],
    ["Start Date", startDate || "N/A"],
    ["End Date", endDate || "N/A"],
    searchTerm.trim() ? ["Search", searchTerm.trim()] : [],
    ["S/N", ...fields.map(([heading]) => heading)],
    ...customers.map((customer, index) => [
      index + 1,
      ...fields.map(([, , value]) => value(customer) || "N/A"),
    ]),
  ]);
  worksheet["!cols"] = [{ wch: 14 }, ...fields.map(([, wch]) => ({ wch }))];
  worksheet["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: fields.length } }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheet);
  XLSX.writeFile(workbook, `${file}-${new Date().toISOString().slice(0, 10)}.xlsx`);
  return customers.length;
};
