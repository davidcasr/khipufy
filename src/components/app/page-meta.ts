import type { Metadata } from "next";
import { getText } from "@/i18n/request";
import type { Query } from "./ui";

type Section = "home" | "map" | "ask" | "impact" | "features" | "experts" | "settings";

/** Title of a workspace page. The demo adds its description: it is the only one open to visitors. */
export async function titleOf(section: Section, demo: boolean): Promise<Metadata> {
  const { app } = await getText();
  return { title: app[section].metaTitle, ...(demo && { description: app.demo.lead }) };
}

export type PageProps = { searchParams: Promise<Query> };
export type NodePageProps = { params: Promise<{ id: string }> };
