import { useState } from "react";
import { Search, Plus, Phone, ChevronRight, Filter } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/PageHeader";
import BottomNav from "@/components/BottomNav";

const mockMembers = [
  { id: 1, name: "রহিম উদ্দিন", phone: "০১৭১১-১২৩৪৫৬", group: "দল-১", paid: true, avatar: "র" },
  { id: 2, name: "করিম হোসেন", phone: "০১৮১২-৩৪৫৬৭৮", group: "দল-২", paid: false, avatar: "ক" },
  { id: 3, name: "আব্দুল মান্নান", phone: "০১৯১৩-৪৫৬৭৮৯", group: "দল-১", paid: true, avatar: "আ" },
  { id: 4, name: "সালাম মিয়া", phone: "০১৬১৪-৫৬৭৮৯০", group: "দল-৩", paid: false, avatar: "স" },
  { id: 5, name: "জহিরুল ইসলাম", phone: "০১৫১৫-৬৭৮৯০১", group: "দল-২", paid: true, avatar: "জ" },
  { id: 6, name: "মোস্তাফিজুর রহমান", phone: "০১৩১৬-৭৮৯০১২", group: "দল-১", paid: true, avatar: "মো" },
  { id: 7, name: "নজরুল ইসলাম", phone: "০১৭১৭-৮৯০১২৩", group: "দল-৩", paid: false, avatar: "ন" },
  { id: 8, name: "ফারুক আহমেদ", phone: "০১৮১৮-৯০১২৩৪", group: "দল-২", paid: true, avatar: "ফ" },
];

const Members = () => {
  const [search, setSearch] = useState("");
  const [activeGroup, setActiveGroup] = useState("সব");

  const filtered = mockMembers.filter((m) => {
    const matchSearch = m.name.includes(search) || m.phone.includes(search);
    const matchGroup = activeGroup === "সব" || m.group === activeGroup;
    return matchSearch && matchGroup;
  });

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader title="সদস্য তালিকা" subtitle={`মোট ${mockMembers.length} জন সদস্য`} />

      <div className="mx-auto max-w-lg px-4 -mt-3">
        {/* Search & Add */}
        <div className="mb-4 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="সদস্য খুঁজুন..."
              className="h-10 pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Button size="icon" className="h-10 w-10 shrink-0">
            <Plus className="h-4 w-4" />
          </Button>
        </div>

        {/* Group Filter */}
        <div className="mb-4 flex gap-2 overflow-x-auto scrollbar-hide">
          {["সব", "দল-১", "দল-২", "দল-৩"].map((g) => (
            <button
              key={g}
              onClick={() => setActiveGroup(g)}
              className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                activeGroup === g
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground"
              }`}
            >
              {g}
            </button>
          ))}
        </div>

        {/* Member List */}
        <div className="space-y-2">
          {filtered.map((member) => (
            <div
              key={member.id}
              className="flex items-center gap-3 rounded-xl bg-card p-3 shadow-sm border border-border/50 animate-fade-in"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full gradient-primary text-sm font-bold text-primary-foreground">
                {member.avatar}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">{member.name}</p>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Phone className="h-3 w-3" />
                  <span>{member.phone}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    member.paid
                      ? "bg-success/10 text-success"
                      : "bg-destructive/10 text-destructive"
                  }`}
                >
                  {member.paid ? "পরিশোধিত" : "বাকি"}
                </span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <BottomNav />
    </div>
  );
};

export default Members;
