import type { MockupTemplate } from "../model";
import type { BatchItem, StudioDocument } from "./model";

/** Fit the complete scene inside the shared output with a little breathing room. */
export function batchDocument(doc: StudioDocument, item: BatchItem, template: MockupTemplate): StudioDocument {
  const width = Math.min(0.86, 0.86 * doc.height / doc.width * template.sceneWidth / template.sceneHeight);
  return { ...doc, layers: [{ id: item.id, settings: item.settings, x: 0.5, y: 0.5, width: Math.max(0.1, width), shadow: Boolean(template.supportsBackground) }], selectedId: item.id };
}
