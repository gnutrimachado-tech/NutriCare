export type FoodPreparationForm =
  | "cru_in_natura"
  | "cozido"
  | "grelhado"
  | "assado"
  | "frito"
  | "refogado"
  | "seco_desidratado"
  | "pronto_consumo"
  | "nao_informado";

export const FOOD_PREPARATION_OPTIONS: { value: FoodPreparationForm; label: string }[] = [
  { value: "nao_informado", label: "Não informado" },
  { value: "cru_in_natura", label: "Cru / in natura" },
  { value: "cozido", label: "Cozido" },
  { value: "grelhado", label: "Grelhado" },
  { value: "assado", label: "Assado" },
  { value: "frito", label: "Frito" },
  { value: "refogado", label: "Refogado" },
  { value: "seco_desidratado", label: "Seco / desidratado" },
  { value: "pronto_consumo", label: "Pronto para consumo" },
];

const LEGACY_COOKED_TO_RAW_FACTORS: { keywords: string[]; factor: number }[] = [
  { keywords: ["arroz"], factor: 0.38 },
  { keywords: ["feijão", "feijao"], factor: 0.42 },
  { keywords: ["lentilha"], factor: 0.4 },
  { keywords: ["ervilha"], factor: 0.4 },
  { keywords: ["macarrão", "macarrao", "espaguete"], factor: 0.35 },
  { keywords: ["quinoa"], factor: 0.35 },
  { keywords: ["grão-de-bico", "grao-de-bico"], factor: 0.4 },
];

function normalizeFoodName(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
}

export function inferFoodPreparationForm(name: string): FoodPreparationForm {
  const normalized = normalizeFoodName(name);
  if (/\b(cru|crua)\b/.test(normalized)) return "cru_in_natura";
  if (/\b(cozido|cozida)\b/.test(normalized)) return "cozido";
  if (/\b(grelhado|grelhada)\b/.test(normalized)) return "grelhado";
  if (/\b(assado|assada)\b/.test(normalized)) return "assado";
  if (/\b(frito|frita)\b/.test(normalized)) return "frito";
  if (/\b(refogado|refogada)\b/.test(normalized)) return "refogado";
  if (/\b(seco|seca|desidratado|desidratada)\b/.test(normalized)) return "seco_desidratado";
  if (/\b(pronto|pronta|industrializado|industrializada)\b/.test(normalized)) return "pronto_consumo";
  return "nao_informado";
}

export function getFoodPreparationForm(name: string, savedForm?: string | null): FoodPreparationForm {
  if (savedForm && FOOD_PREPARATION_OPTIONS.some((option) => option.value === savedForm)) {
    return savedForm as FoodPreparationForm;
  }
  return inferFoodPreparationForm(name);
}

export function getFoodFormLabel(form: FoodPreparationForm | string | null | undefined): string {
  return FOOD_PREPARATION_OPTIONS.find((option) => option.value === form)?.label ?? "Não informado";
}

export function getRawPurchaseFactor(
  foodName: string,
  form: FoodPreparationForm | string | null | undefined,
): number | null {
  if (form !== "cozido") return null;
  const normalizedName = normalizeFoodName(foodName);
  for (const rule of LEGACY_COOKED_TO_RAW_FACTORS) {
    if (rule.keywords.some((keyword) => normalizedName.includes(normalizeFoodName(keyword)))) {
      return rule.factor;
    }
  }
  return null;
}

export function convertToPurchaseQuantity(
  quantity: number,
  foodName: string,
  unit: string,
  form: FoodPreparationForm | string | null | undefined,
): { quantity: number; formLabel: string; converted: boolean } {
  const factor = (unit === "g" || unit === "") ? getRawPurchaseFactor(foodName, form) : null;
  if (!factor || !Number.isFinite(quantity) || quantity <= 0) {
    return { quantity, formLabel: getFoodFormLabel(form), converted: false };
  }
  return { quantity: Math.round(quantity * factor), formLabel: "Cru / seco (estimativa)", converted: true };
}

export function formatShoppingQuantity(quantity: number, unit: string): string {
  if ((unit === "g" || !unit) && quantity > 900) {
    const kg = Math.floor(quantity / 1000);
    const rest = quantity % 1000;
    return rest > 0 ? `${kg}kg e ${rest}g` : `${kg}kg`;
  }
  return `${quantity} ${unit || "g"}`;
}
