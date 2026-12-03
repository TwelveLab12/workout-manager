/** Minuscules, sans accents ni espaces autour : « Soulevé » et « souleve » se valent. */
export function normalize(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
}
