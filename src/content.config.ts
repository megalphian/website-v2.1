import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const projects = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/projects" }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      summary: z.string(),
      tags: z.array(z.enum(["robotics", "ai", "ar"])).min(1),
      year: z.number(),
      /** e.g. "IEEE T-RO 2024" or "HackED 2019 · 3rd place" */
      venue: z.string().optional(),
      image: image().optional(),
      links: z
        .array(z.object({ label: z.string(), href: z.url() }))
        .default([]),
      /** lower = earlier on the page */
      order: z.number().default(100),
    }),
});

export const collections = { projects };
