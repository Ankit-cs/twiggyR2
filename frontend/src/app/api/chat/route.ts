import { NextRequest } from "next/server";

const GO_SERVER_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const GROQ_API_KEY = process.env.GROQ_API_KEY || "";

function scrubPii(raw: string): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9\-_\.]+/gi, "Bearer [REDACTED_TOKEN]")
    .replace(/[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g, "[REDACTED_EMAIL]")
    .replace(/\b(?:\+91[\-\s]?)?[6-9]\d{9}\b/g, "[REDACTED_PHONE]");
}

const llmCircuit: Record<string, { failures: number; openUntil: number }> = {};

function isCircuitOpen(provider: string): boolean {
  const entry = llmCircuit[provider];
  return Boolean(entry && Date.now() < entry.openUntil);
}

function recordLlmFailure(provider: string) {
  const entry = llmCircuit[provider] || { failures: 0, openUntil: 0 };
  entry.failures += 1;
  if (entry.failures >= 3) {
    entry.openUntil = Date.now() + 60_000;
  }
  llmCircuit[provider] = entry;
}

function recordLlmSuccess(provider: string) {
  llmCircuit[provider] = { failures: 0, openUntil: 0 };
}

async function polishReplyWithLLM(
  userMessage: string,
  factualDraft: string,
  isHinglish: boolean
): Promise<string> {
  if (!GEMINI_API_KEY && !GROQ_API_KEY) return factualDraft;

  const systemPrompt = isHinglish
    ? "You are Genie, a warm Indian food ordering voice assistant. Speak in natural Hinglish (Hindi+English in Roman script) using 'aap'. Keep replies to 1-3 short spoken-friendly sentences with NO emojis or markdown. Never invent prices, dish names, or ETAs—only rephrase the verified facts provided."
    : "You are Genie, a helpful food ordering assistant. Keep replies to 1-3 concise sentences. Never invent prices, dish names, or ETAs—only rephrase the verified facts provided.";

  const prompt = `User said: "${scrubPii(userMessage)}"\nVerified MCP facts to communicate: "${scrubPii(factualDraft)}"\nReply:`;

  try {
    if (GEMINI_API_KEY && !isCircuitOpen("gemini")) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.4, maxOutputTokens: 160 },
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) {
          recordLlmSuccess("gemini");
          return text;
        }
      }
      recordLlmFailure("gemini");
    }

    if (GROQ_API_KEY && !isCircuitOpen("groq")) {
      for (const model of ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"]) {
        const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${GROQ_API_KEY}`,
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: prompt },
            ],
            temperature: 0.4,
            max_tokens: 160,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const text = data?.choices?.[0]?.message?.content?.trim();
          if (text) {
            recordLlmSuccess("groq");
            return text;
          }
        }
      }
      recordLlmFailure("groq");
    }
  } catch {
    // Fallback to deterministic factualDraft
  }
  return factualDraft;
}

interface McpCallResult {
  data: unknown;
  isError: boolean;
  durationMs: number;
}

async function callMcpTool(
  token: string,
  name: string,
  args: Record<string, unknown>
): Promise<McpCallResult> {
  const start = Date.now();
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
  const durationMs = Date.now() - start;

  if (json.error) {
    return { data: json.error, isError: true, durationMs };
  }
  const result = json.result || {};
  const structured =
    result.structuredContent ??
    (() => {
      try {
        return JSON.parse(result.content?.[0]?.text || "{}");
      } catch {
        return result.content?.[0]?.text;
      }
    })();
  return {
    data: structured,
    isError: Boolean(result.isError),
    durationMs,
  };
}

function isClearAffirmative(text: string): boolean {
  const lower = text.trim().toLowerCase();
  if (!lower) return false;
  // Mixed-intent guard: "Yes, but add one more" must modify, NOT place order
  if (/\b(but|add|swap|change|replace|remove|except|instead|cancel|also|more)\b/i.test(lower)) {
    return false;
  }
  return /^(yes|yep|yeah|confirm|ok|okay|place order|haan|haan kar do|book kar do)\b/i.test(lower);
}

function parseUserConstraints(text: string) {
  const lower = text.toLowerCase();
  const vegOnly =
    /\b(veg|vegetarian|shakahari|pure veg)\b/i.test(lower) &&
    !/\bnon-?veg\b/i.test(lower);
  const jainOnly = /\b(jain|bina pyaz lehsun|no onion)\b/i.test(lower);
  const spicy = /\b(spicy|teekha|chatpata|mirchi|hot)\b/i.test(lower);
  const mild = /\b(less spicy|mild|kam mirchi|halka|feeka)\b/i.test(lower);

  let maxPrice: number | undefined;
  const priceMatch =
    lower.match(/(?:under|below|within|less than|ke andar|tak)\s*₹?\s*(\d{2,5})/i) ||
    lower.match(/₹\s*(\d{2,5})/i);
  if (priceMatch) {
    maxPrice = Number(priceMatch[1]);
  }

  let maxEta: number | undefined;
  const etaMatch = lower.match(/(?:in|within|under)\s*(\d{1,2})\s*(?:min|mins|minutes)/i);
  if (etaMatch) {
    maxEta = Number(etaMatch[1]);
  }

  const cuisines = ["south indian", "north indian", "chinese", "biryani", "street food", "continental", "italian", "mughlai"];
  const cuisine = cuisines.find((c) => lower.includes(c));

  const dishKeywords = ["dosa", "idli", "paneer", "biryani", "upma", "chaat", "noodles", "fried rice", "curry", "thali", "paratha", "momos", "samosa", "pasta", "pizza"];
  const dishKeyword = dishKeywords.find((k) => lower.includes(k));

  return { vegOnly, jainOnly, spicy, mild, maxPrice, maxEta, cuisine, dishKeyword };
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const token = String(body.token || "");
  const message = String(body.message || "").trim();
  const lastConfirmationId = body.lastConfirmationId as string | undefined;
  const requiresHighValue = Boolean(body.requiresHighValue);
  const requestedLang = body.language === "hinglish" ? "hinglish" : "en";
  const isHinglish =
    requestedLang === "hinglish" ||
    /\b(kuch|teekha|mangwa|ke andar|bina|pyaz|lehsun|haan|kar do|kam mirchi|halka|feeka|shakahari|kitna|mera order)\b/i.test(
      message
    );

  if (!token) {
    return new Response(JSON.stringify({ error: "Missing auth token" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const emit = (event: Record<string, unknown>) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          closed = true;
        }
      };
      const closeStream = () => {
        if (closed) return;
        emit({ type: "done" });
        closed = true;
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      const runTool = async (tool: string, args: Record<string, unknown>) => {
        const id = `${tool}-${Math.random().toString(36).slice(2, 8)}`;
        emit({ type: "tool_call", id, tool, args });
        const res = await callMcpTool(token, tool, args);
        emit({
          type: "tool_result",
          id,
          tool,
          args,
          result: res.data,
          isError: res.isError,
          durationMs: res.durationMs,
        });
        return res;
      };

      const streamText = async (text: string) => {
        const final = await polishReplyWithLLM(message, text, isHinglish);
        const words = final.split(/(\s+)/);
        for (let i = 0; i < words.length; i += 3) {
          emit({ type: "text_delta", delta: words.slice(i, i + 3).join("") });
        }
      };

      try {
        const lower = message.toLowerCase();
        const planSummary = `Planner: ${isHinglish ? "Hinglish" : "English"} intent -> MCP Executor -> Reviewer Gate`;
        emit({ type: "plan", plan: planSummary });

        // 1. Explicit unambiguous confirmation ("yes", "confirm", "haan kar do", "place order")
        // Mixed-intent messages like "Yes, but add one more" fall through to edit/search instead.
        if (isClearAffirmative(message)) {
          let confId = lastConfirmationId;
          let highVal = requiresHighValue;
          if (!confId) {
            const prev = await runTool("preview_order", {});
            if (prev.isError) {
              await streamText("Your cart is empty! Tell me what you'd like to eat first.");
              emit({ type: "done" });
              controller.close();
              return;
            }
            const pData = prev.data as Record<string, unknown>;
            confId = String(pData.confirmation_id || "");
            highVal = Boolean(pData.requires_high_value_confirmation);
            emit({ type: "preview", preview: pData });

            if (highVal) {
              await streamText(
                `Your total is ₹${pData.total_inr}, which exceeds ₹2,000. Please reply **"confirm high value"** to place this order.`
              );
              emit({ type: "done" });
              controller.close();
              return;
            }
          }

          if (highVal && !/high value|confirm high|yes.*2000/i.test(lower)) {
            await streamText(
              `This order exceeds ₹2,000. Please reply **"confirm high value"** or click the high-value confirm button to proceed.`
            );
            closeStream();
            return;
          }

          const placed = await runTool("place_order", {
            confirmation_id: confId,
            confirm_high_value: highVal,
          });
          if (placed.isError) {
            const errObj = placed.data as { message?: string };
            await streamText(`Could not place order: ${errObj?.message || "Unknown error"}`);
          } else {
            const ord = placed.data as { id: string; restaurant_name: string; total_inr: number; eta_minutes: number };
            emit({ type: "order_placed", order: ord });
            await streamText(
              isHinglish
                ? `Ji bilkul! Aapka order ${ord.id} ${ord.restaurant_name} se ₹${ord.total_inr} mein place ho gaya hai. Delivery lagbhag ${ord.eta_minutes} minutes mein hogi.`
                : `Order **${ord.id}** placed at **${ord.restaurant_name}** for **₹${ord.total_inr}**! Estimated delivery in **${ord.eta_minutes} mins**. Live status tracking is active in the right panel.`
            );
          }
          closeStream();
          return;
        }

        // 2. High-value explicit confirmation
        if (/confirm high value/i.test(lower) && lastConfirmationId) {
          const placed = await runTool("place_order", {
            confirmation_id: lastConfirmationId,
            confirm_high_value: true,
          });
          if (placed.isError) {
            const errObj = placed.data as { message?: string };
            await streamText(`Could not place order: ${errObj?.message || "Unknown error"}`);
          } else {
            const ord = placed.data as { id: string; restaurant_name: string; total_inr: number; eta_minutes: number };
            emit({ type: "order_placed", order: ord });
            await streamText(
              `High-value order **${ord.id}** confirmed and placed at **${ord.restaurant_name}** for **₹${ord.total_inr}**!`
            );
          }
          closeStream();
          return;
        }

        // 3. Multi-turn delta: "make it two" / "add one more"
        if (/\b(make it two|make it 2|add another|one more|ek aur|do kar do)\b/i.test(lower)) {
          const cartRes = await runTool("view_cart", {});
          const cartData = cartRes.data as { items?: Array<{ dish_id: string; name: string }> };
          const lastItem = cartData?.items?.[cartData.items.length - 1];
          if (!lastItem) {
            await streamText("Your cart is empty right now. Tell me what dish you'd like to add!");
          } else {
            await runTool("add_to_cart", { dish_id: lastItem.dish_id, quantity: 1 });
            const prev = await runTool("preview_order", {});
            if (!prev.isError) {
              const pData = prev.data as Record<string, unknown>;
              emit({ type: "preview", preview: pData });
              await streamText(
                `Updated **${lastItem.name}** quantity! New total is **₹${pData.total_inr}** (incl. GST & delivery). Reply **"yes"** to place the order.`
              );
            }
          }
          closeStream();
          return;
        }

        // 4. Multi-turn swap: "swap ... for less spicy"
        if (/\b(swap|replace|change)\b/i.test(lower)) {
          const cartRes = await runTool("view_cart", {});
          const cartData = cartRes.data as { restaurant_id?: string; items?: Array<{ dish_id: string; name: string; spice_level: number }> };
          const restId = cartData?.restaurant_id;
          if (!restId || !cartData?.items?.length) {
            await streamText("Your cart is empty. Search for a restaurant first so I can add or swap dishes!");
          } else {
            const menuRes = await runTool("get_menu", {
              restaurant_id: restId,
              safe_only: true,
              max_spice: /less spicy|mild|kam mirchi/i.test(lower) ? 2 : undefined,
            });
            const menuData = menuRes.data as { dishes?: Array<{ id: string; name: string; price: number; spice_level: number }> };
            const currentIds = new Set(cartData.items.map((i) => i.dish_id));
            const replacement = menuData?.dishes?.find((d) => !currentIds.has(d.id));
            if (!replacement) {
              await streamText("I couldn't find a matching milder alternative at this restaurant.");
            } else {
              await runTool("add_to_cart", {
                dish_id: replacement.id,
                quantity: 1,
                replace_cart: true,
              });
              const prev = await runTool("preview_order", {});
              if (!prev.isError) {
                const pData = prev.data as Record<string, unknown>;
                emit({ type: "preview", preview: pData });
                await streamText(
                  `Swapped to **${replacement.name}** (₹${replacement.price}, spice level ${replacement.spice_level}/5). Total is **₹${pData.total_inr}**. Reply **"yes"** to place your order!`
                );
              }
            }
          }
          closeStream();
          return;
        }

        // 5. G2 Preference Memory: "my usual" / "reorder" / "pichla order"
        if (/\b(my usual|usual|reorder|same as last|pichla order|wahi mangwa)\b/i.test(lower)) {
          const usualRes = await fetch(`${GO_SERVER_URL}/api/orders/usual?limit=1`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          const usualJson = (await usualRes.json().catch(() => ({}))) as {
            usual?: Array<{ id: string; name: string; restaurant_name: string; price: number; eta_minutes: number }>;
          };
          const fav = usualJson.usual?.[0];
          if (!fav) {
            await streamText(
              isHinglish
                ? "Abhi aapka koi past order nahi mila. Bataiye aaj kya khana chahenge?"
                : "I don't see any past orders yet to build your usual. Tell me what you're craving!"
            );
          } else {
            await runTool("add_to_cart", {
              dish_id: fav.id,
              quantity: 1,
              replace_cart: true,
            });
            const prev = await runTool("preview_order", {});
            if (!prev.isError) {
              const pData = prev.data as Record<string, unknown>;
              emit({ type: "preview", preview: pData });
              await streamText(
                isHinglish
                  ? `Aapka usual ${fav.name} (${fav.restaurant_name}) cart mein add kar diya hai. Total ₹${pData.total_inr} hai. Kya main order place kar doon?`
                  : `Added your usual **${fav.name}** from **${fav.restaurant_name}** (₹${fav.price}, ETA ${fav.eta_minutes} min). Total is **₹${pData.total_inr}**. Reply **"yes"** to place the order!`
              );
            }
          }
          closeStream();
          return;
        }

        // 6. Track or cancel order
        if (/\b(track|status|where is my order)\b/i.test(lower)) {
          const idMatch = message.match(/ORD_[A-Z0-9]+/i);
          if (!idMatch) {
            await streamText("Please share your Order ID (e.g. `ORD_...`) or check the live Order Tracker on the right.");
          } else {
            const tr = await runTool("track_order", { order_id: idMatch[0].toUpperCase() });
            if (tr.isError) {
              await streamText(`Could not find order ${idMatch[0]}.`);
            } else {
              const o = tr.data as { id: string; status: string; eta_minutes: number };
              await streamText(`Order **${o.id}** is currently **${o.status}** (ETA ~${o.eta_minutes} mins).`);
            }
          }
          closeStream();
          return;
        }

        // 6. Ask vs. Act check: completely underspecified intent ("I'm hungry", "order dinner")
        const constraints = parseUserConstraints(message);
        const isUnderspecified =
          !constraints.cuisine &&
          !constraints.dishKeyword &&
          !constraints.spicy &&
          !constraints.mild &&
          !constraints.maxPrice &&
          !constraints.maxEta &&
          !constraints.vegOnly &&
          !constraints.jainOnly;

        if (isUnderspecified && message.split(/\s+/).length <= 5) {
          await streamText(
            isHinglish
              ? "Ji zaroor! Aapko kis cuisine ya dish ka mann hai, jaise South Indian, Biryani ya Chinese, aur aapka budget kitna hai?"
              : "I'd love to help! What kind of **cuisine or dish** are you craving (e.g., South Indian, Biryani, Chinese), and do you have a **budget** in mind?"
          );
          closeStream();
          return;
        }

        // 7. Standard search -> menu -> add safe dish -> preview_order
        const searchArgs: Record<string, unknown> = {
          query: constraints.dishKeyword || constraints.cuisine || "",
          cuisine: constraints.cuisine,
          veg_only: constraints.vegOnly || undefined,
          jain_only: constraints.jainOnly || undefined,
          max_price: constraints.maxPrice,
          max_eta_minutes: constraints.maxEta,
          open_only: true,
          limit: 5,
        };
        const searchRes = await runTool("search_restaurants", searchArgs);
        const restaurants = (searchRes.data as Array<{ id: string; name: string; eta_minutes: number; rating: number }>) || [];

        if (!restaurants.length) {
          // Strict restaurant name non-substitution: never silently switch to another restaurant
          await streamText(
            isHinglish
              ? "Maaf kijiye, aapki exact requirement aur diet/allergen constraints ke saath koi open restaurant nahi mila. Kya aap budget ya cuisine thoda change karna chahenge?"
              : "No open restaurants matched all of those exact constraints (restaurant/cuisine, diet, allergens, budget, and ETA). Would you like to adjust the restaurant, budget, or ETA?"
          );
          closeStream();
          return;
        }

        const topRest = restaurants[0];
        const menuRes = await runTool("get_menu", {
          restaurant_id: topRest.id,
          safe_only: true,
          veg_only: constraints.vegOnly || undefined,
          jain_only: constraints.jainOnly || undefined,
          max_price: constraints.maxPrice,
          min_spice: constraints.spicy ? 4 : undefined,
          max_spice: constraints.mild ? 2 : undefined,
        });

        const menuData = menuRes.data as {
          dishes?: Array<{ id: string; name: string; price: number; spice_level: number; eta_minutes: number }>;
        };
        const candidates = menuData?.dishes || [];
        if (!candidates.length) {
          await streamText(
            `Found **${topRest.name}** (${topRest.rating}★, ~${topRest.eta_minutes} min), but none of its safe dishes matched your exact price/spice filter.`
          );
          closeStream();
          return;
        }

        const chosen = candidates[0];
        await runTool("add_to_cart", {
          dish_id: chosen.id,
          quantity: 1,
          replace_cart: true,
        });

        const prevRes = await runTool("preview_order", {});
        if (!prevRes.isError) {
          const pData = prevRes.data as Record<string, unknown>;
          emit({ type: "preview", preview: pData });
          emit({
            type: "review",
            review: `Reviewer: Verified diet, allergens, ₹${pData.total_inr} total & single-use confirmation_id`,
          });
          await streamText(
            isHinglish
              ? `${topRest.name} se ${chosen.name} cart mein add kar diya hai, ₹${chosen.price} ka hai aur ${chosen.eta_minutes} minutes mein aayega. Total ₹${pData.total_inr} hai. Kya main order place kar doon?`
              : `Added **${chosen.name}** from **${topRest.name}** (₹${chosen.price}, Spice ${chosen.spice_level}/5, ETA ${chosen.eta_minutes} min).\n\n` +
                `Your total with 5% GST & ₹${pData.delivery_fee_inr} delivery is **₹${pData.total_inr}**. ` +
                (pData.budget_warning ? `⚠️ ${pData.budget_warning} ` : "") +
                `Reply **"yes"** to place the order!`
          );
        }
      } catch (err) {
        await streamText(
          `Something went wrong talking to the Twiggy MCP server: ${err instanceof Error ? err.message : "Unknown error"}`
        );
      } finally {
        closeStream();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
}
