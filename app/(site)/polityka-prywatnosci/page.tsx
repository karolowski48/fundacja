import { notFound } from "next/navigation";
import { LegalPage } from "@/components/layout/LegalPage";
import { getPage, privacyPolicyOn, privacyPolicyPath as path } from "@/lib/content";
import { buildMetadata } from "@/lib/seo";

const page = getPage("polityka-prywatnosci");

export const metadata = buildMetadata({ title: page.title, description: page.description, path });

export default function PrivacyPage() {
  // switched off in settings.json → showPrivacyPolicy (the build then drops the page, see scripts/drop-hidden-pages.mjs)
  if (!privacyPolicyOn) notFound();
  return <LegalPage page={page} path={path} />;
}
