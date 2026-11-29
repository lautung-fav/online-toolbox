import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ToolPage } from "@/components/tool-page";
import { toolRegistry } from "@/lib/tool-registry";

export function generateStaticParams() {
  return toolRegistry.all().map((tool) => ({ slug: tool.slug }));
}

type ToolRouteProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: ToolRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const tool = toolRegistry.getBySlug(slug);
  if (!tool) return {};
  return {
    title: tool.seoTitle,
    description: tool.seoDescription,
    keywords: [...tool.keywords],
    alternates: { canonical: `/tools/${tool.slug}` },
    openGraph: {
      title: tool.seoTitle,
      description: tool.seoDescription,
      type: "website",
      url: `/tools/${tool.slug}`,
    },
  };
}

export default async function ToolRoute({ params }: ToolRouteProps) {
  const { slug } = await params;
  const tool = toolRegistry.getBySlug(slug);
  if (!tool) notFound();
  const relatedTools = toolRegistry.byCategory(tool.category).filter((candidate) => candidate.slug !== tool.slug);
  return <ToolPage relatedTools={relatedTools} tool={tool} />;
}
