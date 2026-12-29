export type CanvasPreset = { name: string; width: number; height: number; group: "Social" | "Print"; detail: string };

export const canvasPresets: CanvasPreset[] = [
  { name: "Square post", width: 1080, height: 1080, group: "Social", detail: "1:1" },
  { name: "Portrait post", width: 1080, height: 1350, group: "Social", detail: "4:5" },
  { name: "Story", width: 1080, height: 1920, group: "Social", detail: "9:16" },
  { name: "Landscape", width: 1200, height: 675, group: "Social", detail: "16:9" },
  { name: "4 × 6 in", width: 1800, height: 1200, group: "Print", detail: "300 ppi" },
  { name: "5 × 7 in", width: 1500, height: 2100, group: "Print", detail: "300 ppi" },
  { name: "8 × 10 in", width: 2400, height: 3000, group: "Print", detail: "300 ppi" },
];
