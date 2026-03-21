import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

/** Convert URL-safe base64 to Uint8Array */
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

/** Sign with ECDSA P-256 for VAPID */
async function createVapidAuthHeader(
  endpoint: string,
  publicKey: string,
  privateKey: string
) {
  const aud = new URL(endpoint).origin;
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;

  const header = { typ: "JWT", alg: "ES256" };
  const payload = {
    aud,
    exp,
    sub: "mailto:push@samiti.app",
  };

  const enc = new TextEncoder();
  const toB64 = (data: Uint8Array) =>
    btoa(String.fromCharCode(...data))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");

  const headerB64 = toB64(enc.encode(JSON.stringify(header)));
  const payloadB64 = toB64(enc.encode(JSON.stringify(payload)));
  const unsignedToken = `${headerB64}.${payloadB64}`;

  // Import private key
  const privKeyBytes = urlBase64ToUint8Array(privateKey);
  const cryptoKey = await crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      x: toB64(urlBase64ToUint8Array(publicKey).slice(1, 33)),
      y: toB64(urlBase64ToUint8Array(publicKey).slice(33, 65)),
      d: toB64(privKeyBytes),
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );

  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      cryptoKey,
      enc.encode(unsignedToken)
    )
  );

  const token = `${unsignedToken}.${toB64(signature)}`;
  return {
    authorization: `vapid t=${token}, k=${publicKey}`,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { samiti_code, title, body, url, target_member_ids } = await req.json();

    if (!samiti_code || !title) {
      return new Response(JSON.stringify({ error: "samiti_code and title required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY")!;
    const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY")!;
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Get subscriptions
    let query = supabase
      .from("push_subscriptions")
      .select("*")
      .eq("samiti_code", samiti_code);

    if (target_member_ids?.length) {
      query = query.in("member_id", target_member_ids);
    }

    const { data: subs, error } = await query;
    if (error) throw error;

    if (!subs?.length) {
      return new Response(JSON.stringify({ sent: 0, message: "No subscriptions found" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let sent = 0;
    let failed = 0;
    const staleEndpoints: string[] = [];

    for (const sub of subs) {
      try {
        const vapidHeaders = await createVapidAuthHeader(
          sub.endpoint,
          VAPID_PUBLIC_KEY,
          VAPID_PRIVATE_KEY
        );

        const pushPayload = JSON.stringify({
          title: `📢 ${title}`,
          body: body || "",
          url: url || "/notifications",
          tag: `samiti-${Date.now()}`,
        });

        const res = await fetch(sub.endpoint, {
          method: "POST",
          headers: {
            ...vapidHeaders,
            "Content-Type": "application/octet-stream",
            "Content-Encoding": "aes128gcm",
            TTL: "86400",
          },
          body: new TextEncoder().encode(pushPayload),
        });

        if (res.status === 201 || res.status === 200) {
          sent++;
        } else if (res.status === 404 || res.status === 410) {
          staleEndpoints.push(sub.endpoint);
          failed++;
        } else {
          failed++;
          console.warn(`Push failed ${res.status} for ${sub.member_id}`);
        }
      } catch (e) {
        failed++;
        console.error("Push send error:", e);
      }
    }

    // Clean up stale subscriptions
    if (staleEndpoints.length) {
      await supabase
        .from("push_subscriptions")
        .delete()
        .in("endpoint", staleEndpoints);
    }

    return new Response(
      JSON.stringify({ sent, failed, cleaned: staleEndpoints.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("send-push error:", e);
    return new Response(JSON.stringify({ error: e.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
