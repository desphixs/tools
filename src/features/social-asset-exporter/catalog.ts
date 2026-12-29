export const PLACEMENT_CATALOG_VERSION = 1 as const;
export const SPEC_VERIFIED_ON = "2026-12-29" as const;

export type SocialPlacement = {
  id: string;
  platform: "Pinterest" | "YouTube" | "LinkedIn" | "App Store";
  name: string;
  folder: string;
  width: number;
  height: number;
  recommendedFormat: "PNG" | "JPEG";
  sourceUrl: string;
  sourceNote: string;
};

export const SOCIAL_PLACEMENTS = [
  {
    id: "pinterest-standard-pin",
    platform: "Pinterest",
    name: "Standard Pin",
    folder: "standard-pin",
    width: 1000,
    height: 1500,
    recommendedFormat: "JPEG",
    sourceUrl: "https://help.pinterest.com/en/business/article/pinterest-product-specs",
    sourceNote: "Pinterest recommends a 2:3 ratio, or 1000 × 1500 px.",
  },
  {
    id: "youtube-video-thumbnail",
    platform: "YouTube",
    name: "Video thumbnail",
    folder: "video-thumbnail",
    width: 3840,
    height: 2160,
    recommendedFormat: "JPEG",
    sourceUrl: "https://support.google.com/youtube/answer/72431?co=GENIE.Platform%3DDesktop&hl=en-on",
    sourceNote: "YouTube recommends 3840 × 2160 px at 16:9 for video thumbnails.",
  },
  {
    id: "youtube-shorts-thumbnail",
    platform: "YouTube",
    name: "Shorts thumbnail",
    folder: "shorts-thumbnail",
    width: 2160,
    height: 3840,
    recommendedFormat: "JPEG",
    sourceUrl: "https://support.google.com/youtube/answer/72431?co=GENIE.Platform%3DDesktop&hl=en-on",
    sourceNote: "YouTube recommends 2160 × 3840 px at 9:16 for Shorts thumbnails.",
  },
  {
    id: "linkedin-single-image-ad-landscape",
    platform: "LinkedIn",
    name: "Single image ad · landscape",
    folder: "single-image-ad-landscape",
    width: 1200,
    height: 628,
    recommendedFormat: "JPEG",
    sourceUrl: "https://www.linkedin.com/help/linkedin/answer/a427596/",
    sourceNote: "LinkedIn recommends 1200 × 628 px at 1.91:1 for horizontal single image ads.",
  },
  {
    id: "linkedin-single-image-ad-square", platform: "LinkedIn", name: "Single image ad · square", folder: "single-image-ad-square", width: 1200, height: 1200, recommendedFormat: "JPEG",
    sourceUrl: "https://www.linkedin.com/help/linkedin/answer/a427596/", sourceNote: "LinkedIn recommends 1200 × 1200 px for square single image ads.",
  },
  {
    id: "linkedin-single-image-ad-vertical", platform: "LinkedIn", name: "Single image ad · vertical", folder: "single-image-ad-vertical", width: 720, height: 900, recommendedFormat: "JPEG",
    sourceUrl: "https://www.linkedin.com/help/linkedin/answer/a427596/", sourceNote: "LinkedIn recommends 720 × 900 px at 4:5; vertical ads serve on mobile.",
  },
  {
    id: "app-store-iphone-large-portrait", platform: "App Store", name: "iPhone large · portrait", folder: "iphone-large-portrait", width: 1320, height: 2868, recommendedFormat: "PNG",
    sourceUrl: "https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications", sourceNote: "Apple accepts 1320 × 2868 px for a large iPhone display. Screenshots must be PNG or JPEG without transparency.",
  },
  {
    id: "app-store-iphone-large-landscape", platform: "App Store", name: "iPhone large · landscape", folder: "iphone-large-landscape", width: 2868, height: 1320, recommendedFormat: "PNG",
    sourceUrl: "https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications", sourceNote: "Apple accepts 2868 × 1320 px for a large iPhone display. Screenshots must be PNG or JPEG without transparency.",
  },
  {
    id: "app-store-ipad-13-portrait", platform: "App Store", name: "iPad 13-inch · portrait", folder: "ipad-13-portrait", width: 2064, height: 2752, recommendedFormat: "PNG",
    sourceUrl: "https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications", sourceNote: "Apple accepts 2064 × 2752 px for a 13-inch iPad. Screenshots must be PNG or JPEG without transparency.",
  },
  {
    id: "app-store-ipad-13-landscape", platform: "App Store", name: "iPad 13-inch · landscape", folder: "ipad-13-landscape", width: 2752, height: 2064, recommendedFormat: "PNG",
    sourceUrl: "https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications", sourceNote: "Apple accepts 2752 × 2064 px for a 13-inch iPad. Screenshots must be PNG or JPEG without transparency.",
  },
] as const satisfies readonly SocialPlacement[];

export type PlacementId = (typeof SOCIAL_PLACEMENTS)[number]["id"];
export const PLACEMENT_BY_ID = Object.fromEntries(SOCIAL_PLACEMENTS.map((placement) => [placement.id, placement])) as Record<PlacementId, SocialPlacement>;
