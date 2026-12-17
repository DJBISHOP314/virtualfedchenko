# Virtual Fedchenko AI bridge — private pilot

Version 0.6 runs local commands without a server. The model-powered fallback is optional and requires deploying this Worker. It is NOT active by default.

## Deploy

1. Create an OpenAI API project with billing and conservative spend controls. Create a dedicated API key; do not put it in GitHub or the browser. 
2. Create a Cloudflare account. From this directory run `npx wrangler login`, then `npx wrangler deploy`. Set secrets using `npx wrangler secret put OPENAI_API_KEY` and `npx wrangler secret put VF_ACCESS_TOKEN`. Use a strong random access token, not the API key. Optionally choose OPENAI_MODEL using a Worker environment variable.
3. Copy the HTTPS Worker URL. Open the simulator, Talk to me, AI connection settings. Enter that URL and the pilot access token. These values live only in the current tab.
4. Test both local and AI requests. Example AI-only request: "Repeat the experiment with five different Q settings from 1000 to 5000, each for ten minutes." Inspect the generated runs. The AI maps language to whitelisted actions, and the browser validates parameter ranges and executes the actual simulator functions. Do not treat model output as experimental data.

Origin is fixed to the GitHub Pages origin. An origin check alone is not authentication; the private access token is required. Rate limit binding is mandatory; Cloudflare rate limits are approximate and location-scoped, not a global hard budget. Keep this as an invitation-only pilot, rotate the token if leaked, and monitor API spend. Before public release, add per-user authentication or bot protection, an enforceable aggregate usage budget, and privacy notice. The client sends the command and compact state/history (not waveform data) to the configured AI server; the Worker uses store:false. Local speech recognition may separately use browser speech services. No secrets belong in frontend source. 

## Acceptance testing

Test start/pause/resume/new run, unit conversion, compound ringdown, plot expressions, history, CSV export, ambiguous requests, unsupported bob mass, unavailable server, rate limits, and attempts to change unknown parameters. Confirm both typed and spoken commands on Chrome. Check every action against the actual displayed settings. The prototype physics is illustrative. Import file selection, full multi-run overlays, arbitrary filtering, and physical uncertainty analysis are not implemented as voice actions.
