export const clientLanguages = ["en", "hi", "hinglish", "ml", "ta"] as const;
export type ClientLanguage = (typeof clientLanguages)[number];

export const languageName: Record<ClientLanguage, string> = {
  en: "English",
  hi: "Hindi",
  hinglish: "Hinglish",
  ml: "Malayalam",
  ta: "Tamil",
};

const scripts: [ClientLanguage, RegExp][] = [
  ["hi", /[ऀ-ॿ]/g],
  ["ml", /[ഀ-ൿ]/g],
  ["ta", /[஀-௿]/g],
];

const hinglishWords =
  /\b(?:hai|hain|chahiye|chahte|mujhe|humein|hume|hamein|hamara|hamari|mera|meri|apna|apni|aapka|aapki|karna|karni|karo|kar|kijiye|dena|dijiye|ke liye|wala|wali|nahi|nahin|kya|aur|bhi|thoda|jaldi|accha|achha|bahut|abhi|matlab|toh|lekin|par|se|ka|ki|ko|mein|hoga|hogi|chalega|bhai|yaar|sa|wagera|dekh|lenge)\b/gi;

export function detectClientLanguage(text: string): ClientLanguage {
  const letters = (text.match(/\p{L}/gu) ?? []).length || 1;
  for (const [language, pattern] of scripts) {
    if ((text.match(pattern) ?? []).length / letters > 0.2) return language;
  }
  const words = text.split(/\s+/).filter(Boolean).length || 1;
  const hinglish = (text.match(hinglishWords) ?? []).length;
  return hinglish >= 2 && hinglish / words >= 0.1 ? "hinglish" : "en";
}

/** Converts Hindi, Malayalam, and Tamil digits (०-९, ൦-൯, ௦-௯) to ASCII 0–9. */
export function toAsciiDigits(text: string): string {
  return text.replace(/[०-९൦-൯௦-௯]/g, (digit) => {
    const code = digit.charCodeAt(0);
    const base =
      code >= 0x0be6 && code <= 0x0bef
        ? 0x0be6
        : code >= 0x0d66
          ? 0x0d66
          : 0x0966;
    return String(code - base);
  });
}

export const CLIENT_LANGUAGE_GREETINGS: Record<
  ClientLanguage,
  { greeting: string; intro: string; closing: string }
> = {
  en: {
    greeting: "Hey! Thanks for sending this over — excited to help.",
    intro: "Before I send a final quote, could you confirm these quick details?",
    closing: "Once you reply with these details, I can lock in the exact timeline and quote!",
  },
  hi: {
    greeting: "नमस्ते! प्रोजेक्ट की जानकारी भेजने के लिए धन्यवाद।",
    intro: "फाइनल कोट और टाइमलाइन भेजने से पहले कृपया नीचे दिए गए कुछ बिंदुओं की पुष्टि करें:",
    closing: "इन जानकारियों के मिलते ही मैं आपको सटीक बजट और डिलीवरी डेट भेज दूंगा।",
  },
  hinglish: {
    greeting: "Hi! Project details bhejne ke liye thanks.",
    intro: "Final quote aur timeline lock karne se pehle please ye quick details confirm kar dijiye:",
    closing: "Jaise hi aap ye confirm karenge, main exact timeline aur fixed quote share kar dunga!",
  },
  ml: {
    greeting: "നമസ്കാരം! പ്രൊജക്റ്റ് വിവരങ്ങൾ അയച്ചതിന് നന്ദി.",
    intro: "അവസാന ക്വോട്ട് നൽകുന്നതിന് മുമ്പ് താഴെ പറയുന്ന കാര്യങ്ങൾ ഒന്ന് ഉറപ്പാക്കാമോ:",
    closing: "ഈ വിവരങ്ങൾ ലഭിച്ചാലുടൻ കൃത്യമായ സമയപരിധിയും ക്വോട്ടും അയക്കാം.",
  },
  ta: {
    greeting: "வணக்கம்! உங்கள் திட்ட விவரங்களைப் பகிர்ந்ததற்கு நன்றி.",
    intro: "இறுதி மதிப்பீடு வழங்குவதற்கு முன் கீழ்க்கண்ட விவரங்களை உறுதிப்படுத்த முடியுமா:",
    closing: "இவற்றை உறுதிப்படுத்தியவுடன் சரியான கால அளவு மற்றும் கட்டண விவரங்களை அனுப்புகிறேன்.",
  },
};
