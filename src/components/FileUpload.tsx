import { useState, useRef } from "react";
import { Upload, X, Loader2, Image as ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { uploadFile, sheetsCall } from "@/lib/googleSheets";
import { getFileStorage, getBackendType } from "@/lib/backendService";
import { useToast } from "@/hooks/use-toast";

interface FileUploadProps {
  label: string;
  currentUrl?: string;
  onUploadComplete: (url: string) => void;
  memberId: string;
  fileType: "photo" | "nid" | "nomineeNid" | "agreement" | "receipt" | "payment-proof" | "withdrawalApp";
  disabled?: boolean;
}

const FileUpload = ({
  label,
  currentUrl,
  onUploadComplete,
  memberId,
  fileType,
  disabled = false,
}: FileUploadProps) => {
  const [isUploading, setIsUploading] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file
    if (!file.type.startsWith("image/") && file.type !== "application/pdf") {
      toast({
        title: "ত্রুটি",
        description: "শুধুমাত্র ছবি বা PDF ফাইল আপলোড করা যাবে।",
        variant: "destructive",
      });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: "ত্রুটি",
        description: "ফাইলের আকার ৫MB এর বেশি হতে পারবে না।",
        variant: "destructive",
      });
      return;
    }

    // Show preview
    if (file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = (ev) => setPreview(ev.target?.result as string);
      reader.readAsDataURL(file);
    }

    // Upload
    setIsUploading(true);
    try {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const base64 = (ev.target?.result as string).split(",")[1];
          const storageType = getFileStorage();
          const backendType = getBackendType();
          
          let result: { url: string };
          
          if (storageType === "google_drive") {
            // Always use Google Sheets/Drive for file upload regardless of backend
            result = await sheetsCall<{ url: string }>("uploadFile", {
              base64Data: base64,
              fileName: file.name,
              mimeType: file.type,
              memberId,
              fileType,
            });
          } else {
            // Use current backend (MySQL server)
            result = await uploadFile(
              base64,
              file.name,
              file.type,
              memberId,
              fileType
            );
          }
          
          onUploadComplete(result.url);
          toast({
            title: "সফল",
            description: `ফাইল ${storageType === "google_drive" ? "Google Drive" : "সার্ভারে"} আপলোড হয়েছে।`,
          });
        } catch (error) {
          toast({
            title: "ত্রুটি",
            description:
              error instanceof Error
                ? error.message
                : "ফাইল আপলোড ব্যর্থ হয়েছে।",
            variant: "destructive",
          });
          setPreview(null);
        } finally {
          setIsUploading(false);
        }
      };
      reader.readAsDataURL(file);
    } catch {
      setIsUploading(false);
    }
  };

  const displayUrl = preview || currentUrl;

  return (
    <div className="space-y-2">
      <Label className="text-sm font-medium">{label}</Label>

      {/* Preview */}
      {displayUrl && (
        <div className="relative w-full rounded-lg border border-border overflow-hidden bg-muted">
          <img
            src={displayUrl}
            alt={label}
            className="w-full h-40 object-cover"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
          {!isUploading && (
            <button
              onClick={() => {
                setPreview(null);
                onUploadComplete("");
              }}
              className="absolute top-2 right-2 bg-destructive text-destructive-foreground rounded-full p-1"
              type="button"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      {/* Upload button */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf"
        onChange={handleFileSelect}
        className="hidden"
        disabled={disabled || isUploading}
      />
      <Button
        type="button"
        variant="outline"
        className="w-full"
        disabled={disabled || isUploading}
        onClick={() => fileInputRef.current?.click()}
      >
        {isUploading ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            আপলোড হচ্ছে...
          </>
        ) : (
          <>
            {displayUrl ? (
              <ImageIcon className="h-4 w-4 mr-2" />
            ) : (
              <Upload className="h-4 w-4 mr-2" />
            )}
            {displayUrl ? "পরিবর্তন করুন" : "আপলোড করুন"}
          </>
        )}
      </Button>
    </div>
  );
};

export default FileUpload;
