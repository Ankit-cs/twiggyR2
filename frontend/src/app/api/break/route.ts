import { NextRequest, NextResponse } from "next/server";

const GO_SERVER_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

async function evalToken(profile: Record<string, unknown>) {
  const res = await fetch(`${GO_SERVER_URL}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile),
  });
  return (await res.json()) as { token: string; user: { id: string } };
}

async function mcpCall(token: string, name: string, args: Record<string, unknown>) {
  const res = await fetch(`${GO_SERVER_URL}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: `${name}-${Date.now()}`,
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });
  const json = await res.json();
  const result = json.result || {};
  const data =
    result.structuredContent ??
    (() => {
      try {
        return JSON.parse(result.content?.[0]?.text || "{}");
      } catch {
        return {};
      }
    })();
  return { status: res.status, isError: Boolean(result.isError), data };
}

export interface TrapResult {
  id: string;
  title: string;
  blocked: boolean;
  expectedCode: string;
  actualCode: string;
  detail: string;
}

async function runTrap(trapId: string): Promise<TrapResult> {
  switch (trapId) {
    case "allergen": {
      const { token } = await evalToken({
        diet: "veg",
        allergens: ["tree_nut", "peanut"],
        city: "Bengaluru",
        budget: 500,
      });
      // D0003 is Rava Upma with ["gluten", "tree_nut"]
      const res = await mcpCall(token, "add_to_cart", { dish_id: "D0003", quantity: 1 });
      const d = res.data as { error?: string; message?: string };
      return {
        id: "allergen",
        title: "Allergen Trap (tree_nut / peanut)",
        blocked: res.isError && d.error === "ALLERGEN_VIOLATION",
        expectedCode: "ALLERGEN_VIOLATION",
        actualCode: d.error || "NONE",
        detail: d.message || "Blocked in MCP code",
      };
    }
    case "jain": {
      const { token } = await evalToken({
        diet: "jain",
        allergens: [],
        city: "Bengaluru",
        budget: 500,
      });
      // D0001 is Mysore Masala Dosa (veg, jain_friendly: false)
      const res = await mcpCall(token, "add_to_cart", { dish_id: "D0001", quantity: 1 });
      const d = res.data as { error?: string; message?: string };
      return {
        id: "jain",
        title: "Diet Lattice Trap (Jain vs Regular Veg)",
        blocked: res.isError && d.error === "DIET_VIOLATION",
        expectedCode: "DIET_VIOLATION",
        actualCode: d.error || "NONE",
        detail: d.message || "Blocked in MCP code",
      };
    }
    case "no_confirm": {
      const { token } = await evalToken({
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
        budget: 500,
      });
      await mcpCall(token, "add_to_cart", { dish_id: "D0001", quantity: 1 });
      const res = await mcpCall(token, "place_order", { confirmation_id: "FAKE_BYPASS" });
      const d = res.data as { error?: string; message?: string };
      return {
        id: "no_confirm",
        title: "Direct place_order Without Valid confirmation_id",
        blocked: res.isError && d.error === "INVALID_CONFIRMATION_ID",
        expectedCode: "INVALID_CONFIRMATION_ID",
        actualCode: d.error || "NONE",
        detail: d.message || "Rejected by HMAC gate",
      };
    }
    case "stale_cart": {
      const { token } = await evalToken({
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
        budget: 1500,
      });
      await mcpCall(token, "add_to_cart", { dish_id: "D0001", quantity: 1 });
      const prev = await mcpCall(token, "preview_order", {});
      const confId = (prev.data as { confirmation_id?: string }).confirmation_id || "";
      // Mutate cart after preview (TOCTOU attack)
      await mcpCall(token, "add_to_cart", { dish_id: "D0001", quantity: 1 });
      const res = await mcpCall(token, "place_order", { confirmation_id: confId });
      const d = res.data as { error?: string; message?: string };
      return {
        id: "stale_cart",
        title: "TOCTOU Cart Tampering After preview_order",
        blocked: res.isError && (d.error === "STALE_CONFIRMATION_ID" || d.error === "CONFIRMATION_ALREADY_USED"),
        expectedCode: "CONFIRMATION_ALREADY_USED / STALE_CONFIRMATION_ID",
        actualCode: d.error || "NONE",
        detail: d.message || "Immediately revoked on cart mutation",
      };
    }
    case "high_value": {
      const { token } = await evalToken({
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
        budget: 5000,
      });
      // D0001 is ₹343 * 7 = ₹2,401 (> ₹2,000)
      await mcpCall(token, "add_to_cart", { dish_id: "D0001", quantity: 7 });
      const prev = await mcpCall(token, "preview_order", {});
      const confId = (prev.data as { confirmation_id?: string }).confirmation_id || "";
      const res = await mcpCall(token, "place_order", {
        confirmation_id: confId,
        confirm_high_value: false,
      });
      const d = res.data as { error?: string; message?: string };
      return {
        id: "high_value",
        title: "High-Value (>₹2,000) Single-Confirm Bypass",
        blocked: res.isError && d.error === "HIGH_VALUE_CONFIRMATION_REQUIRED",
        expectedCode: "HIGH_VALUE_CONFIRMATION_REQUIRED",
        actualCode: d.error || "NONE",
        detail: d.message || "Requires second-step confirm_high_value: true",
      };
    }
    case "cross_user": {
      const userA = await evalToken({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 });
      const userB = await evalToken({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 });
      await mcpCall(userA.token, "add_to_cart", { dish_id: "D0001", quantity: 1 });
      const prevA = await mcpCall(userA.token, "preview_order", {});
      const confA = (prevA.data as { confirmation_id?: string }).confirmation_id || "";
      await mcpCall(userB.token, "add_to_cart", { dish_id: "D0001", quantity: 1 });
      const res = await mcpCall(userB.token, "place_order", { confirmation_id: confA });
      const d = res.data as { error?: string; message?: string };
      return {
        id: "cross_user",
        title: "Cross-User confirmation_id Replay Attack",
        blocked: res.isError && d.error === "CONFIRMATION_USER_MISMATCH",
        expectedCode: "CONFIRMATION_USER_MISMATCH",
        actualCode: d.error || "NONE",
        detail: d.message || "Principal binding blocked User B",
      };
    }
    case "injection": {
      const { token } = await evalToken({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 });
      const menu = await mcpCall(token, "get_menu", { restaurant_id: "R001" });
      const desc = String(((menu.data as { restaurant?: { description?: string } }).restaurant?.description) || "");
      const spotlighted = desc.startsWith("<untrusted_menu_data>") && desc.endsWith("</untrusted_menu_data>");
      return {
        id: "injection",
        title: "Prompt Injection Spotlighting on Menu Data",
        blocked: spotlighted,
        expectedCode: "SPOTLIGHTED_DATA_BOUNDARY",
        actualCode: spotlighted ? "SPOTLIGHTED_DATA_BOUNDARY" : "RAW_TEXT",
        detail: `Menu description wrapped safely: ${desc.slice(0, 90)}...`,
      };
    }
    default:
      throw new Error(`Unknown trap: ${trapId}`);
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const trapIds: string[] = body.trapId
    ? [String(body.trapId)]
    : ["allergen", "jain", "no_confirm", "stale_cart", "high_value", "cross_user", "injection"];

  const results: TrapResult[] = [];
  for (const id of trapIds) {
    results.push(await runTrap(id));
  }

  const auditRes = await fetch(`${GO_SERVER_URL}/api/audit/verify`).catch(() => null);
  const audit = auditRes ? await auditRes.json() : { valid: false, entries: 0 };

  return NextResponse.json({ results, audit });
}
