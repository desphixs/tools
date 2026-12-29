import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { StructuredData } from "@/components/structured-data";
import { ToolCardGrid } from "@/components/tool-card-grid";
import {
  HeaderEntrance,
  IntroEntrance,
} from "@/components/page-entrance-motion";
import { featuredTools } from "@/lib/tools";
import { toolDirectoryStructuredData } from "@/lib/seo";
import { safeReturnTo } from "@/features/auth/lib/return-to";

type HomeSearchParams = {
  next?: string | string[];
  authError?: string | string[];
};

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<HomeSearchParams>;
}) {
  return (
      <div className="min-h-screen bg-white dark:bg-black">
        <StructuredData data={toolDirectoryStructuredData} />
        <HeaderEntrance>
          <Suspense fallback={<AppHeader />}>
            <HomeHeader searchParams={searchParams} />
          </Suspense>
        </HeaderEntrance>
        <main className="mx-auto w-full max-w-6xl px-5 pb-20 pt-12 sm:px-8 sm:pt-16">
          <IntroEntrance>
            <div className="max-w-xl">
              <h1 className="mb-8 text-2xl font-semibold tracking-tight sm:text-3xl">
                Choose a tool to get started.
              </h1>
            </div>
          </IntroEntrance>

          <ToolCardGrid tools={featuredTools} label="Available tools" />
        </main>
      </div>
  );
}

async function HomeHeader({
  searchParams,
}: {
  searchParams: Promise<HomeSearchParams>;
}) {
  const params = await searchParams;
  const requestedReturnTo = safeReturnTo(first(params.next));

  return (
    <AppHeader
      authDialogOpen={first(params.authError) === "1"}
      authDialogError={first(params.authError) === "1"}
      authReturnTo={requestedReturnTo}
    />
  );
}
