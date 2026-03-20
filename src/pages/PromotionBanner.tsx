import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Plus, Trash2, Image as ImageIcon, GripVertical, Eye, EyeOff, Loader2, Link as LinkIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getBanners, addBanner, updateBanner, deleteBanner, type BannerData } from "@/lib/googleSheets";
import { isAdministrator } from "@/lib/auth";
import FileUpload from "@/components/FileUpload";
import BannerCarousel from "@/components/BannerCarousel";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";

interface BannerItem {
  id: string;
  imageUrl: string;
  title: string;
  link: string;
  order: number;
  active: boolean;
  createdAt: string;
}

const PromotionBanner = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isAdmin = isAdministrator();

  const [newTitle, setNewTitle] = useState("");
  const [newLink, setNewLink] = useState("");
  const [newImageUrl, setNewImageUrl] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const { data: banners = [], isLoading } = useQuery({
    queryKey: ["banners"],
    queryFn: getBanners,
  });

  if (!isAdmin) {
    navigate("/dashboard");
    return null;
  }

  const handleAdd = async () => {
    if (!newImageUrl) {
      toast.error("ব্যানার ইমেজ আপলোড করুন");
      return;
    }

    setIsAdding(true);
    try {
      await addBanner({
        imageUrl: newImageUrl,
        title: newTitle,
        link: newLink,
        order: banners.length + 1,
        active: true,
      });
      await queryClient.invalidateQueries({ queryKey: ["banners"] });
      setNewTitle("");
      setNewLink("");
      setNewImageUrl("");
      setShowAddForm(false);
      toast.success("ব্যানার যোগ করা হয়েছে");
    } catch (err: any) {
      toast.error(err.message || "ব্যানার যোগ করতে ব্যর্থ");
    } finally {
      setIsAdding(false);
    }
  };

  const handleToggleActive = async (banner: BannerItem) => {
    try {
      await updateBanner(banner.id, { active: !banner.active });
      await queryClient.invalidateQueries({ queryKey: ["banners"] });
      toast.success(banner.active ? "ব্যানার লুকানো হয়েছে" : "ব্যানার দৃশ্যমান করা হয়েছে");
    } catch (err: any) {
      toast.error(err.message || "আপডেট ব্যর্থ");
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteBanner(id);
      await queryClient.invalidateQueries({ queryKey: ["banners"] });
      toast.success("ব্যানার মুছে ফেলা হয়েছে");
    } catch (err: any) {
      toast.error(err.message || "মুছতে ব্যর্থ");
    } finally {
      setDeletingId(null);
    }
  };

  const sortedBanners = [...banners].sort((a: BannerItem, b: BannerItem) => (a.order || 0) - (b.order || 0));

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader
        title="প্রমোশন ব্যানার"
        subtitle="সদস্যদের ড্যাশবোর্ডে ব্যানার পরিচালনা করুন"
      />

      <div className="mx-auto max-w-lg px-4 -mt-3">
        {/* Back button */}
        <Button variant="ghost" size="sm" onClick={() => navigate("/dashboard")} className="mb-4 -ml-2">
          <ArrowLeft className="h-4 w-4 mr-1" /> ড্যাশবোর্ডে ফিরুন
        </Button>

        {/* Preview */}
        {sortedBanners.length > 0 && (
          <div className="mb-5">
            <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wider">প্রিভিউ</p>
            <BannerCarousel banners={sortedBanners} />
          </div>
        )}

        {/* Add new banner */}
        {!showAddForm ? (
          <Button onClick={() => setShowAddForm(true)} className="w-full mb-5 gap-2">
            <Plus className="h-4 w-4" /> নতুন ব্যানার যোগ করুন
          </Button>
        ) : (
          <div className="rounded-2xl bg-card border border-border/50 p-4 mb-5 shadow-sm animate-fade-in">
            <h3 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-primary" />
              নতুন ব্যানার
            </h3>

            <div className="space-y-3">
              <FileUpload
                label="ব্যানার ইমেজ"
                currentUrl={newImageUrl}
                onUploadComplete={(url) => setNewImageUrl(url)}
                memberId="banner"
                fileType="receipt"
              />

              <div>
                <Label className="text-xs">শিরোনাম (ঐচ্ছিক)</Label>
                <Input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="ব্যানারের শিরোনাম..."
                  className="mt-1"
                />
              </div>

              <div>
                <Label className="text-xs">লিংক (ঐচ্ছিক)</Label>
                <Input
                  value={newLink}
                  onChange={(e) => setNewLink(e.target.value)}
                  placeholder="https://..."
                  className="mt-1"
                />
              </div>

              <div className="flex gap-2">
                <Button onClick={handleAdd} disabled={isAdding || !newImageUrl} className="flex-1 gap-2">
                  {isAdding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  যোগ করুন
                </Button>
                <Button variant="outline" onClick={() => { setShowAddForm(false); setNewImageUrl(""); setNewTitle(""); setNewLink(""); }}>
                  বাতিল
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Banner list */}
        {isLoading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : sortedBanners.length === 0 ? (
          <div className="rounded-2xl bg-card border border-dashed border-border p-8 text-center">
            <ImageIcon className="h-10 w-10 mx-auto text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">কোনো ব্যানার নেই</p>
            <p className="text-xs text-muted-foreground/60 mt-1">উপরের বাটনে ক্লিক করে ব্যানার যোগ করুন</p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              ব্যানার তালিকা ({sortedBanners.length})
            </p>
            {sortedBanners.map((banner: BannerItem, idx: number) => (
              <div
                key={banner.id}
                className={`rounded-xl bg-card border shadow-sm overflow-hidden transition-all ${
                  banner.active ? "border-border/50" : "border-border/30 opacity-60"
                }`}
              >
                <div className="flex items-start gap-3 p-3">
                  <div className="flex-shrink-0 w-20 h-14 rounded-lg overflow-hidden bg-muted">
                    <img
                      src={banner.imageUrl.includes("drive.google.com") ? `https://drive.google.com/thumbnail?id=${banner.imageUrl.match(/[-\w]{25,}/)?.[0]}&sz=w200` : banner.imageUrl}
                      alt={banner.title || `ব্যানার ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">
                      {banner.title || `ব্যানার ${idx + 1}`}
                    </p>
                    {banner.link && (
                      <p className="text-[10px] text-muted-foreground truncate flex items-center gap-1 mt-0.5">
                        <LinkIcon className="h-3 w-3" />
                        {banner.link}
                      </p>
                    )}
                    <div className="flex items-center gap-3 mt-2">
                      <div className="flex items-center gap-1.5">
                        <Switch
                          checked={banner.active}
                          onCheckedChange={() => handleToggleActive(banner)}
                          className="scale-75"
                        />
                        <span className="text-[10px] text-muted-foreground">
                          {banner.active ? "দৃশ্যমান" : "লুকানো"}
                        </span>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => handleDelete(banner.id)}
                        disabled={deletingId === banner.id}
                      >
                        {deletingId === banner.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default PromotionBanner;
