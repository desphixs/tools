import { StructuredData } from "@/components/structured-data";
import { createToolMetadata, createToolStructuredData } from "@/lib/seo";
import { TabRecorder } from "@/features/tab-recorder/tab-recorder";

export const metadata = createToolMetadata("tab-recorder");
export default function Page() {
  return <><StructuredData data={createToolStructuredData("tab-recorder")} /><TabRecorder /></>;
}
