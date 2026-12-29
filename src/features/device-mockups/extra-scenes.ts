import type { MockupTemplate } from "./model";

type SceneSpec = {
  id: string; name: string; category: MockupTemplate["category"]; orientation: MockupTemplate["orientation"];
  width: number; height: number; bounds: [number, number, number, number]; aspect: number; radius: number; tags: string[];
};

const specs: SceneSpec[] = [
  { id: "office-laptop-01", name: "Laptop in a bright office", category: "laptop", orientation: "landscape", width: 1672, height: 940, bounds: [0.2703, 0.1479, 0.7297, 0.6309], aspect: 1.69, radius: 0, tags: ["desk", "light", "front"] },
  { id: "dark-monitor-01", name: "Dark monitor workspace", category: "monitor", orientation: "landscape", width: 1672, height: 941, bounds: [0.1824, 0.0935, 0.8170, 0.6929], aspect: 1.88, radius: 0, tags: ["desk", "dark", "front"] },
  { id: "portrait-tablet-desk-01", name: "Portrait tablet on a desk", category: "tablet", orientation: "portrait", width: 1672, height: 941, bounds: [0.3463, 0.0882, 0.6537, 0.8757], aspect: 0.694, radius: 0.02, tags: ["desk", "light", "front"] },
  { id: "bright-laptop-01", name: "Laptop in a bright studio", category: "laptop", orientation: "landscape", width: 1672, height: 941, bounds: [0.2482, 0.1488, 0.7506, 0.6727], aspect: 1.704, radius: 0, tags: ["desk", "light", "front"] },
  { id: "dark-landscape-phone-01", name: "Landscape phone on dark desk", category: "phone", orientation: "landscape", width: 1774, height: 887, bounds: [0.1054, 0.1488, 0.8889, 0.8455], aspect: 2.25, radius: 0.1, tags: ["desk", "dark", "front"] },
  { id: "home-monitor-01", name: "Monitor in a home office", category: "monitor", orientation: "landscape", width: 1672, height: 941, bounds: [0.2649, 0.1860, 0.7333, 0.6291], aspect: 1.877, radius: 0, tags: ["desk", "light", "front"] },
  { id: "bright-phone-01", name: "Phone on a bright desk", category: "phone", orientation: "portrait", width: 1672, height: 941, bounds: [0.3941, 0.0691, 0.6065, 0.8767], aspect: 0.467, radius: 0.13, tags: ["desk", "light", "front"] },
];

export const extraScenes: MockupTemplate[] = specs.map(({ id, name, category, orientation, width, height, bounds: [left, top, right, bottom], aspect, radius, tags }) => ({
  id, version: 1, name, category, orientation, tags,
  description: `${name} with a replaceable screen.`,
  license: "Generated for this application; distribution and user exports permitted under applicable OpenAI output terms.",
  sceneSrc: `/mockups/${id}/scene.webp`, previewSrc: `/mockups/${id}/preview.webp`, sceneWidth: width, sceneHeight: height,
  screenCorners: [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }],
  screenAspectRatio: aspect, screenCornerRadius: radius,
}));

extraScenes.push({
  id: "laptop-monitor-01", version: 1, name: "Laptop and monitor", category: "monitor", orientation: "landscape",
  tags: ["desk", "light", "front", "multi-screen"], description: "A laptop and monitor displaying the same screenshot and crop.",
  license: "Generated for this application; distribution and user exports permitted under applicable OpenAI output terms.",
  sceneSrc: "/mockups/laptop-monitor-01/scene.webp", previewSrc: "/mockups/laptop-monitor-01/preview.webp",
  sceneWidth: 1672, sceneHeight: 941,
  screenCorners: [{ x: 0.4324, y: 0.1382 }, { x: 0.9462, y: 0.1382 }, { x: 0.9462, y: 0.6334 }, { x: 0.4324, y: 0.6334 }],
  screenAspectRatio: 1.84, screenCornerRadius: 0,
  additionalScreens: [{ screenCorners: [{ x: 0.0855, y: 0.3762 }, { x: 0.3923, y: 0.3762 }, { x: 0.3923, y: 0.7258 }, { x: 0.0855, y: 0.7258 }], screenAspectRatio: 1.56, screenCornerRadius: 0 }],
});
