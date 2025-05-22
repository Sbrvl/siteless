import { HomeSearch } from "@/components/search/home-search";

export default function HomePage() {
  return (
    <div className="mx-auto flex max-w-[880px] flex-col items-center px-4 pt-[14vh] pb-24 text-center">
      <h1 className="max-w-[16ch] font-display text-display text-balance text-text sm:text-display-xl">
        Every business without a website, <em className="text-accent">found.</em>
      </h1>
      <p className="mt-5 mb-10 max-w-[56ch] text-h2 font-normal text-pretty text-muted">
        Name a trade and a place. siteless searches map listings through Serper, checks each business for a
        real site, and keeps the ones that still need one.
      </p>
      <HomeSearch />
    </div>
  );
}
