import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DirectoryClient } from "@/components/directory-client";
import { categories } from "@/data/categories";
import { toolRegistry } from "@/lib/tool-registry";

export function generateStaticParams() {
  return categories.map((category) => ({ slug: category.id }));
}

type CategoryPageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const category = categories.find((item) => item.id === slug);
  if (!category) return {};
  return {
    title: category.label,
    description: `${category.description}，工具均在浏览器本地处理。`,
    alternates: { canonical: `/category/${category.id}` },
    openGraph: {
      title: category.label,
      description: `${category.description}，工具均在浏览器本地处理。`,
      type: "website",
      url: `/category/${category.id}`,
    },
  };
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { slug } = await params;
  const category = categories.find((item) => item.id === slug);
  if (!category) notFound();
  return <DirectoryClient description={category.description} heading={category.label} tools={toolRegistry.byCategory(category.id)} />;
}
