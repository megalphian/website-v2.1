# megnath.com

Personal site — [Astro](https://astro.build) + Tailwind CSS v4, with a React Three Fiber hero scene.

## Develop

```sh
npm install
npm run dev       # http://localhost:4321
npm run build     # type-check + static build into dist/
npm run preview   # serve dist/
npm run format    # prettier
```

## Editing content

| What                            | Where                                                                                        |
| ------------------------------- | -------------------------------------------------------------------------------------------- |
| Home bio + links                | `src/pages/index.astro`                                                                      |
| Email / social links / blog URL | `src/site.ts`                                                                                |
| Projects                        | one Markdown file per project in `src/content/projects/` (schema in `src/content.config.ts`) |
| Resume section                  | bottom of `src/pages/projects.astro`                                                         |
| CV / resume PDFs                | replace `public/cv.pdf` and `public/resume.pdf`                                              |
| Theme colours                   | CSS variables at the top of `src/styles/global.css`                                          |

### Adding a project

```md
---
title: My Project
summary: One or two sentences.
tags: [robotics, ai, ar] # any of these
year: 2026
venue: IEEE ICRA # optional
image: ./my-project.jpg # optional, relative to the .md file
links:
  - { label: paper, href: "https://..." }
  - { label: code, href: "https://github.com/..." }
order: 3 # lower = earlier
---
```

## Hero scene

`src/components/hero/` — a deterministic simulation (`sim.ts`) of a robot exploring a room, with
diffusion-style trajectory predictions (`Predictions.tsx`), a lidar point cloud (`PointCloud.tsx`)
and AR detection tags (`ArLabels.tsx`). It pauses when off-screen and renders a single static frame
when the visitor prefers reduced motion.

## Deploy

Pushing to `master` builds and deploys to GitHub Pages via `.github/workflows/deploy.yml`.
