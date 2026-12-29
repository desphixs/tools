import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { HeaderEntrance, IntroEntrance } from "@/components/page-entrance-motion";
import { ToolCardGrid } from "@/components/tool-card-grid";
import { moreTools } from "@/lib/tools";

export const metadata: Metadata = {
  title: "More tools",
  description: "Explore more creative tools that are still under development.",
  alternates: { canonical: "/tools" },
};

export default function MoreToolsPage() {
  return (
    <div className="min-h-screen bg-white dark:bg-black">
      <HeaderEntrance><AppHeader /></HeaderEntrance>
      <main className="mx-auto w-full max-w-6xl px-5 pb-20 pt-12 sm:px-8 sm:pt-16">
        <IntroEntrance>
          <div className="mb-8 max-w-xl">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">More tools</h1>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">These tools are still under development, so you may find bugs or unfinished features. Sorry about that.</p>
          </div>
        </IntroEntrance>
        <ToolCardGrid tools={moreTools} label="Tools under development" />
      </main>
    </div>
  );
}
