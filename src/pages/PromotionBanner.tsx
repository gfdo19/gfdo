import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Plus, Trash2, Image as ImageIcon, GripVertical, Loader2, Link as LinkIcon, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getBanners, addBanner, updateBanner, deleteBanner, type BannerData } from "@/lib/googleSheets";
import { isAdministrator } from "@/lib/auth";
import FileUpload from "@/components/FileUpload";
import BannerCarousel from "@/components/BannerCarousel";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

// ===== Sortable Banner Item =====
function SortableBannerItem({
  banner,
  idx,
  onToggleActive,
  onDelete,
  deletingId,
}: {
  banner: BannerData;
  idx: number;
  onToggleActive: (b: BannerData) => void;
  onDelete: (id: string) => void;
  deletingId: string | null;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: banner.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : undefined,
    opacity: isDragging ? 0.85 : undefined,
  };

  const imgSrc = banner.imageUrl.includes("drive.google.com")
    ? `https://drive.google.com/thumbnail?id=${banner.imageUrl.match(/[-\w]{25,}/)?.[0]}&sz=w200`
    : banner.imageUrl;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-xl bg-card border shadow-sm overflow-hidden transition-colors ${
        banner.active ? "border-border/50" : "border-border/30 opacity-60"
      } ${isDragging ? "shadow-lg ring-2 ring-primary/30" : ""}`}
    >
      <div className="flex items-start gap-2 p-3">
        {/* Drag handle */}
        <button
          {...attributes}
          {...listeners}
          className="flex-shrink-0 mt-1 p-1 rounded text-muted-foreground/50 hover:text-muted-foreground touch-none cursor-grab active:cursor-grabbing"
          aria-label="ক্রম পরিবর্তন করুন"
        >
          <GripVertical className="h-4 w-4" />
        </button>

        <div className="flex-shrink-0 w-20 h-14 rounded-lg overflow-hidden bg-muted">
          <img src={imgSrc} alt={banner.title || `ব্যানার ${idx + 1}`} className="w-full h-full object-cover" />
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
              <Switch checked={banner.active} onCheckedChange={() => onToggleActive(banner)} className="scale-75" />
              <span className="text-[10px] text-muted-foreground">{banner.active ? "দৃশ্যমান" : "লুকানো"}</span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-destructive hover:text-destructive hover:bg-destructive/10"
              onClick={() => onDelete(banner.id)}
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
  );
}

// ===== Main Page =====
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
  const [slideSpeed, setSlideSpeed] = useState<number>(() => {
    const saved = localStorage.getItem("bannerSlideSpeed");
    return saved ? Number(saved) : 5;
  });
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } })
  );

  const { data: banners = [], isLoading } = useQuery({
    queryKey: ["banners"],
    queryFn: getBanners,
  });

  if (!isAdmin) {
    navigate("/dashboard");
    return null;
  }

  const sortedBanners = [...banners].sort((a: BannerData, b: BannerData) => (a.order || 0) - (b.order || 0));

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = sortedBanners.findIndex((b) => b.id === active.id);
    const newIndex = sortedBanners.findIndex((b) => b.id === over.id);
    const reordered = arrayMove(sortedBanners, oldIndex, newIndex);

    // Optimistic update
    queryClient.setQueryData(["banners"], reordered.map((b, i) => ({ ...b, order: i + 1 })));

    // Persist new order
    try {
      await Promise.all(reordered.map((b, i) => updateBanner(b.id, { order: i + 1 })));
      await queryClient.invalidateQueries({ queryKey: ["banners"] });
      toast.success("ক্রম আপডেট হয়েছে");
    } catch {
      await queryClient.invalidateQueries({ queryKey: ["banners"] });
      toast.error("ক্রম আপডেট ব্যর্থ");
    }
  };

  const handleAdd = async () => {
    if (!newImageUrl) { toast.error("ব্যানার ইমেজ আপলোড করুন"); return; }
    setIsAdding(true);
    try {
      await addBanner({ imageUrl: newImageUrl, title: newTitle, link: newLink, order: banners.length + 1, active: true });
      await queryClient.invalidateQueries({ queryKey: ["banners"] });
      setNewTitle(""); setNewLink(""); setNewImageUrl(""); setShowAddForm(false);
      toast.success("ব্যানার যোগ করা হয়েছে");
    } catch (err: any) { toast.error(err.message || "ব্যানার যোগ করতে ব্যর্থ"); }
    finally { setIsAdding(false); }
  };

  const handleToggleActive = async (banner: BannerData) => {
    try {
      await updateBanner(banner.id, { active: !banner.active });
      await queryClient.invalidateQueries({ queryKey: ["banners"] });
      toast.success(banner.active ? "ব্যানার লুকানো হয়েছে" : "ব্যানার দৃশ্যমান করা হয়েছে");
    } catch (err: any) { toast.error(err.message || "আপডেট ব্যর্থ"); }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteBanner(id);
      await queryClient.invalidateQueries({ queryKey: ["banners"] });
      toast.success("ব্যানার মুছে ফেলা হয়েছে");
    } catch (err: any) { toast.error(err.message || "মুছতে ব্যর্থ"); }
    finally { setDeletingId(null); }
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader title="প্রমোশন ব্যানার" subtitle="সদস্যদের ড্যাশবোর্ডে ব্যানার পরিচালনা করুন" />

      <div className="mx-auto max-w-lg px-4 -mt-3">
        <Button variant="ghost" size="sm" onClick={() => navigate("/dashboard")} className="mb-4 -ml-2">
          <ArrowLeft className="h-4 w-4 mr-1" /> ড্যাশবোর্ডে ফিরুন
        </Button>

        {sortedBanners.length > 0 && (
          <div className="mb-5">
            <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wider">প্রিভিউ</p>
            <BannerCarousel banners={sortedBanners} slideInterval={slideSpeed * 1000} />
            <div className="mt-3 rounded-xl bg-card border border-border/50 p-3 shadow-sm">
              <div className="flex items-center gap-2 mb-2">
                <Timer className="h-3.5 w-3.5 text-primary" />
                <span className="text-xs font-semibold text-foreground">অটো-স্লাইড স্পিড</span>
                <span className="ml-auto text-xs font-bold text-primary tabular-nums">{slideSpeed} সেকেন্ড</span>
              </div>
              <Slider
                value={[slideSpeed]}
                onValueChange={([v]) => {
                  setSlideSpeed(v);
                  localStorage.setItem("bannerSlideSpeed", String(v));
                }}
                min={2}
                max={15}
                step={1}
                className="w-full"
              />
              <div className="flex justify-between mt-1">
                <span className="text-[10px] text-muted-foreground">দ্রুত (২স)</span>
                <span className="text-[10px] text-muted-foreground">ধীর (১৫স)</span>
              </div>
            </div>
          </div>
        )}

        {!showAddForm ? (
          <Button onClick={() => setShowAddForm(true)} className="w-full mb-5 gap-2">
            <Plus className="h-4 w-4" /> নতুন ব্যানার যোগ করুন
          </Button>
        ) : (
          <div className="rounded-2xl bg-card border border-border/50 p-4 mb-5 shadow-sm animate-fade-in">
            <h3 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-primary" /> নতুন ব্যানার
            </h3>
            <div className="space-y-3">
              <FileUpload label="ব্যানার ইমেজ" currentUrl={newImageUrl} onUploadComplete={(url) => setNewImageUrl(url)} memberId="banner" fileType="receipt" />
              <div>
                <Label className="text-xs">শিরোনাম (ঐচ্ছিক)</Label>
                <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="ব্যানারের শিরোনাম..." className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">লিংক (ঐচ্ছিক)</Label>
                <Input value={newLink} onChange={(e) => setNewLink(e.target.value)} placeholder="https://..." className="mt-1" />
              </div>
              <div className="flex gap-2">
                <Button onClick={handleAdd} disabled={isAdding || !newImageUrl} className="flex-1 gap-2">
                  {isAdding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} যোগ করুন
                </Button>
                <Button variant="outline" onClick={() => { setShowAddForm(false); setNewImageUrl(""); setNewTitle(""); setNewLink(""); }}>বাতিল</Button>
              </div>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : sortedBanners.length === 0 ? (
          <div className="rounded-2xl bg-card border border-dashed border-border p-8 text-center">
            <ImageIcon className="h-10 w-10 mx-auto text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">কোনো ব্যানার নেই</p>
            <p className="text-xs text-muted-foreground/60 mt-1">উপরের বাটনে ক্লিক করে ব্যানার যোগ করুন</p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              ব্যানার তালিকা ({sortedBanners.length}) — ড্র্যাগ করে ক্রম পরিবর্তন করুন
            </p>
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={sortedBanners.map((b) => b.id)} strategy={verticalListSortingStrategy}>
                <div className="space-y-2">
                  {sortedBanners.map((banner: BannerData, idx: number) => (
                    <SortableBannerItem
                      key={banner.id}
                      banner={banner}
                      idx={idx}
                      onToggleActive={handleToggleActive}
                      onDelete={handleDelete}
                      deletingId={deletingId}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </div>
        )}
      </div>
    </div>
  );
};

export default PromotionBanner;
