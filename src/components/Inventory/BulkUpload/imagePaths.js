// Image paths typed in the sheet's Images column.
//
// A web page cannot open a file from a typed path, so the user also selects the
// folder (or files) holding the images, and each path is matched to one of those.

export const MAX_IMAGES = 3; // a product has three image slots
const MAX_IMAGE_BYTES = 9.5 * 1024 * 1024; // the backend accepts 10MB per request
const IMAGE_TYPES = /\.(jpe?g|png|webp)$/i;

/** Split a cell on commas. Quoted paths (Windows "Copy as path") may contain commas. */
export const parseImagePaths = (text) =>
  [...String(text ?? "").matchAll(/\s*"([^"]*)"\s*|[^,\n]+/g)]
    .map((m) => (m[1] !== undefined ? m[1] : m[0]).trim())
    .filter(Boolean);

/** Problems visible from the sheet alone, before any image is selected. */
export const validateImagePaths = (paths) => {
  const e = [];
  if (paths.length > MAX_IMAGES) e.push(`At most ${MAX_IMAGES} images per product`);
  paths.forEach((p) => {
    if (/^https?:/i.test(p)) e.push(`Web links are not supported, use a file path: ${p}`);
    else if (!IMAGE_TYPES.test(p)) e.push(`Image must be .jpg, .jpeg, .png or .webp: ${p}`);
  });
  return e;
};

const segments = (path) =>
  path
    .normalize("NFC")
    .toLowerCase()
    .split(/[\\/]+/)
    .filter((s) => s && s !== ".");

const filePath = (file) => file.webkitRelativePath || file.name;

/** Add newly selected files to those already selected, dropping repeats and non-images. */
export const mergeImageFiles = (current, added) => {
  const byKey = new Map();
  [...current, ...added].forEach((f) => {
    if (IMAGE_TYPES.test(f.name)) byKey.set(`${filePath(f)}|${f.size}|${f.lastModified}`, f);
  });
  return [...byKey.values()];
};

/** Index the selected files by file name, for matchImages. */
export const indexImageFiles = (files) => {
  const index = new Map();
  files.forEach((file) => {
    const segs = segments(filePath(file));
    const name = segs[segs.length - 1];
    if (!index.has(name)) index.set(name, []);
    index.get(name).push({ file, segs });
  });
  return index;
};

const commonTail = (a, b) => {
  let n = 0;
  while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
  return n;
};

/**
 * Match sheet paths to selected files. A file matches when its path and the sheet's
 * agree from the file name upwards for as long as both go, so "C:\pics\tv\front.jpg"
 * matches tv/front.jpg but never fridge/front.jpg.
 */
export const matchImages = (paths, index) => {
  const files = [];
  const errors = [];
  paths.forEach((path) => {
    const want = segments(path);
    const hits = (index.get(want[want.length - 1]) || [])
      .map((c) => ({ file: c.file, score: commonTail(want, c.segs), need: Math.min(want.length, c.segs.length) }))
      .filter((c) => c.score === c.need);
    const best = Math.max(0, ...hits.map((h) => h.score));
    const top = hits.filter((h) => h.score === best);
    if (!top.length) {
      errors.push(`Image not found in the selected images: ${path}`);
    } else if (top.length > 1) {
      errors.push(`${top.length} selected images match "${path}". Include the folder name in the path`);
    } else if (top[0].file.size > MAX_IMAGE_BYTES) {
      errors.push(`Image is larger than 9.5MB: ${path}`);
    } else {
      files.push(top[0].file);
    }
  });
  return { files, errors };
};
