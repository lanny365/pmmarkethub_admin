import React, { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import PropTypes from "prop-types";
import { apiRequest, apiRequestMultipart } from "../../../lib/config";
import BranchBadge from "../../shared/BranchBadge";
import {
  TEMPLATES,
  buildTemplateWorkbook,
  parseWorkbook,
} from "./bulkUploadTemplates";
import { indexImageFiles, matchImages, mergeImageFiles } from "./imagePaths";

// Spreadsheet bulk upload for opening stock ("stock") and products ("product").
// 1. Download the template (pre-filled with your categories / products for reference)
// 2. Fill it in, pick it here, check the preview
//    (if it names images, also pick the folder holding them)
// 3. Upload: each row comes back CREATED / UPDATED / SKIPPED / FAILED
const colors = {
  primary: "#0867db",
  text: "#111",
  muted: "#6c757d",
  border: "#d0d5dd",
  white: "#fff",
  danger: "#dc3545",
  success: "#198754",
  warn: "#b7791f",
  bg: "#f8f9fa",
};

const STATUS_COLORS = {
  CREATED: colors.success,
  UPDATED: colors.primary,
  SKIPPED: colors.warn,
  FAILED: colors.danger,
  INVALID: colors.danger,
  IMAGE: colors.warn,
};

const unwrapList = (res) => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.response)) return res.response;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.content)) return res.content;
  if (Array.isArray(res?.response?.content)) return res.response.content;
  if (Array.isArray(res?.data?.content)) return res.data.content;
  return [];
};

const fmt = (v) =>
  v === null || v === undefined || v === ""
    ? ""
    : typeof v === "number"
      ? v.toLocaleString()
      : String(v);

const IMAGE_UPLOADS_AT_ONCE = 4;

const BulkUploadModal = ({ mode, isOpen, onClose, onUploaded }) => {
  const tpl = TEMPLATES[mode];
  const fileInput = useRef(null);
  const folderInput = useRef(null);
  const imagesInput = useRef(null);
  // Images already stored by the backend, so a retry doesn't send them again.
  const storedImages = useRef(new Map());

  const [suppliers, setSuppliers] = useState([]);
  const [defaultSupplier, setDefaultSupplier] = useState(null);
  const [supplierId, setSupplierId] = useState("");
  const [stockDate, setStockDate] = useState(new Date().toISOString().split("T")[0]);
  const [defaultCredit, setDefaultCredit] = useState("");
  const [defaultDebit, setDefaultDebit] = useState("");
  const [createMissing, setCreateMissing] = useState(true);

  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState([]); // parsed rows with { rowNumber, errors[], ...fields }
  const [imageFiles, setImageFiles] = useState([]); // images selected on this computer
  const [progress, setProgress] = useState("");
  const [results, setResults] = useState(null); // backend UploadResult
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    (async () => {
      try {
        const [defRes, listRes] = await Promise.all([
          apiRequest("/users/suppliers/default", "GET"),
          apiRequest("/users/suppliers", "GET"),
        ]);
        if (cancelled) return;
        const def = defRes?.response || defRes?.data || null;
        const list = unwrapList(listRes);
        if (def && !list.some((s) => String(s.id) === String(def.id))) list.unshift(def);
        setDefaultSupplier(def);
        setSuppliers(list);
        if (def?.id) setSupplierId(String(def.id));
      } catch (e) {
        if (!cancelled) setError(e?.message || "Failed to load suppliers");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const reset = () => {
    setRows([]);
    setResults(null);
    setFileName("");
    setError("");
    setInfo("");
    setImageFiles([]);
    storedImages.current.clear();
    if (fileInput.current) fileInput.current.value = "";
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const downloadTemplate = async () => {
    setError("");
    setBusy(true);
    try {
      // Reference lists so people type names the system already knows.
      const [catRes, prodRes] = await Promise.all([
        apiRequest("/admin/categories", "GET").catch(() => null),
        mode === "stock" ? apiRequest("/products?size=5000", "GET").catch(() => null) : Promise.resolve(null),
      ]);
      const wb = buildTemplateWorkbook(mode, {
        categories: unwrapList(catRes),
        products: unwrapList(prodRes),
      });
      XLSX.writeFile(wb, tpl.fileName);
    } catch (e) {
      setError(e?.message || "Could not build the template");
    } finally {
      setBusy(false);
    }
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setInfo("");
    setResults(null);
    storedImages.current.clear();
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const parsed = parseWorkbook(mode, wb);
      if (parsed.error) {
        setRows([]);
        setError(parsed.error);
        return;
      }
      setFileName(file.name);
      setRows(parsed.rows);
      const bad = parsed.rows.filter((r) => r.errors.length).length;
      setInfo(
        `Read ${parsed.rows.length} row(s) from "${parsed.sheetName}"` +
          (bad ? ` — ${bad} need fixing and will not be uploaded.` : ".")
      );
    } catch (err) {
      setError("Could not read that file. Use the downloaded template (.xlsx).");
    }
  };

  const handleImages = (e) => {
    const added = Array.from(e.target.files || []);
    e.target.value = ""; // allow picking the same folder again
    if (added.length) setImageFiles((prev) => mergeImageFiles(prev, added));
  };

  // Each row with the selected files its image paths point to.
  const checkedRows = useMemo(() => {
    const index = indexImageFiles(imageFiles);
    return rows.map((r) => {
      const { files, errors } = r.errors.length ? { files: [], errors: [] } : matchImages(r.imagePaths, index);
      return { ...r, imageFiles: files, imageErrors: errors };
    });
  }, [rows, imageFiles]);

  const validRows = useMemo(
    () => checkedRows.filter((r) => !r.errors.length && !r.imageErrors.length),
    [checkedRows]
  );
  const hasImagePaths = rows.some((r) => r.imagePaths.length);
  const missingImages = checkedRows.filter((r) => r.imageErrors.length).length;

  // Store every image on the backend. Throws if any fails, before any row is saved:
  // a row can't simply be re-sent once its product or stock exists.
  const uploadImages = async () => {
    const jobs = validRows.flatMap((r) =>
      r.imageFiles.map((file, i) => ({ key: `${r.rowNumber}:${i}`, rowNumber: r.rowNumber, file }))
    );
    const pending = jobs.filter((j) => storedImages.current.get(j.key)?.file !== j.file);
    const failures = [];
    let next = 0;
    let done = 0;
    const worker = async () => {
      while (next < pending.length) {
        const job = pending[next++];
        try {
          const form = new FormData();
          form.append("image", job.file);
          const res = await apiRequestMultipart("/admin/products/bulk/images", "POST", form);
          const name = res?.response?.imageName;
          if (!name) throw new Error(res?.message || "Image upload failed");
          storedImages.current.set(job.key, { file: job.file, name });
        } catch (e) {
          failures.push(`row ${job.rowNumber} ${job.file.name} (${e?.message || "failed"})`);
        }
        done++;
        setProgress(`Uploading images ${done} of ${pending.length}…`);
      }
    };
    if (pending.length) setProgress(`Uploading images 0 of ${pending.length}…`);
    await Promise.all(Array.from({ length: IMAGE_UPLOADS_AT_ONCE }, worker));
    if (failures.length) {
      const more = failures.length > 5 ? ` and ${failures.length - 5} more` : "";
      throw new Error(
        `${failures.length} image(s) could not be uploaded, so no rows were saved: ${failures.slice(0, 5).join("; ")}${more}. Click Upload to try again.`
      );
    }
  };

  const upload = async () => {
    if (!validRows.length) return;
    setBusy(true);
    setError("");
    try {
      await uploadImages();
      setProgress("Saving rows…");
      // eslint-disable-next-line no-unused-vars
      const strip = ({ errors, images, imagePaths, imageFiles: files, imageErrors, ...rest }) => ({
        ...rest,
        imageNames: files.map((_, i) => storedImages.current.get(`${rest.rowNumber}:${i}`).name),
      });
      let body;
      if (mode === "stock") {
        body = {
          stockDate,
          supplierId: supplierId ? Number(supplierId) : null,
          defaultAccountToCredit: defaultCredit || null,
          defaultAccountToDebit: defaultDebit || null,
          createMissing,
          rows: validRows.map(strip),
        };
      } else {
        body = {
          supplierId: supplierId ? Number(supplierId) : null,
          createMissingCategories: createMissing,
          rows: validRows.map(strip),
        };
      }
      const res = await apiRequest(tpl.endpoint, "POST", body);
      if (res?.status && res.status >= 400) {
        throw new Error(res.message || "Upload failed");
      }
      const result = res?.response || res?.data;
      setResults(result);
      setInfo(res?.message || "Upload finished");
      if (onUploaded) onUploaded(result);
    } catch (e) {
      setError(e?.message || "Upload failed");
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  // Rows as displayed: parsed rows merged with the server outcome for that row.
  const display = useMemo(() => {
    const byRow = new Map((results?.rows || []).map((r) => [r.rowNumber, r]));
    return checkedRows.map((r) => {
      if (r.errors.length) return { ...r, status: "INVALID", message: r.errors.join("; ") };
      if (r.imageErrors.length) return { ...r, status: "IMAGE", message: r.imageErrors.join("; ") };
      const s = byRow.get(r.rowNumber);
      return s ? { ...r, status: s.status, message: s.message, productCode: r.productCode || s.productCode } : r;
    });
  }, [checkedRows, results]);

  const downloadResults = () => {
    const data = display.map((r) => {
      const o = { Row: r.rowNumber };
      tpl.columns.forEach((c) => {
        if (c.key && !c.computed) o[c.header] = r[c.key] ?? "";
      });
      o.Status = (r.status === "IMAGE" ? "IMAGE NEEDED" : r.status) || "NOT SENT";
      o.Message = r.message || "";
      return o;
    });
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Upload Result");
    XLSX.writeFile(wb, tpl.fileName.replace(".xlsx", " - Result.xlsx"));
  };

  if (!isOpen) return null;

  const previewCols = tpl.columns.filter((c) => c.key && c.preview !== false);
  const label = { fontSize: "1.2rem", fontWeight: 600, textTransform: "uppercase", color: colors.text, marginBottom: 4, display: "block" };
  const input = { width: "100%", padding: "0.6rem 0.75rem", border: `1px solid ${colors.border}`, borderRadius: 6, fontSize: "1.3rem", boxSizing: "border-box", background: colors.white };
  const btn = (primary, disabled) => ({
    padding: "0.6rem 1.1rem",
    borderRadius: 6,
    border: `1px solid ${colors.primary}`,
    background: primary ? colors.primary : colors.white,
    color: primary ? colors.white : colors.primary,
    fontWeight: 600,
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.55 : 1,
    fontSize: "1.3rem",
  });

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 2000, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div onClick={handleClose} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.45)" }} />
      <div style={{ position: "relative", background: colors.white, borderRadius: 12, width: "min(1200px, 96vw)", maxHeight: "92vh", overflow: "auto", padding: "1.5rem 2rem", boxSizing: "border-box" }}>
        <button type="button" onClick={handleClose} aria-label="Close" style={{ position: "absolute", top: 16, right: 20, width: 34, height: 34, borderRadius: "50%", border: "none", background: colors.primary, color: colors.white, fontSize: "1.3rem", cursor: "pointer" }}>
          ×
        </button>

        <p style={{ margin: 0, color: colors.muted, fontSize: "1.2rem", textTransform: "uppercase", letterSpacing: 1 }}>Inventory Setup</p>
        <h2 style={{ margin: "0.25rem 0 0.25rem", color: colors.primary, textTransform: "uppercase", fontWeight: 700 }}>{tpl.title}</h2>
        <p style={{ margin: "0 0 0.75rem", color: colors.muted, fontSize: "1.3rem", lineHeight: 1.5 }}>{tpl.subtitle}</p>
        {mode === "stock" && (
          <div style={{ marginBottom: "0.75rem" }}>
            <BranchBadge />
          </div>
        )}

        {error && <div className="alert alert-danger" style={{ marginBottom: "0.75rem", fontSize: "1.3rem" }}>{error}</div>}
        {info && !error && <div className="alert alert-info" style={{ marginBottom: "0.75rem", fontSize: "1.3rem" }}>{info}</div>}

        {/* Step 1 + options */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "1rem", marginBottom: "1rem", padding: "1rem", background: colors.bg, borderRadius: 8 }}>
          <div>
            <span style={label}>1. Template</span>
            <button type="button" onClick={downloadTemplate} disabled={busy} style={{ ...btn(false, busy), width: "100%" }}>
              Download template
            </button>
          </div>
          <div>
            <span style={label}>Supplier / seller</span>
            <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} style={input}>
              {suppliers.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {(s.supplierId ? `${s.supplierId} - ` : "") + (s.customerName || s.contactName || `Supplier ${s.id}`)}
                  {defaultSupplier && String(s.id) === String(defaultSupplier.id) ? " (default)" : ""}
                </option>
              ))}
            </select>
          </div>
          {mode === "stock" && (
            <>
              <div>
                <span style={label}>Stock date</span>
                <input type="date" value={stockDate} onChange={(e) => setStockDate(e.target.value)} style={input} />
              </div>
              <div>
                <span style={label}>Default account credit</span>
                <input value={defaultCredit} onChange={(e) => setDefaultCredit(e.target.value)} placeholder="Used when the row is blank" style={input} />
              </div>
              <div>
                <span style={label}>Default account debit</span>
                <input value={defaultDebit} onChange={(e) => setDefaultDebit(e.target.value)} placeholder="Used when the row is blank" style={input} />
              </div>
            </>
          )}
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "1.3rem", cursor: "pointer" }}>
              <input type="checkbox" checked={createMissing} onChange={(e) => setCreateMissing(e.target.checked)} style={{ width: "auto", flex: "0 0 auto" }} />
              {mode === "stock" ? "Create products / categories that don't exist yet" : "Create categories / sub-categories that don't exist yet"}
            </label>
          </div>
        </div>

        {/* Step 2 */}
        <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap", marginBottom: "1rem" }}>
          <span style={{ ...label, marginBottom: 0 }}>2. Filled sheet</span>
          <input ref={fileInput} type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} style={{ display: "none" }} />
          <button type="button" onClick={() => fileInput.current?.click()} disabled={busy} style={btn(false, busy)}>
            {fileName ? "Choose another file" : "Choose file"}
          </button>
          {fileName && <span style={{ color: colors.muted }}>{fileName}</span>}
          {rows.length > 0 && (
            <button type="button" onClick={reset} disabled={busy} style={{ ...btn(false, busy), borderColor: colors.border, color: colors.muted }}>
              Clear
            </button>
          )}
          <div style={{ flex: 1 }} />
          {results && (
            <button type="button" onClick={downloadResults} style={btn(false, false)}>
              Download results
            </button>
          )}
          <button type="button" onClick={upload} disabled={busy || !validRows.length || !!results} style={btn(true, busy || !validRows.length || !!results)}>
            {busy ? progress || "Working…" : `3. Upload ${validRows.length || ""} row(s)`}
          </button>
        </div>

        {hasImagePaths && !results && (
          <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap", marginBottom: "1rem", padding: "0.75rem 1rem", background: colors.bg, borderRadius: 8 }}>
            <span style={{ ...label, marginBottom: 0 }}>Images</span>
            <input ref={folderInput} type="file" webkitdirectory="" multiple onChange={handleImages} style={{ display: "none" }} />
            <input ref={imagesInput} type="file" accept=".jpg,.jpeg,.png,.webp" multiple onChange={handleImages} style={{ display: "none" }} />
            <button type="button" onClick={() => folderInput.current?.click()} disabled={busy} style={btn(false, busy)}>
              Choose image folder
            </button>
            <button type="button" onClick={() => imagesInput.current?.click()} disabled={busy} style={btn(false, busy)}>
              Choose image files
            </button>
            <span style={{ color: missingImages ? colors.warn : colors.success }}>
              {missingImages
                ? `${missingImages} row(s) still need images. Select the folder that holds the images named in the sheet; rows without them are not uploaded.`
                : "All images found"}
            </span>
          </div>
        )}

        {results && (
          <div style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap", marginBottom: "0.75rem", fontWeight: 600 }}>
            <span style={{ color: colors.success }}>Created: {results.created}</span>
            <span style={{ color: colors.primary }}>Updated: {results.updated}</span>
            <span style={{ color: colors.warn }}>Skipped: {results.skipped}</span>
            <span style={{ color: colors.danger }}>Failed: {results.failed}</span>
            <span style={{ color: colors.muted, fontWeight: 400 }}>Lodged to: {results.supplierName}</span>
          </div>
        )}

        {display.length > 0 && (
          <div style={{ overflowX: "auto", border: `1px solid ${colors.border}`, borderRadius: 8 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "1.2rem" }}>
              <thead>
                <tr style={{ background: colors.primary, color: colors.white }}>
                  <th style={{ padding: "0.5rem", textAlign: "left" }}>Row</th>
                  {previewCols.map((c) => (
                    <th key={c.key} style={{ padding: "0.5rem", textAlign: c.numeric ? "right" : "left", whiteSpace: "nowrap" }}>{c.header}</th>
                  ))}
                  <th style={{ padding: "0.5rem", textAlign: "left" }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {display.map((r) => (
                  <tr key={r.rowNumber} style={{ borderTop: `1px solid ${colors.border}`, background: r.status === "INVALID" || r.status === "FAILED" ? "#fff5f5" : undefined }}>
                    <td style={{ padding: "0.45rem 0.5rem", color: colors.muted }}>{r.rowNumber}</td>
                    {previewCols.map((c) => (
                      <td key={c.key} style={{ padding: "0.45rem 0.5rem", textAlign: c.numeric ? "right" : "left", whiteSpace: "nowrap" }}>
                        {fmt(c.format ? c.format(r) : c.computed ? c.computed(r) : r[c.key])}
                      </td>
                    ))}
                    <td style={{ padding: "0.45rem 0.5rem", minWidth: 220 }}>
                      {r.status ? (
                        <>
                          <strong style={{ color: STATUS_COLORS[r.status] || colors.text }}>{r.status === "INVALID" ? "FIX IN SHEET" : r.status === "IMAGE" ? "IMAGE NEEDED" : r.status}</strong>
                          {r.message && <div style={{ color: colors.muted }}>{r.message}</div>}
                        </>
                      ) : (
                        <span style={{ color: colors.muted }}>Ready</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

BulkUploadModal.propTypes = {
  mode: PropTypes.oneOf(["stock", "product"]).isRequired,
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onUploaded: PropTypes.func,
};

export default BulkUploadModal;
