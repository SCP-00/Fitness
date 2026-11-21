const labels = new Map<string, [string, string]>([
  ["weight", ["Peso corporal", "Body weight"]],
  ["wrist", ["Muñeca", "Wrist"]],
  ["neck", ["Cuello", "Neck"]],
  ["shoulders", ["Hombros", "Shoulders"]],
  ["chest", ["Pecho", "Chest"]],
  ["waist", ["Cintura", "Waist"]],
  ["hips", ["Cadera", "Hips"]],
  ["biceps", ["Bíceps", "Biceps"]],
  ["forearm", ["Antebrazo", "Forearm"]],
  ["thigh", ["Muslo", "Thigh"]],
  ["calf", ["Pantorrilla", "Calf"]],
  ["body_fat_percentage", ["Grasa corporal", "Body fat"]],
  ["lean_mass", ["Masa magra", "Lean mass"]],
]);

export function archivedMeasurementLabel(type: string, es: boolean): string {
  return labels.get(type)?.[es ? 0 : 1] ?? type.replaceAll("_", " ");
}
