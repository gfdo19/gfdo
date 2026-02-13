/**
 * Convert Google Drive URLs to a format that works for direct image embedding.
 * Google Drive `uc?id=` URLs redirect and get blocked by CORS.
 * Using `thumbnail?id=` or `lh3.googleusercontent.com/d/` works better.
 */
export function getDriveImageUrl(url: string): string {
  if (!url) return "";
  
  // Extract file ID from various Google Drive URL formats
  let fileId = "";
  
  // Format: https://drive.google.com/uc?id=FILE_ID
  const ucMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (ucMatch) fileId = ucMatch[1];
  
  // Format: https://drive.google.com/file/d/FILE_ID/...
  if (!fileId) {
    const fileMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch) fileId = fileMatch[1];
  }
  
  // Format: https://drive.google.com/open?id=FILE_ID
  if (!fileId) {
    const openMatch = url.match(/open\?id=([a-zA-Z0-9_-]+)/);
    if (openMatch) fileId = openMatch[1];
  }
  
  if (fileId) {
    return `https://lh3.googleusercontent.com/d/${fileId}`;
  }
  
  // Not a Drive URL, return as-is
  return url;
}
