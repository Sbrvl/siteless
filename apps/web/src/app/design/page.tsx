import type { Metadata } from "next";
import { DesignGallery } from "@/components/design/design-gallery";

export const metadata: Metadata = {
  title: "Design system",
  description: "Every siteless component and state, in light and dark.",
  robots: { index: false },
};

/** The living reference for docs/design.md and its screenshots. No app navigation links here. */
export default function DesignPage() {
  return <DesignGallery />;
}
