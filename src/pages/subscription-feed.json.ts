import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

// The Worker polls the deployed site, so a failed Pages build never triggers mail.
export const GET: APIRoute = async () => {
  const posts = await getCollection('posts', ({ data }) => !data.draft);
  return Response.json({
    builtAt: Date.now(),
    posts: posts.map(({ slug, data }) => ({
      slug, title: data.title, description: data.description,
      titleEn: data.titleEn, dekEn: data.dekEn,
    })),
  });
};
