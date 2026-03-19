import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// ===== Helper: Call backend API (Google Sheets or MySQL) =====
async function callBackend(
  samiti: {
    script_url: string;
    backend_type: string | null;
    mysql_api_url: string | null;
    mysql_api_token: string | null;
  },
  action: string,
  params: Record<string, unknown> = {}
): Promise<unknown> {
  const useMysql =
    samiti.backend_type === "mysql" && samiti.mysql_api_url && samiti.mysql_api_token;

  if (useMysql) {
    const res = await fetch(samiti.mysql_api_url!, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${samiti.mysql_api_token}`,
      },
      body: JSON.stringify({ action, ...params }),
    });
    if (!res.ok) throw new Error(`MySQL API error ${res.status}`);
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    return data.data ?? data;
  }

  // Google Sheets
  const url = new URL(samiti.script_url);
  url.searchParams.set("action", action);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, typeof v === "string" ? v : JSON.stringify(v));
  }
  const res = await fetch(url.toString(), { redirect: "follow" });
  if (!res.ok) throw new Error(`Sheets API error ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.data ?? data;
}

// ===== Helper: Format phone to BD international =====
function formatPhone(phone: string): string {
  let p = phone.replace(/[\s\-\(\)]/g, "");
  if (p.startsWith("+88")) p = p.slice(1);
  else if (p.startsWith("01")) p = "88" + p;
  else if (!p.startsWith("88")) p = "88" + p;
  return p;
}

// ===== Helper: Replace shortcodes in template =====
function fillTemplate(
  template: string,
  member: Record<string, unknown>,
  orgName: string,
  extras: Record<string, string> = {}
): string {
  const now = new Date();
  const banglaMonths = [
    "জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন",
    "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর",
  ];
  const replacements: Record<string, string> = {
    "{name}": String(member.name || ""),
    "{memberId}": String(member.memberId || member.id || ""),
    "{phone}": String(member.phone || ""),
    "{group}": String(member.memberGroup || member.group || ""),
    "{orgName}": orgName,
    "{date}": now.toLocaleDateString("bn-BD"),
    "{month}": banglaMonths[now.getMonth()],
    "{totalPaid}": extras.totalPaid || "0",
    "{totalDue}": extras.totalDue || "0",
    "{monthlyDue}": extras.monthlyDue || "0",
    "{annualDue}": extras.annualDue || "0",
    "{specialDue}": extras.specialDue || "0",
  };
  let msg = template;
  for (const [key, val] of Object.entries(replacements)) {
    msg = msg.replaceAll(key, val);
  }
  return msg;
}

// ===== Helper: Send a single SMS =====
async function sendSms(
  apiUrl: string,
  apiKey: string,
  senderId: string,
  smsType: string,
  phone: string,
  message: string
): Promise<boolean> {
  try {
    const formattedPhone = formatPhone(phone);
    
    // Universal SMS gateway call (supports smsinbd, greenweb, bulksmsbd, etc.)
    const params = new URLSearchParams();
    params.set("api_key", apiKey);
    params.set("api_token", apiKey);
    params.set("number", formattedPhone);
    params.set("contacts", formattedPhone);
    params.set("smsdata", message);
    params.set("msg", message);
    params.set("message", message);
    params.set("type", smsType === "masking" ? "text" : "text");

    if (senderId) {
      params.set("senderid", senderId);
      params.set("sender_id", senderId);
      params.set("contact_number", senderId);
    }

    const separator = apiUrl.includes("?") ? "&" : "?";
    const fullUrl = `${apiUrl}${separator}${params.toString()}`;

    const res = await fetch(fullUrl);
    const text = await res.text();
    console.log(`SMS to ${formattedPhone}: status=${res.status} response=${text.slice(0, 200)}`);
    return res.ok;
  } catch (err) {
    console.error(`SMS send failed to ${phone}:`, err);
    return false;
  }
}

// ===== Main Handler =====
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Get all registered samitis
    const { data: samitis, error: regError } = await supabase
      .from("samiti_registry")
      .select("*");

    if (regError) throw new Error(`Registry fetch failed: ${regError.message}`);

    const now = new Date();
    const currentDay = now.getDate();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();

    const results: { code: string; sent: number; errors: number; skipped: string }[] = [];

    for (const samiti of samitis || []) {
      try {
        // 1. Get SMS settings
        const smsConfig = (await callBackend(samiti, "getSmsSettings")) as Record<string, unknown>;

        if (!smsConfig || !smsConfig.enabled || !smsConfig.apiUrl || !smsConfig.apiKey) {
          results.push({ code: samiti.code, sent: 0, errors: 0, skipped: "SMS disabled or not configured" });
          continue;
        }

        const rules = (smsConfig.rules as Array<Record<string, unknown>>) || [];
        const scheduledRules = rules.filter(
          (r) =>
            r.enabled &&
            r.trigger === "scheduled" &&
            Number(r.scheduleDay) === currentDay
        );

        // Check time match (within 30 min window)
        const matchingRules = scheduledRules.filter((r) => {
          if (!r.scheduleTime) return currentHour === 9; // default 9 AM
          const [h, m] = String(r.scheduleTime).split(":").map(Number);
          const scheduleMins = h * 60 + m;
          const nowMins = currentHour * 60 + currentMinute;
          return Math.abs(nowMins - scheduleMins) <= 15;
        });

        if (matchingRules.length === 0) {
          results.push({ code: samiti.code, sent: 0, errors: 0, skipped: "No matching schedule" });
          continue;
        }

        // 2. Get members & settings
        const [membersData, settingsData] = await Promise.all([
          callBackend(samiti, "getMembers"),
          callBackend(samiti, "getSettings"),
        ]);
        
        const members = (Array.isArray(membersData) ? membersData : []) as Array<Record<string, unknown>>;
        const settings = (settingsData || {}) as Record<string, unknown>;
        const orgName = String(settings.orgName || samiti.name || "");

        // 3. Get member summary for dues (fetch once)
        const activeMembers = members.filter(
          (m) => (m.memberStatus || "active") === "active" && m.role !== "administrator"
        );

        let sentCount = 0;
        let errorCount = 0;

        for (const rule of matchingRules) {
          const template = String(rule.template || "");
          if (!template) continue;

          // Determine target members
          let targetMembers = activeMembers;
          if (rule.target === "specific_group" && rule.targetGroup) {
            targetMembers = activeMembers.filter(
              (m) => String(m.group || "").includes(String(rule.targetGroup)) || 
                     String(m.memberGroup || "") === String(rule.targetGroup)
            );
          } else if (rule.target === "administrators") {
            targetMembers = members.filter((m) => m.role === "administrator");
          } else if (rule.target === "admins") {
            targetMembers = members.filter((m) => m.role === "admin" || m.role === "administrator");
          }

          for (const member of targetMembers) {
            try {
              // Get member's dues summary
              let totalDue = "0";
              let totalPaid = "0";
              try {
                const summary = (await callBackend(samiti, "getMemberSummary", {
                  memberId: String(member.id),
                })) as Record<string, unknown>;
                totalDue = String(summary.totalDue || 0);
                totalPaid = String(summary.totalPaid || 0);
              } catch {
                // If summary fails, still send with 0
              }

              // Skip paid members if target is due_members
              if (rule.target === "due_members" && Number(totalDue) <= 0) {
                continue;
              }
              // Skip due members if target is paid_members
              if (rule.target === "paid_members" && Number(totalDue) > 0) {
                continue;
              }

              const phone = String(member.phone || "");
              if (!phone || phone.length < 10) continue;

              const message = fillTemplate(template, member, orgName, {
                totalDue,
                totalPaid,
                monthlyDue: totalDue, // simplified
                annualDue: "0",
                specialDue: "0",
              });

              const ok = await sendSms(
                String(smsConfig.apiUrl),
                String(smsConfig.apiKey),
                String(smsConfig.senderId || ""),
                String(smsConfig.smsType || "non-masking"),
                phone,
                message
              );
              if (ok) sentCount++;
              else errorCount++;

              // Rate limiting — 200ms between SMS
              await new Promise((r) => setTimeout(r, 200));
            } catch (err) {
              console.error(`SMS error for member ${member.id}:`, err);
              errorCount++;
            }
          }
        }

        results.push({ code: samiti.code, sent: sentCount, errors: errorCount, skipped: "" });
      } catch (err) {
        console.error(`Samiti ${samiti.code} processing failed:`, err);
        results.push({
          code: samiti.code,
          sent: 0,
          errors: 1,
          skipped: err instanceof Error ? err.message : "Unknown error",
        });
      }
    }

    console.log("SMS Scheduler results:", JSON.stringify(results));

    return new Response(JSON.stringify({ success: true, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("SMS Scheduler fatal error:", err);
    return new Response(
      JSON.stringify({ success: false, error: err instanceof Error ? err.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
