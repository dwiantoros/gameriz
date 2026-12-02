// gameriz.com -> www.gameriz.com, keeping the path and query string (301 = permanent, passes SEO signals).
export default {
  fetch(req: Request, env: { CANONICAL_ORIGIN: string }): Response {
    const url = new URL(req.url);
    return Response.redirect(env.CANONICAL_ORIGIN + url.pathname + url.search, 301);
  },
};
