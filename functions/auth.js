// GitHub OAuth entry point for the Decap CMS admin panel.
// Reached at /auth — redirects the popup to GitHub's consent screen.
export const onRequest = async ({ request, env }) => {
  const url = new URL(request.url);

  const params = new URLSearchParams({
    client_id: env.OAUTH_CLIENT_ID,
    scope: "repo,user",
    redirect_uri: `${url.origin}/callback`,
  });

  return Response.redirect(`https://github.com/login/oauth/authorize?${params}`, 302);
};
