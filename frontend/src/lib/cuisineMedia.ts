export interface CuisineBanner {
  label: string;
  emoji: string;
  bgClass: string;
  accentClass: string;
}

export function getCuisineBanner(cuisine: string): CuisineBanner {
  const key = cuisine.toLowerCase();
  if (/south|dosa|idli|udupi|chettinad/.test(key)) {
    return {
      label: "South Indian",
      emoji: "🥞",
      bgClass: "bg-[#005C47]",
      accentClass: "text-[#E0F354]",
    };
  }
  if (/biryani|mughlai|hyderabadi|pulao|kebab/.test(key)) {
    return {
      label: "Biryani & Mughlai",
      emoji: "🍲",
      bgClass: "bg-[#FD550A]",
      accentClass: "text-[#E0F354]",
    };
  }
  if (/chinese|noodles|momos|asian/.test(key)) {
    return {
      label: "Asian & Wok",
      emoji: "🍜",
      bgClass: "bg-[#141414]",
      accentClass: "text-[#E0F354]",
    };
  }
  if (/chaat|street/.test(key)) {
    return {
      label: "Street Food & Chaat",
      emoji: "🥙",
      bgClass: "bg-[#E0F354]",
      accentClass: "text-[#005C47]",
    };
  }
  return {
    label: cuisine || "Fresh Kitchen",
    emoji: "🍛",
    bgClass: "bg-[#005C47]",
    accentClass: "text-white",
  };
}
