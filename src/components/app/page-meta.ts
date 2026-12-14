import type { Metadata } from "next";
import { getText } from "@/i18n/request";
import type { Demo } from "@/lib/demos";
import type { Query } from "./ui";

type Section = "home" | "map" | "ask" | "impact" | "features" | "experts" | "settings";

/** Title of a workspace page. A demo adds its description: the examples are the only ones open to visitors. */
export async function titleOf(section: Section, demo: Demo | false): Promise<Metadata> {
  const { app } = await getText();
  return { title: app[section].metaTitle, ...(demo && { description: app.demo.examples[demo].lead }) };
}

export type PageProps = { searchParams: Promise<Query> };
export type NodePageProps = { params: Promise<{ id: string }> };
