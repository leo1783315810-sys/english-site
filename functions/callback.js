// GitHub OAuth callback for the Decap CMS admin panel.
// Exchanges the one-time code for an access token, then hands it back
// to the CMS window using the handshake Decap expects.
export const onRequest = async ({ request, env }) => {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");

  if (!code) return new Response("Missing code", { status: 400 });

  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_id: env.OAUTH_CLIENT_ID,
      client_secret: env.OAUTH_CLIENT_SECRET,
      code,
    }),
  });

  const tokenData = await tokenRes.json();
  const token = tokenData.access_token;

  if (!token) {
    return new Response("Token exchange failed: " + JSON.stringify(tokenData), {
      status: 400,
      headers: { "Content-Type": "text/plain" },
    });
  }

  const message = "authorization:github:success:" + JSON.stringify({ token, provider: "github" });
  const literal = JSON.stringify(message);

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Authorising...</title></head><body>
<script>
  function receiveMessage(message) {
    window.opener.postMessage(${literal}, message.origin);
    window.removeEventListener("message", receiveMessage, false);
  }
  window.addEventListener("message", receiveMessage, false);
  window.opener.postMessage("authorizing:github", "*");
</script>
</body></html>`;

  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
};
