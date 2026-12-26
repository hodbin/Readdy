// The address the app fetches book chapters from: a Cloudflare Worker (free
// plan) that hands on the content files of the repository and keeps them at
// the edge for a while. It holds no key and keeps nothing about a request.
// If the files move (another branch, a private repository, a bucket) only
// ORIGIN changes here; the app keeps its address. How it is put on
// Cloudflare: docs/checklists/content-server.md.
const ORIGIN =
  'https://raw.githubusercontent.com/hodbin/Readdy/claude/focused-franklin-j7siwu/content';
// Only a text file or its meanings in one language: content/texts/<id>.json,
// content/glossary/<language>/<id>.json.
const A_FILE = /^\/content\/((?:texts|glossary\/[A-Za-z-]{2,8})\/[a-z0-9-]+\.json)$/;
const KEPT_SECONDS = 300;

export default {
  async fetch(request) {
    const file = A_FILE.exec(new URL(request.url).pathname);
    if (!file) return new Response('Not found', { status: 404 });
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405 });
    }
    const answer = await fetch(`${ORIGIN}/${file[1]}`, {
      cf: { cacheTtl: KEPT_SECONDS, cacheEverything: true },
    });
    if (!answer.ok) return new Response('Not found', { status: 404 });
    return new Response(answer.body, {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': `public, max-age=${KEPT_SECONDS}`,
        'Access-Control-Allow-Origin': '*',
      },
    });
  },
};
