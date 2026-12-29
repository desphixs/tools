"use client";

import { Check, Heart, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type MouseEventHandler } from "react";
import type { MockupCategory, MockupTemplate } from "./model";

const FAVORITES_KEY = "device-mockups-favorites-v1";
const labels: Record<MockupCategory, string> = { laptop: "Laptops", monitor: "Monitors", phone: "Phones", tablet: "Tablets" };
const selectClass = "min-w-0 rounded-[var(--radius-control)] border border-border bg-background px-2 py-2 text-xs text-foreground";

export function MockupLibrary({ templates, selected, loading, onSelect, onNavigate }: { templates: MockupTemplate[]; selected: MockupTemplate | null; loading: boolean; onSelect: (template: MockupTemplate) => void; onNavigate: MouseEventHandler<HTMLAnchorElement> }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [orientation, setOrientation] = useState("all");
  const [tag, setTag] = useState("all");
  const [screenCount, setScreenCount] = useState("all");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [broken, setBroken] = useState<string[]>([]);

  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? "[]");
      if (Array.isArray(stored)) setFavorites(stored.filter((id): id is string => typeof id === "string"));
    } catch { /* Favorites remain available for this session. */ }
  }, []);
  const latest = templates.filter((item) => !templates.some((other) => other.id === item.id && other.version > item.version));
  const tags = [...new Set(latest.flatMap((item) => item.tags))].sort();
  const categories = [...new Set(latest.map((item) => item.category))];
  const words = query.trim().toLowerCase();
  const results = latest.filter((item) => (category === "all" || item.category === category) &&
    (orientation === "all" || item.orientation === orientation) && (tag === "all" || item.tags.includes(tag)) &&
    (screenCount === "all" || (screenCount === "one" ? !item.additionalScreens?.length : Boolean(item.additionalScreens?.length))) &&
    (!favoritesOnly || favorites.includes(item.id)) &&
    (!words || `${item.name} ${item.description} ${item.category} ${item.orientation} ${item.tags.join(" ")}`.toLowerCase().includes(words)));
  const toggleFavorite = (id: string) => {
    const next = favorites.includes(id) ? favorites.filter((item) => item !== id) : [...favorites, id];
    setFavorites(next);
    try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(next)); } catch { /* Keep the session selection. */ }
  };
  const clearFilters = () => { setQuery(""); setCategory("all"); setOrientation("all"); setTag("all"); setScreenCount("all"); setFavoritesOnly(false); };

  return <aside id="mockup-library" className="order-3 min-w-0 scroll-mt-4 border-t border-border bg-background xl:order-1 xl:flex xl:min-h-0 xl:flex-col xl:border-r xl:border-t-0" aria-label="Mockup library">
    <div className="space-y-3 border-b border-border px-4 py-4">
      <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">Mockups</h2><button type="button" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(!favoritesOnly)} className={`rounded-[var(--radius-control)] border px-2 py-1 text-xs focus-visible:outline-2 focus-visible:outline-ring ${favoritesOnly ? "border-primary bg-accent text-foreground" : "border-border text-muted-foreground"}`}><Heart aria-hidden="true" className={`mr-1 inline size-3 ${favoritesOnly ? "fill-current" : ""}`} /> Favorites</button></div>
      <p className="text-xs text-muted-foreground">{selected ? `Selected: ${selected.name}` : "Choose a scene"}</p>
      <a href="/tools/device-mockups/video" className="block rounded-[var(--radius-control)] border border-border px-3 py-2 text-center text-xs font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Video mockups</a>
      <label className="relative block"><span className="sr-only">Search mockups</span><Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search mockups" className="w-full rounded-[var(--radius-control)] border border-border bg-background py-2 pl-8 pr-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" /></label>
      <div className="grid grid-cols-1 gap-2">
        <label className="sr-only" htmlFor="mockup-category">Device</label><select id="mockup-category" className={selectClass} value={category} onChange={(event) => setCategory(event.target.value)}><option value="all">All devices</option>{categories.map((item) => <option key={item} value={item}>{labels[item]}</option>)}</select>
      </div>
      <details className="rounded-[var(--radius-control)] border border-border px-3 py-2">
        <summary className="cursor-pointer text-xs font-medium focus-visible:outline-2 focus-visible:outline-ring">More filters</summary>
        <div className="mt-3 grid grid-cols-1 gap-2">
        <label className="sr-only" htmlFor="mockup-orientation">Orientation</label><select id="mockup-orientation" className={selectClass} value={orientation} onChange={(event) => setOrientation(event.target.value)}><option value="all">Any orientation</option><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select>
        <label className="sr-only" htmlFor="mockup-style">Scene style</label><select id="mockup-style" className={selectClass} value={tag} onChange={(event) => setTag(event.target.value)}><option value="all">All styles</option>{tags.map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}</select>
        <label className="sr-only" htmlFor="mockup-screens">Screen count</label><select id="mockup-screens" className={selectClass} value={screenCount} onChange={(event) => setScreenCount(event.target.value)}><option value="all">Any screen count</option><option value="one">One screen</option><option value="multiple">Multiple screens</option></select>
        </div>
      </details>
      <div className="flex flex-wrap gap-x-3 gap-y-2 text-xs"><Link href="/tools/device-mockups/custom" onClick={onNavigate} className="min-h-8 py-1 text-primary underline underline-offset-2">Custom mockups</Link><Link href="/tools/device-mockups/studio" onClick={onNavigate} className="min-h-8 py-1 text-primary underline underline-offset-2">Batch studio</Link><a href="#mockup-preview" className="min-h-8 py-1 text-primary underline underline-offset-2 xl:hidden">View preview</a></div>
      {!loading && <p className="text-xs text-muted-foreground" role="status">{results.length} {results.length === 1 ? "mockup" : "mockups"}</p>}
    </div>
    <div className="grid grid-cols-2 content-start gap-3 p-3 sm:grid-cols-3 xl:min-h-0 xl:flex-1 xl:grid-cols-1 xl:overflow-y-auto">
      {loading && <p className="col-span-full py-6 text-center text-sm text-muted-foreground">Loading mockups…</p>}
      {!loading && results.length === 0 && <div className="col-span-full py-6 text-center text-sm text-muted-foreground"><p>No mockups match these filters.</p><button type="button" onClick={clearFilters} className="mt-2 underline">Clear filters</button></div>}
      {results.map((item) => {
        const active = item.id === selected?.id && item.version === selected?.version;
        return <div key={`${item.id}@${item.version}`} className={`relative min-w-0 overflow-hidden rounded-[var(--radius-control)] border ${active ? "border-primary bg-accent/40" : "border-border bg-card"}`}>
          <button type="button" aria-pressed={active} onClick={() => onSelect(item)} className="block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring">
            <span className="relative block aspect-[16/10] overflow-hidden bg-muted">{broken.includes(item.previewSrc) ? <span className="flex size-full items-center justify-center text-xs text-muted-foreground">Preview unavailable</span> : <img src={item.previewSrc} alt="" loading="lazy" decoding="async" onError={() => setBroken((current) => [...current, item.previewSrc])} className="size-full object-contain" />}{active && <span className="absolute left-2 top-2 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground"><Check className="size-3" /></span>}</span>
            <span className="block px-2.5 py-2"><span className="block truncate text-xs font-medium">{item.name}</span><span className="mt-0.5 block text-[11px] text-muted-foreground">{item.id.startsWith("custom-") ? "Custom · " : ""}{labels[item.category]} · {item.orientation}{item.additionalScreens?.length ? ` · ${item.additionalScreens.length + 1} screens` : ""}</span>{active && Boolean(item.additionalScreens?.length) && <span className="mt-1 block text-[11px] text-muted-foreground">Both screens share the same image and crop. Adjust the main screen.</span>}</span>
          </button>
          <button type="button" aria-label={`${favorites.includes(item.id) ? "Remove" : "Add"} ${item.name} ${favorites.includes(item.id) ? "from" : "to"} favorites`} aria-pressed={favorites.includes(item.id)} onClick={() => toggleFavorite(item.id)} className="absolute right-2 top-2 flex size-10 items-center justify-center rounded-full border border-border bg-background text-foreground focus-visible:outline-2 focus-visible:outline-ring"><Heart aria-hidden="true" className={`size-4 ${favorites.includes(item.id) ? "fill-current" : ""}`} /></button>
        </div>;
      })}
    </div>
  </aside>;
}
