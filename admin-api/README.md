# Ikinovac editor service

Deploy only admin-api as a dedicated Vercel Node.js project (Other preset, no build step). Keep the public site on GitHub Pages. Do not expose production variables to previews. Set these production environment variables in the Vercel dashboard, never in the repository.

- CMS_EMAIL — authorized editor email
- CMS_PASSWORD_HASH — salt:hex digest produced by the local command below
- CMS_SESSION_SECRET — independent random value, at least 32 bytes
- CMS_GITHUB_TOKEN — fine-grained token limited to satitech-official/ikinovac-global-engineering-platform, Contents read/write. The server writes only data/site-cms.json and generated image paths under public/assets/cms. Revoke and replace the token if disclosed.

Generate the password verifier on a trusted local machine using Bash and Node. Paste only the resulting verifier into the sensitive environment variable.

```bash
read -rs -p 'Password: ' CMS_PASS
printf '%s' "$CMS_PASS" | node -e 'const c=require("node:crypto"),s=c.randomBytes(16).toString("hex");console.log(s+":"+c.scryptSync(require("node:fs").readFileSync(0),s,64,{N:131072,r:8,p:1,maxmem:256<<20}).toString("hex"))'
unset CMS_PASS
node -e 'console.log(require("node:crypto").randomBytes(40).toString("hex"))'
```

Run node --test cms.test.js locally. The tests simulate the GitHub API. Set a shared rate limit in Vercel for /api/cms before production, as the built-in login limiter is per instance. Sessions reside in tab memory and last one hour. Signing out removes the local token. Rotate the session secret to invalidate all outstanding tokens.

Set NEXT_PUBLIC_IKINOVAC_CMS_URL to the verified production https://PROJECT.vercel.app/api/cms endpoint in the GitHub Pages build environment before releasing the frontend. This URL is public. Only the official www origin is accepted. Verify sign-in, invalid login, gallery and page edits, publish, GitHub Actions deployment, public metadata and sign-out. Restore test content. Never enter credentials on a preview or unverified domain.
