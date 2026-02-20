import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Loader2, Save, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getMember, updateMember, isConfigured, getGroups } from "@/lib/googleSheets";
import { useToast } from "@/hooks/use-toast";
import type { Member } from "@/lib/types";
import { DESIGNATION_OPTIONS, MEMBER_STATUS_OPTIONS } from "@/lib/types";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import FileUpload from "@/components/FileUpload";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

const MemberProfileEdit = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const configured = isConfigured();

  // Mock member data for demo
  const mockMember: Member = {
    id: id || "1",
    memberId: "0001",
    name: "রহিম উদ্দিন",
    phone: "০১৭১১-১২৩৪৫৬",
    email: "rahim@example.com",
    photo: "",
    nidCard: "",
    dateOfBirth: "1990-05-15",
    group: "দল-১",
    assignedAdmin: "2",
    nominee: {
      name: "ফাতেমা বেগম",
      phone: "০১৮১২-৩৪৫৬৭৮",
      nidCard: "",
      relationship: "স্ত্রী",
    },
    username: "rahim",
    password: "",
    role: "member",
    avatar: "র",
    joinDate: "2024-01-01",
    active: true,
    agreementPaper: "",
  };

  const { data: member = mockMember, isLoading } = useQuery({
    queryKey: ["member", id],
    queryFn: () => getMember(id!),
    enabled: configured && !!id,
  });

  const { data: groups = [] } = useQuery({
    queryKey: ["groups"],
    queryFn: getGroups,
    enabled: configured,
  });

   const [formData, setFormData] = useState<Partial<Member>>({});

  // Initialize form data when member loads
  const [isInitialized, setIsInitialized] = useState(false);
  if (member && !isInitialized) {
    setFormData({
      name: member.name,
      phone: member.phone,
      email: member.email,
      dateOfBirth: member.dateOfBirth,
      group: member.group,
      memberGroup: member.memberGroup || "",
      designation: member.designation || "সাধারণ সদস্য",
      memberStatus: member.memberStatus || "active",
      shares: member.shares || 1,
      photo: member.photo,
      nidCard: member.nidCard,
      agreementPaper: member.agreementPaper,
      nominee: member.nominee,
      username: member.username,
      password: "",
      addFee: member.addFee,
      addFeeReceipt: member.addFeeReceipt || "",
    });
    setIsInitialized(true);
  }

  const updateMutation = useMutation({
    mutationFn: (data: Partial<Member>) =>
      updateMember(id!, data),
    onSuccess: () => {
      toast({
        title: "সফল",
        description: "প্রোফাইল আপডেট হয়েছে।",
      });
      queryClient.invalidateQueries({ queryKey: ["member", id] });
      navigate(`/members/${id}`);
    },
    onError: (error) => {
      toast({
        title: "ত্রুটি",
        description:
          error instanceof Error ? error.message : "প্রোফাইল আপডেট ব্যর্থ হয়েছে।",
        variant: "destructive",
      });
    },
  });

  const handleInputChange = (
    field: string,
    value: string,
    nested?: string
  ) => {
    if (nested) {
      setFormData((prev) => ({
        ...prev,
        [nested]: {
          ...((prev[nested as keyof typeof prev] as any) || {}),
          [field]: value,
        },
      }));
    } else if (field === "shares") {
      setFormData((prev) => ({ ...prev, shares: parseInt(value) || 1 }));
    } else if (field === "addFee") {
      setFormData((prev) => ({ ...prev, addFee: value ? Number(value) : undefined }));
    } else {
      setFormData((prev) => ({ ...prev, [field]: value }));
    }
  };

  const handleSave = () => {
    if (!formData.name || !formData.phone) {
      toast({
        title: "ত্রুটি",
        description: "নাম এবং ফোন নম্বর আবশ্যক।",
        variant: "destructive",
      });
      return;
    }
    // For admin role, exclude `group` from the update to avoid overwriting managed groups
    const dataToSave = { ...formData };
    if (member.role === "admin") {
      delete dataToSave.group; // দায়িত্বপ্রাপ্ত দল পরিবর্তন হবে না
    }
    // পাসওয়ার্ড খালি থাকলে আপডেট করবে না (আগেরটাই থাকবে)
    if (!dataToSave.password) {
      delete dataToSave.password;
    }
    updateMutation.mutate(dataToSave);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      {/* Header */}
      <div className="gradient-hero px-4 pt-12 pb-16">
        <div className="mx-auto max-w-lg flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="text-primary-foreground/80 hover:text-primary-foreground"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-lg font-bold text-primary-foreground">
            প্রোফাইল সম্পাদনা
          </h1>
        </div>
      </div>

      <div className="mx-auto max-w-lg px-4 -mt-10">
        {/* Alert */}
        {!configured && (
          <Alert variant="destructive" className="mb-4">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Google Apps Script সংযোগ স্থাপন করা হয়নি।
            </AlertDescription>
          </Alert>
        )}

        {/* Form */}
        <div className="rounded-2xl bg-card p-5 shadow-lg border border-border/50 animate-fade-in">
          <Tabs defaultValue="personal" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="personal">ব্যক্তিগত</TabsTrigger>
              <TabsTrigger value="nominee">নমিনি</TabsTrigger>
              <TabsTrigger value="documents">নথিপত্র</TabsTrigger>
            </TabsList>

            {/* Personal Info Tab */}
            <TabsContent value="personal" className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="name" className="text-sm font-medium">
                  পূর্ণ নাম *
                </Label>
                <Input
                  id="name"
                  value={formData.name || ""}
                  onChange={(e) => handleInputChange("name", e.target.value)}
                  className="rounded-lg"
                  disabled={updateMutation.isPending}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone" className="text-sm font-medium">
                  মোবাইল নম্বর *
                </Label>
                <Input
                  id="phone"
                  value={formData.phone || ""}
                  onChange={(e) => handleInputChange("phone", e.target.value)}
                  className="rounded-lg"
                  disabled={updateMutation.isPending}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="email" className="text-sm font-medium">
                  ইমেইল
                </Label>
                <Input
                  id="email"
                  type="email"
                  value={formData.email || ""}
                  onChange={(e) => handleInputChange("email", e.target.value)}
                  className="rounded-lg"
                  disabled={updateMutation.isPending}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="dob" className="text-sm font-medium">
                  জন্ম তারিখ
                </Label>
                <Input
                  id="dob"
                  type="date"
                  value={formData.dateOfBirth || ""}
                  onChange={(e) =>
                    handleInputChange("dateOfBirth", e.target.value)
                  }
                  className="rounded-lg"
                  disabled={updateMutation.isPending}
                />
              </div>

               {/* For admins: show memberGroup selector (their membership group) separately from managed groups */}
               {member.role === "admin" ? (
                 <div className="space-y-2">
                   <Label htmlFor="memberGroup" className="text-sm font-medium">
                     সদস্য হিসেবে দল *
                   </Label>
                   <div className="w-full">
                     <select
                       id="memberGroup"
                       value={formData.memberGroup || ""}
                       onChange={(e) => handleInputChange("memberGroup", e.target.value)}
                       className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                       disabled={updateMutation.isPending}
                     >
                       <option value="">দল নির্বাচন করুন</option>
                       {groups.map((g) => (
                         <option key={g.id} value={g.name}>
                           {g.name}
                         </option>
                       ))}
                     </select>
                   </div>
                   <p className="text-[10px] text-muted-foreground">এটি আপনার নিজস্ব সদস্যপদের দল। দায়িত্বপ্রাপ্ত দল অ্যাডমিন ম্যানেজমেন্ট থেকে পরিবর্তন করুন।</p>
                   {member.group && (
                     <p className="text-[10px] text-primary">দায়িত্বপ্রাপ্ত দল: {member.group}</p>
                   )}
                 </div>
               ) : (
                 <div className="space-y-2">
                   <Label htmlFor="group" className="text-sm font-medium">
                     দল/গ্রুপ *
                   </Label>
                   <div className="w-full">
                     <select
                       id="group"
                       value={formData.group || ""}
                       onChange={(e) => handleInputChange("group", e.target.value)}
                       className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                       disabled={updateMutation.isPending}
                     >
                       <option value="">দল নির্বাচন করুন</option>
                       {groups.map((g) => (
                         <option key={g.id} value={g.name}>
                           {g.name}
                         </option>
                       ))}
                     </select>
                   </div>
                 </div>
               )}

               <div className="space-y-2">
                 <Label htmlFor="designation" className="text-sm font-medium">
                   উপাধি
                 </Label>
                 <div className="w-full">
                   <select
                     id="designation"
                     value={(formData.designation as string) || "সাধারণ সদস্য"}
                     onChange={(e) => handleInputChange("designation", e.target.value)}
                     className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                     disabled={updateMutation.isPending}
                   >
                     {DESIGNATION_OPTIONS.map((d) => (
                       <option key={d} value={d}>{d}</option>
                     ))}
                   </select>
                 </div>
               </div>

               <div className="space-y-2">
                 <Label htmlFor="shares" className="text-sm font-medium">
                   শেয়ার সংখ্যা
                 </Label>
                 <Select
                   value={String((formData.shares as number) || 1)}
                   onValueChange={(v) => handleInputChange("shares", v)}
                   disabled={updateMutation.isPending}
                 >
                   <SelectTrigger><SelectValue /></SelectTrigger>
                   <SelectContent>
                     <SelectItem value="1">১ শেয়ার</SelectItem>
                     <SelectItem value="2">২ শেয়ার</SelectItem>
                     <SelectItem value="3">৩ শেয়ার</SelectItem>
                   </SelectContent>
                 </Select>
                <p className="text-[10px] text-muted-foreground">বেশি শেয়ারে সব চাঁদা গুণিতক হবে</p>
                 </div>

                <div className="space-y-2">
                  <Label htmlFor="memberStatus" className="text-sm font-medium">
                    সদস্যের স্ট্যাটাস
                  </Label>
                  <div className="w-full">
                    <select
                      id="memberStatus"
                      value={(formData.memberStatus as string) || "active"}
                      onChange={(e) => handleInputChange("memberStatus", e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                      disabled={updateMutation.isPending}
                    >
                      {MEMBER_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                  <p className="text-[10px] text-muted-foreground">ইনঅ্যাক্টিভ বা লিভ মেম্বারদের বকেয়া ড্যাশবোর্ডে দেখাবে না</p>
                </div>

                {/* লগইন তথ্য */}
                <div className="space-y-2 pt-2 border-t border-border/30">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">লগইন তথ্য</p>
                  <div className="space-y-2">
                    <Label htmlFor="username" className="text-sm font-medium">ইউজারনেম</Label>
                    <Input
                      id="username"
                      value={(formData.username as string) || ""}
                      onChange={(e) => handleInputChange("username", e.target.value)}
                      className="rounded-lg"
                      placeholder="ইউজারনেম"
                      disabled={updateMutation.isPending}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="password" className="text-sm font-medium">পাসওয়ার্ড</Label>
                    <Input
                      id="password"
                      value={(formData.password as string) || ""}
                      onChange={(e) => handleInputChange("password", e.target.value)}
                      className="rounded-lg"
                      placeholder="নতুন পাসওয়ার্ড দিন"
                      disabled={updateMutation.isPending}
                    />
                  </div>
                </div>

                {/* সদস্য অ্যাড ফি */}
                <div className="space-y-2 pt-2 border-t border-border/30">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">সদস্য অ্যাড ফি</p>
                  <div className="space-y-2">
                    <Label htmlFor="addFee" className="text-sm font-medium">ফি পরিমাণ (৳)</Label>
                    <Input
                      id="addFee"
                      type="number"
                      value={formData.addFee !== undefined && formData.addFee !== null ? String(formData.addFee) : ""}
                      onChange={(e) => handleInputChange("addFee", e.target.value)}
                      className="rounded-lg"
                      placeholder="টাকার পরিমাণ"
                      disabled={updateMutation.isPending}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="addFeeReceipt" className="text-sm font-medium">রিসিপ্ট নম্বর</Label>
                    <Input
                      id="addFeeReceipt"
                      value={(formData.addFeeReceipt as string) || ""}
                      onChange={(e) => handleInputChange("addFeeReceipt", e.target.value)}
                      className="rounded-lg"
                      placeholder="রিসিপ্ট নম্বর লিখুন"
                      disabled={updateMutation.isPending}
                    />
                  </div>
                </div>
            </TabsContent>

            {/* Nominee Info Tab */}
            <TabsContent value="nominee" className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="nomineeName" className="text-sm font-medium">
                  নমিনির নাম
                </Label>
                <Input
                  id="nomineeName"
                  value={formData.nominee?.name || ""}
                  onChange={(e) =>
                    handleInputChange("name", e.target.value, "nominee")
                  }
                  className="rounded-lg"
                  disabled={updateMutation.isPending}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="nomineePhone" className="text-sm font-medium">
                  নমিনির ফোন
                </Label>
                <Input
                  id="nomineePhone"
                  value={formData.nominee?.phone || ""}
                  onChange={(e) =>
                    handleInputChange("phone", e.target.value, "nominee")
                  }
                  className="rounded-lg"
                  disabled={updateMutation.isPending}
                />
              </div>

              <div className="space-y-2">
                <Label
                  htmlFor="nomineeRelationship"
                  className="text-sm font-medium"
                >
                  সম্পর্ক
                </Label>
                <Input
                  id="nomineeRelationship"
                  value={formData.nominee?.relationship || ""}
                  onChange={(e) =>
                    handleInputChange("relationship", e.target.value, "nominee")
                  }
                  className="rounded-lg"
                  disabled={updateMutation.isPending}
                />
              </div>
            </TabsContent>

            {/* Documents Tab */}
            <TabsContent value="documents" className="space-y-4 mt-4">
              <FileUpload
                label="প্রোফাইল ছবি"
                currentUrl={member.photo}
                memberId={member.memberId}
                fileType="photo"
                disabled={updateMutation.isPending}
                onUploadComplete={(url) =>
                  handleInputChange("photo", url)
                }
              />

              <FileUpload
                label="NID কার্ড"
                currentUrl={member.nidCard}
                memberId={member.memberId}
                fileType="nid"
                disabled={updateMutation.isPending}
                onUploadComplete={(url) =>
                  handleInputChange("nidCard", url)
                }
              />

              <FileUpload
                label="নমিনির NID কার্ড"
                currentUrl={member.nomineeNidUrl || member.nominee?.nidCard}
                memberId={member.memberId}
                fileType="nomineeNid"
                disabled={updateMutation.isPending}
                onUploadComplete={(url) => {
                  handleInputChange("nomineeNidUrl", url);
                  handleInputChange("nidCard", url, "nominee");
                }}
              />

              <FileUpload
                  label="এগ্রিমেন্ট পেপার"
                  currentUrl={member.agreementPaper}
                  memberId={member.memberId}
                  fileType="agreement"
                  disabled={updateMutation.isPending}
                  onUploadComplete={(url) =>
                    handleInputChange("agreementPaper", url)
                  }
                />
            </TabsContent>
          </Tabs>

          {/* Action Buttons */}
          <div className="flex gap-2 mt-6">
            <Button
              onClick={() => navigate(-1)}
              variant="outline"
              className="flex-1"
              disabled={updateMutation.isPending}
            >
              বাতিল
            </Button>
            <Button
              onClick={handleSave}
              className="flex-1"
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  সংরক্ষণ করছে...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4 mr-2" />
                  সংরক্ষণ করুন
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MemberProfileEdit;
