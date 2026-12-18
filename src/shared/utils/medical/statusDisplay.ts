// src/shared/utils/medical/statusDisplay.ts
export const statusLabel = (s: StatusEffect) => (s.treated === true ? `${s.id} (treated)` : s.id);
/** use these in the status display: treated effects get the brighter background */
export const STATUS_BG = Color3.fromRGB(60, 60, 60);
export const STATUS_BG_TREATED = Color3.fromRGB(70, 150, 90);
export const statusBackground = (s: StatusEffect) => (s.treated === true ? STATUS_BG_TREATED : STATUS_BG);