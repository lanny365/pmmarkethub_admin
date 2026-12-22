import { useEffect, useState } from "react";
import { FaPaperclip } from "react-icons/fa";
import { toast } from "react-toastify";
import { careApi, isAttachmentUrl } from "../../lib/careApi";
import "./SupportAttachment.css";

const IMAGE_PATTERN = /\.(jpe?g|png|webp)$/i;

// A support attachment. The file needs the auth header, so it cannot be used as a plain
// src/href: it is fetched as a blob and shown through an object URL. With `preview`,
// images are shown inline; everything else is a download button.
const SupportAttachment = ({ url, preview = false }) => {
  const [imageUrl, setImageUrl] = useState("");
  const [downloading, setDownloading] = useState(false);

  const valid = isAttachmentUrl(url);
  const fileName = String(url || "").split("/").pop();
  const showImage = valid && preview && IMAGE_PATTERN.test(fileName);

  useEffect(() => {
    if (!showImage) return undefined;
    let cancelled = false;
    let objectUrl = "";

    careApi
      .getAttachment(url)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setImageUrl(objectUrl);
      })
      .catch(() => {
        // The download button stays, and reports the error when used.
      });

    return () => {
      cancelled = true;
      setImageUrl("");
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [showImage, url]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const objectUrl = URL.createObjectURL(await careApi.getAttachment(url));
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (error) {
      toast.error(error?.message || "Could not download the file.");
    } finally {
      setDownloading(false);
    }
  };

  if (!valid) return <span>Attachment not available</span>;

  return (
    <button
      type="button"
      className="support-attachment"
      onClick={handleDownload}
      disabled={downloading}
      title={`Download ${fileName}`}
    >
      {imageUrl ? (
        <img src={imageUrl} alt={fileName} />
      ) : (
        <>
          <FaPaperclip /> {downloading ? "Downloading..." : fileName}
        </>
      )}
    </button>
  );
};

export default SupportAttachment;
