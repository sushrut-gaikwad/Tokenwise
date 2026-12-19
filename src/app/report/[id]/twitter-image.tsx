import { OG_SIZE, renderReportImage } from "@/app/_reports/og-image";
import { OG_IMAGE_ALT } from "@/app/_reports/share-content";

// Same card as the Open Graph image, for X's summary_large_image card.
export const alt = OG_IMAGE_ALT;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image({ params }: { params: Promise<{ id: string }> }) {
  return renderReportImage(params);
}
