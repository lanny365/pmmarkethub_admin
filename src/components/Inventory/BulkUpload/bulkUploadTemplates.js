import * as XLSX from "xlsx";
import { parseImagePaths, validateImagePaths } from "./imagePaths";

// Column definitions for the two upload templates, plus the code that writes the
// template workbook and reads a filled one back.
//
// Headers are matched loosely when reading (case, spaces, punctuation ignored, and
// the common "Cartegory" spelling accepted), so older copies of the sheet still load.

const TEMPLATE_ROWS = 500; // rows pre-filled with the Total Balance formula

const norm = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/cartegory/g, "category")
    .replace(/[^a-z0-9]/g, "");

const toText = (v) => {
  if (v === null || v === undefined) return "";
  return String(v).trim();
};

const toNumber = (v) => {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : NaN;
  const cleaned = String(v).replace(/[,₦$\s]/g, "");
  if (cleaned === "") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
};

const OPENING_STOCK_COLUMNS = [
  { header: "S/N", aliases: ["sn", "serialno", "serialnumber"], width: 6, preview: false },
  { header: "Product", key: "productName", aliases: ["product", "productname", "item", "itemname"], width: 32, type: "text" },
  { header: "SUB-Category", key: "subCategory", aliases: ["subcategory"], width: 22, type: "text" },
  { header: "Category", key: "category", aliases: ["category"], width: 22, type: "text" },
  { header: "Quantity", key: "quantity", aliases: ["quantity", "qty"], width: 12, type: "int", numeric: true },
  { header: "Unit Price", key: "unitPrice", aliases: ["unitprice", "costprice", "cost", "price"], width: 14, type: "number", numeric: true },
  { header: "Selling Price", key: "sellingPrice", aliases: ["sellingprice", "saleprice"], width: 14, type: "number", numeric: true },
  {
    header: "Total Balance",
    aliases: ["totalbalance", "total", "amount"],
    width: 16,
    numeric: true,
    key: "totalBalance",
    computed: (r) => (r.quantity != null && r.unitPrice != null ? r.quantity * r.unitPrice : ""),
    formula: (n) => `IF(OR(E${n}="",F${n}=""),"",E${n}*F${n})`,
  },
  { header: "Account Credit", key: "accountToCredit", aliases: ["accountcredit", "accounttocredit", "creditaccount", "credit"], width: 18, type: "text" },
  { header: "Account Debit", key: "accountToDebit", aliases: ["accountdebit", "accounttodebit", "debitaccount", "debit"], width: 18, type: "text" },
  { header: "Product Code (optional)", key: "productCode", aliases: ["productcode", "productcodeoptional", "code", "sku"], width: 22, type: "text" },
  { header: "Description (optional)", key: "description", aliases: ["description", "descriptionoptional"], width: 30, type: "text", preview: false },
  { header: "Images (optional)", key: "images", aliases: ["images", "image", "imagesoptional", "imagepath", "imagepaths", "productimages"], width: 60, type: "text", format: (r) => (r.imagePaths.length ? `${r.imagePaths.length} image(s)` : "") },
];

const PRODUCT_COLUMNS = [
  { header: "S/N", aliases: ["sn", "serialno", "serialnumber"], width: 6, preview: false },
  { header: "Product Name", key: "productName", aliases: ["productname", "product", "name", "itemname"], width: 32, type: "text" },
  { header: "Category", key: "category", aliases: ["category"], width: 22, type: "text" },
  { header: "SUB-Category", key: "subCategory", aliases: ["subcategory"], width: 22, type: "text" },
  { header: "Cost Price", key: "costPrice", aliases: ["costprice", "unitprice", "cost"], width: 14, type: "number", numeric: true },
  { header: "Selling Price", key: "sellingPrice", aliases: ["sellingprice", "saleprice", "price"], width: 14, type: "number", numeric: true },
  { header: "Quantity", key: "quantity", aliases: ["quantity", "qty", "openingquantity"], width: 12, type: "int", numeric: true },
  { header: "Manufacturer", key: "manufacturer", aliases: ["manufacturer", "manufacturername", "brand"], width: 20, type: "text" },
  { header: "Weight (kg)", key: "weightKg", aliases: ["weightkg", "weight"], width: 12, type: "number", numeric: true },
  { header: "Description", key: "description", aliases: ["description", "productdescription"], width: 40, type: "text", preview: false },
  { header: "Images", key: "images", aliases: ["images", "image", "imagesoptional", "imagepath", "imagepaths", "productimages"], width: 60, type: "text", format: (r) => (r.imagePaths.length ? `${r.imagePaths.length} image(s)` : "") },
];

const validateStockRow = (r) => {
  const e = [];
  if (!r.productName && !r.productCode) e.push("Product is required");
  if (r.quantity == null) e.push("Quantity is required");
  else if (Number.isNaN(r.quantity) || !Number.isInteger(r.quantity) || r.quantity <= 0) e.push("Quantity must be a whole number above 0");
  if (r.unitPrice == null) e.push("Unit price is required");
  else if (Number.isNaN(r.unitPrice) || r.unitPrice < 0) e.push("Unit price must be a number");
  if (r.sellingPrice != null && (Number.isNaN(r.sellingPrice) || r.sellingPrice < 0)) e.push("Selling price must be a number");
  return e;
};

const validateProductRow = (r) => {
  const e = [];
  if (!r.productName) e.push("Product name is required");
  if (!r.category) e.push("Category is required");
  if (!r.subCategory) e.push("Sub-category is required");
  if (r.sellingPrice == null) e.push("Selling price is required");
  else if (Number.isNaN(r.sellingPrice) || r.sellingPrice < 0) e.push("Selling price must be a number");
  if (r.costPrice != null && (Number.isNaN(r.costPrice) || r.costPrice < 0)) e.push("Cost price must be a number");
  if (r.quantity != null && (Number.isNaN(r.quantity) || !Number.isInteger(r.quantity) || r.quantity < 0)) e.push("Quantity must be a whole number");
  if (r.weightKg != null && (Number.isNaN(r.weightKg) || r.weightKg < 0)) e.push("Weight must be a number");
  return e;
};

const IMAGE_NOTE =
  "JPG, PNG or WEBP, under 9.5MB each. On the upload screen also select the folder that holds the images, so the paths can be matched to the files.";
const IMAGE_EXAMPLE = "C:\\Products\\tv-front.jpg, C:\\Products\\tv-back.jpg";

export const TEMPLATES = {
  stock: {
    title: "Opening Stock Upload",
    subtitle:
      "Upload the stock the company already holds from one sheet. Products that don't exist yet are created and lodged to the selected seller.",
    fileName: "Opening Stock Template.xlsx",
    sheetName: "Opening Stock",
    endpoint: "/users/opening-stock/bulk",
    columns: OPENING_STOCK_COLUMNS,
    validate: validateStockRow,
    instructions: [
      ["OPENING STOCK TEMPLATE — HOW TO FILL"],
      [""],
      ["Fill one row per product on the 'Opening Stock' sheet. Do not rename the header row."],
      [""],
      ["Column", "Required", "Notes"],
      ["S/N", "No", "Serial number, for your own reference."],
      ["Product", "Yes*", "Product name. Matched to existing products (case-insensitive). If not found, a new product is created."],
      ["SUB-Category", "Yes for new products", "Must belong to the Category on the same row. Created if missing (when that option is ticked)."],
      ["Category", "Yes for new products", "Created if missing (when that option is ticked)."],
      ["Quantity", "Yes", "Whole number of units on hand, above 0."],
      ["Unit Price", "Yes", "Cost price per unit."],
      ["Selling Price", "No", "Selling price per unit. Used for new products, or products with no price yet."],
      ["Total Balance", "No", "Calculated automatically (Quantity × Unit Price). Ignored on upload."],
      ["Account Credit", "No", "GL account to credit. Falls back to the default on the upload screen, then the supplier's GL."],
      ["Account Debit", "No", "GL account to debit. Falls back to the default on the upload screen."],
      ["Product Code (optional)", "No*", "e.g. PM-PD-0001. When filled, the product is matched by code instead of name."],
      ["Description (optional)", "No", "Free text stored on the stock record."],
      ["Images (optional)", "No", "Up to 3 image paths separated by commas, main image first. Used for new products, or products with no image yet."],
      ["", "", IMAGE_NOTE],
      [""],
      ["* Either Product or Product Code is required."],
      ["If the product already has stock at the branch, the quantity is ADDED to it — do not upload the same sheet twice."],
      ["See the 'Products' and 'Categories' sheets for names already in the system."],
      [""],
      ["Example row:"],
      ["S/N", "Product", "SUB-Category", "Category", "Quantity", "Unit Price", "Selling Price", "Total Balance", "Account Credit", "Account Debit", "Product Code (optional)", "Description (optional)", "Images (optional)"],
      [1, "Samsung 43\" Smart TV", "Televisions", "Electronics", 10, 250000, 320000, 2500000, "Opening Balance Equity", "Inventory", "", "", IMAGE_EXAMPLE],
    ],
  },
  product: {
    title: "Product Upload",
    subtitle:
      "Create many products at once from one sheet. Products are lodged to the selected seller (the default seller unless you pick another). Names that already exist are skipped.",
    fileName: "Product Upload Template.xlsx",
    sheetName: "Products",
    endpoint: "/admin/products/bulk",
    columns: PRODUCT_COLUMNS,
    validate: validateProductRow,
    instructions: [
      ["PRODUCT UPLOAD TEMPLATE — HOW TO FILL"],
      [""],
      ["Fill one row per product on the 'Products' sheet. Do not rename the header row."],
      [""],
      ["Column", "Required", "Notes"],
      ["S/N", "No", "Serial number, for your own reference."],
      ["Product Name", "Yes", "Must be unique. A row whose name already exists is skipped."],
      ["Category", "Yes", "Created if missing (when that option is ticked)."],
      ["SUB-Category", "Yes", "Must belong to the Category on the same row. Created if missing (when that option is ticked)."],
      ["Cost Price", "No", "What the item is bought for."],
      ["Selling Price", "Yes", "Price the item is sold for."],
      ["Quantity", "No", "Units on hand. Recorded as opening stock at central/HQ. Leave blank or 0 if you'll upload opening stock separately."],
      ["Manufacturer", "No", "Brand / manufacturer name."],
      ["Weight (kg)", "No", "Used for delivery fee calculation."],
      ["Description", "No", "Up to 2000 characters."],
      ["Images", "No", "Up to 3 image paths separated by commas, main image first."],
      ["", "", IMAGE_NOTE],
      [""],
      ["See the 'Categories' sheet for category / sub-category names already in the system."],
      [""],
      ["Example row:"],
      ["S/N", "Product Name", "Category", "SUB-Category", "Cost Price", "Selling Price", "Quantity", "Manufacturer", "Weight (kg)", "Description", "Images"],
      [1, "Samsung 43\" Smart TV", "Electronics", "Televisions", 250000, 320000, 10, "Samsung", 8.5, "43-inch Full HD smart TV", IMAGE_EXAMPLE],
    ],
  },
};

const autoWidth = (rows) => {
  const widths = [];
  rows.forEach((r) =>
    r.forEach((v, i) => {
      widths[i] = Math.min(Math.max(widths[i] || 8, String(v ?? "").length + 2), 80);
    })
  );
  return widths.map((wch) => ({ wch }));
};

/** The blank template, with reference sheets of what already exists. */
export const buildTemplateWorkbook = (mode, { categories = [], products = [] } = {}) => {
  const tpl = TEMPLATES[mode];
  const wb = XLSX.utils.book_new();

  // Main sheet: header row + formula rows for Total Balance.
  const headers = tpl.columns.map((c) => c.header);
  const ws = XLSX.utils.aoa_to_sheet([headers]);
  tpl.columns.forEach((c, ci) => {
    if (!c.formula) return;
    for (let n = 2; n <= TEMPLATE_ROWS + 1; n++) {
      ws[XLSX.utils.encode_cell({ r: n - 1, c: ci })] = { t: "n", f: c.formula(n) };
    }
  });
  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: TEMPLATE_ROWS, c: headers.length - 1 } });
  ws["!cols"] = tpl.columns.map((c) => ({ wch: c.width || 14 }));
  ws["!freeze"] = { xSplit: 0, ySplit: 1 };
  ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } }) };
  XLSX.utils.book_append_sheet(wb, ws, tpl.sheetName);

  const help = XLSX.utils.aoa_to_sheet(tpl.instructions);
  help["!cols"] = autoWidth(tpl.instructions);
  XLSX.utils.book_append_sheet(wb, help, "Instructions");

  const catRows = [["Category", "SUB-Category"]];
  categories.forEach((c) => {
    const subs = c.subCategories || [];
    if (!subs.length) catRows.push([c.name || c.categoryName || "", ""]);
    subs.forEach((s) => catRows.push([c.name || c.categoryName || "", s.name || s.subCategoryName || ""]));
  });
  const catWs = XLSX.utils.aoa_to_sheet(catRows);
  catWs["!cols"] = autoWidth(catRows);
  XLSX.utils.book_append_sheet(wb, catWs, "Categories");

  if (mode === "stock") {
    const prodRows = [["Product Code", "Product", "Category", "SUB-Category", "Cost Price", "Selling Price"]];
    products.forEach((p) =>
      prodRows.push([
        p.productCode || "",
        p.productName || "",
        p.category?.name || "",
        p.subCategory?.name || "",
        p.costPrice ?? "",
        p.sellingPrice ?? "",
      ])
    );
    const prodWs = XLSX.utils.aoa_to_sheet(prodRows);
    prodWs["!cols"] = autoWidth(prodRows);
    XLSX.utils.book_append_sheet(wb, prodWs, "Products");
  }
  return wb;
};

/**
 * Read a filled template. Finds the sheet + header row that best matches the
 * template's columns, then turns each non-empty row into a typed object with
 * client-side validation errors attached.
 */
export const parseWorkbook = (mode, wb) => {
  const tpl = TEMPLATES[mode];
  const keyed = tpl.columns.filter((c) => c.key && !c.computed);

  // Prefer the template's own sheet name, then any sheet whose header row matches.
  const order = [
    ...wb.SheetNames.filter((n) => norm(n) === norm(tpl.sheetName)),
    ...wb.SheetNames.filter((n) => norm(n) !== norm(tpl.sheetName) && norm(n) !== "instructions"),
  ];

  for (const sheetName of order) {
    const grid = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: "", raw: true });
    for (let h = 0; h < Math.min(grid.length, 10); h++) {
      const headerCells = (grid[h] || []).map(norm);
      const colIndex = {};
      keyed.forEach((c) => {
        const idx = headerCells.findIndex((cell) => cell && c.aliases.includes(cell));
        if (idx >= 0) colIndex[c.key] = idx;
      });
      const required = mode === "stock" ? ["quantity", "unitPrice"] : ["productName", "sellingPrice"];
      const hasProduct = mode === "stock" ? colIndex.productName != null || colIndex.productCode != null : true;
      if (!hasProduct || !required.every((k) => colIndex[k] != null)) continue;

      const rows = [];
      for (let i = h + 1; i < grid.length; i++) {
        const line = grid[i] || [];
        const r = { rowNumber: i + 1 }; // 1-based sheet row, as Excel shows it
        keyed.forEach((c) => {
          const raw = colIndex[c.key] != null ? line[colIndex[c.key]] : "";
          if (c.type === "text") r[c.key] = toText(raw) || null;
          else r[c.key] = toNumber(raw);
        });
        const anyValue = keyed.some((c) => r[c.key] !== null && r[c.key] !== "");
        if (!anyValue) continue; // blank / formula-only rows
        r.imagePaths = parseImagePaths(r.images);
        r.errors = [...tpl.validate(r), ...validateImagePaths(r.imagePaths)];
        rows.push(r);
      }
      if (!rows.length) return { error: `The "${sheetName}" sheet has no filled rows.` };
      return { sheetName, rows };
    }
  }
  return {
    error:
      mode === "stock"
        ? "Couldn't find the header row. The sheet needs at least Product, Quantity and Unit Price columns — download the template to see the layout."
        : "Couldn't find the header row. The sheet needs at least Product Name and Selling Price columns — download the template to see the layout.",
  };
};
