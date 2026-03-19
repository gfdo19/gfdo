import { useState, useRef } from "react";
import { Upload, X, Loader2, Image as ImageIcon, CheckCircle2 } from "lucide-react";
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
  const [progress, setProgress] = useState(0);
  const [uploadPhase, setUploadPhase] = useState<"reading" | "uploading" | "done" | null>(null);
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
      const previewReader = new FileReader();
      previewReader.onload = (ev) => setPreview(ev.target?.result as string);
      previewReader.readAsDataURL(file);
    }

    // Upload with progress
    setIsUploading(true);
    setProgress(0);
    setUploadPhase("reading");

    try {
      const reader = new FileReader();
      
      reader.onprogress = (ev) => {
        if (ev.lengthComputable) {
          // Reading phase: 0-30%
          setProgress(Math.round((ev.loaded / ev.total) * 30));
        }
      };

      reader.onload = async (ev) => {
        try {
          setProgress(30);
          setUploadPhase("uploading");
          
          const base64 = (ev.target?.result as string).split(",")[1];
          const storageType = getFileStorage();

          // Simulate smooth progress during upload (30% → 90%)
          let simulatedProgress = 30;
          const progressInterval = setInterval(() => {
            simulatedProgress += Math.random() * 8 + 2;
            if (simulatedProgress > 90) simulatedProgress = 90;
            setProgress(Math.round(simulatedProgress));
          }, 300);
          
          let result: { url: string };
          
          if (storageType === "google_drive") {
            result = await sheetsCall<{ url: string }>("uploadFile", {
              base64Data: base64,
              fileName: file.name,
              mimeType: file.type,
              memberId,
              fileType,
            });
          } else {
            result = await uploadFile(
              base64,
              file.name,
              file.type,
              memberId,
              fileType
            );
          }
          
          clearInterval(progressInterval);
          setProgress(100);
          setUploadPhase("done");
          
          onUploadComplete(result.url);
          toast({
            title: "সফল",
            description: `ফাইল ${storageType === "google_drive" ? "Google Drive" : "সার্ভারে"} আপলোড হয়েছে।`,
          });
          
          // Reset progress after a brief celebration
          setTimeout(() => {
            setUploadPhase(null);
            setProgress(0);
          }, 1500);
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
          setUploadPhase(null);
          setProgress(0);
        } finally {
          setIsUploading(false);
        }
      };
      reader.readAsDataURL(file);
    } catch {
      setIsUploading(false);
      setUploadPhase(null);
      setProgress(0);
    }
  };

  const displayUrl = preview || currentUrl;

  const phaseLabel = uploadPhase === "reading"
    ? "ফাইল পড়া হচ্ছে..."
    : uploadPhase === "uploading"
    ? "আপলোড হচ্ছে..."
    : uploadPhase === "done"
    ? "আপলোড সম্পন্ন!"
    : "";

  return (
    <div className="space-y-2">
      {label && <Label className="text-sm font-medium">{label}</Label>}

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

      {/* Upload Progress Bar */}
      {uploadPhase && (
        <div className="space-y-1.5 animate-in fade-in duration-300">
          <div className="flex items-center justify-between text-xs">
            <span className={`font-medium flex items-center gap-1 ${uploadPhase === "done" ? "text-emerald-600" : "text-primary"}`}>
              {uploadPhase === "done" && <CheckCircle2 className="h-3 w-3" />}
              {phaseLabel}
            </span>
            <span className="text-muted-foreground font-mono tabular-nums">{progress}%</span>
          </div>
          <div className="relative w-full h-2 rounded-full bg-muted overflow-hidden">
            {/* Animated shimmer background */}
            {uploadPhase !== "done" && (
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-primary/10 to-transparent animate-pulse" />
            )}
            {/* Progress fill */}
            <div
              className={`absolute inset-y-0 left-0 rounded-full transition-all duration-500 ease-out ${
                uploadPhase === "done"
                  ? "bg-gradient-to-r from-emerald-500 to-emerald-400"
                  : "bg-gradient-to-r from-primary to-primary/70"
              }`}
              style={{ width: `${progress}%` }}
            >
              {/* Shine effect on the bar */}
              {uploadPhase !== "done" && (
                <div className="absolute inset-0 overflow-hidden rounded-full">
                  <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/30 to-transparent" />
                </div>
              )}
            </div>
          </div>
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
