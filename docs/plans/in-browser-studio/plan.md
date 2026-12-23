# In-browser studio

**Outcome:** a public link where a BC + AI member can take or upload a photo and download a portrait that matches everyone else's.

## Decisions

- **Everything runs in the browser.** BC + AI has no AI server, and hosted image endpoints would mean uploading faces. A static page also removes the storage, session and hosting work the server edition needs.
- **Nothing is generated.** BC + AI's own guidance is to use the real photo untouched and build the art around it. Commonlight changes framing, backdrop, overall colour and exposure only.
- **The 8-bit matting model ships.** Compared side by side on the samples, it looked nearly the same as the 25.9 MB version at 6.6 MB, and was faster.
- **The server edition stays** for galleries and sharing.

## Acceptance

1. Camera, upload and sample photos each produce a portrait and both downloads.
2. No photo data leaves the page.
3. The page works by keyboard and at 320 pixels wide.
4. Failures explain what to do and can be retried.
5. The published GitHub Pages link passes the sample flow.

Items 1 to 4 are covered by `studio/tests/studio.spec.ts`. Item 5 is checked by hand after deployment.
