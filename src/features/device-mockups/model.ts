export type MockupCategory = "laptop" | "monitor" | "phone" | "tablet";
export type ImageFit = "fill" | "fit";

export type NormalizedPoint = { x: number; y: number };

export type AdditionalMockupScreen = {
  screenCorners: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint];
  screenAspectRatio: number;
  screenCornerRadius: number;
};

export type MockupTemplate = {
  id: string;
  version: number;
  name: string;
  category: MockupCategory;
  orientation: "portrait" | "landscape";
  tags: string[];
  license: string;
  description: string;
  previewSrc: string;
  sceneSrc: string;
  sceneWidth: number;
  sceneHeight: number;
  screenCorners: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint];
  screenAspectRatio: number;
  screenCornerRadius: number;
  /** Additional screens share the same screenshot and crop settings as the primary screen. */
  additionalScreens?: AdditionalMockupScreen[];
  /** Alpha mask in screen coordinates and foreground image in scene coordinates. */
  screenMaskSrc?: string;
  foregroundSrc?: string;
  screenMaskInvert?: boolean;
  foregroundOpacity?: number;
  /** Scene contains an isolated device on transparency, suitable for a new background. */
  supportsBackground?: boolean;
};

export type MockupComposition = {
  version: 1;
  templateId: string | null;
  templateVersion: number | null;
  assetId: string | null;
  fit: ImageFit;
  zoom: number;
  panX: number;
  panY: number;
  outputScale: 1 | 2;
  reflection?: number;
  brightness?: number;
  colorBlend?: number;
  backgroundMode?: "solid" | "gradient" | "transparent";
  backgroundColor?: string;
  backgroundEndColor?: string;
  backgroundShadow?: boolean;
  outputPreset?: "scene" | "square" | "story" | "presentation" | "website" | "custom";
  outputWidth?: number;
  outputHeight?: number;
  outputFit?: "contain" | "cover";
  outputPanX?: number;
  outputPanY?: number;
  outputFormat?: "image/png" | "image/jpeg";
  jpegQuality?: number;
};

export type MockupAsset = {
  id: string;
  blob: Blob;
  name: string;
  mimeType: string;
  width: number;
  height: number;
  updatedAt: number;
};

export type MockupDraft = {
  key: "active";
  composition: MockupComposition;
  asset: MockupAsset | null;
  updatedAt: number;
};

export type MockupProjectFile = {
  kind: "device-mockup-project";
  version: 1;
  createdAt: string;
  composition: MockupComposition;
  asset: (Omit<MockupAsset, "blob"> & { dataUrl: string }) | null;
  embeddedTemplate?: MockupTemplate;
};

export const MAX_UPLOAD_BYTES = 40 * 1024 * 1024;
export const MAX_SOURCE_DIMENSION = 16_000;
export const MAX_SOURCE_PIXELS = 32_000_000;
export const MAX_PROJECT_BYTES = 80 * 1024 * 1024;

export function createDefaultComposition(): MockupComposition {
  return {
    version: 1,
    templateId: null,
    templateVersion: null,
    assetId: null,
    fit: "fill",
    zoom: 1,
    panX: 0,
    panY: 0,
    outputScale: 1,
    reflection: 0,
    brightness: 0,
    colorBlend: 0,
    backgroundMode: "solid",
    backgroundColor: "#f4f4f2",
    backgroundEndColor: "#dce7e3",
    backgroundShadow: false,
    outputPreset: "scene",
    outputWidth: 1920,
    outputHeight: 1080,
    outputFit: "contain",
    outputPanX: 0,
    outputPanY: 0,
    outputFormat: "image/png",
    jpegQuality: 0.92,
  };
}

/** Version 1 projects and drafts predate these optional settings. */
export function normalizeComposition(value: MockupComposition): MockupComposition {
  return { ...createDefaultComposition(), ...value };
}

export function validateComposition(value: unknown): value is MockupComposition {
  if (!value || typeof value !== "object") return false;
  const composition = value as Partial<MockupComposition>;
  const validId = (id: unknown) => id === null || (typeof id === "string" && id.length > 0 && id.length <= 100);
  const hasTemplate = typeof composition.templateId === "string" && composition.templateId.length > 0;
  return composition.version === 1 &&
    validId(composition.templateId) &&
    (hasTemplate
      ? Number.isInteger(composition.templateVersion) && composition.templateVersion! > 0
      : composition.templateVersion === null) &&
    validId(composition.assetId) &&
    ["fill", "fit"].includes(composition.fit ?? "") &&
    Number.isFinite(composition.zoom) && composition.zoom! >= 1 && composition.zoom! <= 3 &&
    Number.isFinite(composition.panX) && composition.panX! >= -100 && composition.panX! <= 100 &&
    Number.isFinite(composition.panY) && composition.panY! >= -100 && composition.panY! <= 100 &&
    [1, 2].includes(composition.outputScale ?? 0) &&
    (composition.reflection === undefined || (Number.isFinite(composition.reflection) && composition.reflection >= 0 && composition.reflection <= 1)) &&
    (composition.brightness === undefined || (Number.isFinite(composition.brightness) && composition.brightness >= -1 && composition.brightness <= 1)) &&
    (composition.colorBlend === undefined || (Number.isFinite(composition.colorBlend) && composition.colorBlend >= 0 && composition.colorBlend <= 1)) &&
    (composition.backgroundMode === undefined || ["solid", "gradient", "transparent"].includes(composition.backgroundMode)) &&
    (composition.backgroundColor === undefined || /^#[0-9a-f]{6}$/i.test(composition.backgroundColor)) &&
    (composition.backgroundEndColor === undefined || /^#[0-9a-f]{6}$/i.test(composition.backgroundEndColor)) &&
    (composition.backgroundShadow === undefined || typeof composition.backgroundShadow === "boolean") &&
    (composition.outputPreset === undefined || ["scene", "square", "story", "presentation", "website", "custom"].includes(composition.outputPreset)) &&
    (composition.outputWidth === undefined || (Number.isInteger(composition.outputWidth) && composition.outputWidth >= 1 && composition.outputWidth <= 4096)) &&
    (composition.outputHeight === undefined || (Number.isInteger(composition.outputHeight) && composition.outputHeight >= 1 && composition.outputHeight <= 4096)) &&
    (composition.outputFit === undefined || ["contain", "cover"].includes(composition.outputFit)) &&
    (composition.outputPanX === undefined || (Number.isFinite(composition.outputPanX) && Math.abs(composition.outputPanX) <= 100)) &&
    (composition.outputPanY === undefined || (Number.isFinite(composition.outputPanY) && Math.abs(composition.outputPanY) <= 100)) &&
    (composition.outputFormat === undefined || ["image/png", "image/jpeg"].includes(composition.outputFormat)) &&
    (composition.jpegQuality === undefined || (Number.isFinite(composition.jpegQuality) && composition.jpegQuality >= 0.5 && composition.jpegQuality <= 1));
}

export function validateMockupAsset(value: unknown): value is MockupAsset {
  if (!value || typeof value !== "object") return false;
  const asset = value as Partial<MockupAsset>;
  return typeof asset.id === "string" && asset.id.length > 0 &&
    asset.blob instanceof Blob && asset.blob.size <= MAX_UPLOAD_BYTES &&
    typeof asset.name === "string" && asset.name.length > 0 && asset.name.length <= 255 &&
    ["image/png", "image/jpeg", "image/webp"].includes(asset.mimeType ?? "") &&
    Number.isInteger(asset.width) && asset.width! > 0 && asset.width! <= MAX_SOURCE_DIMENSION &&
    Number.isInteger(asset.height) && asset.height! > 0 && asset.height! <= MAX_SOURCE_DIMENSION &&
    asset.width! * asset.height! <= MAX_SOURCE_PIXELS && Number.isFinite(asset.updatedAt);
}

export function validateProjectFile(value: unknown): value is MockupProjectFile {
  if (!value || typeof value !== "object") return false;
  const project = value as Partial<MockupProjectFile>;
  if (project.kind !== "device-mockup-project" || project.version !== 1 ||
    typeof project.createdAt !== "string" || !Number.isFinite(Date.parse(project.createdAt)) ||
    !validateComposition(project.composition) ||
    (project.embeddedTemplate !== undefined && (!project.embeddedTemplate || typeof project.embeddedTemplate !== "object"))) return false;

  if (project.asset === null) return project.composition.assetId === null;
  const asset = project.asset;
  return Boolean(asset && project.composition.assetId === asset.id &&
    typeof asset.id === "string" && asset.id.length > 0 &&
    typeof asset.name === "string" && asset.name.length > 0 && asset.name.length <= 255 &&
    ["image/png", "image/jpeg", "image/webp"].includes(asset.mimeType) &&
    Number.isInteger(asset.width) && asset.width > 0 && asset.width <= MAX_SOURCE_DIMENSION &&
    Number.isInteger(asset.height) && asset.height > 0 && asset.height <= MAX_SOURCE_DIMENSION &&
    asset.width * asset.height <= MAX_SOURCE_PIXELS &&
    Number.isFinite(asset.updatedAt) &&
    typeof asset.dataUrl === "string" && asset.dataUrl.length <= MAX_PROJECT_BYTES * 1.5 &&
    new RegExp(`^data:${asset.mimeType.replace("/", "\\/")};base64,`, "i").test(asset.dataUrl));
}
