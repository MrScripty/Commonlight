# In-browser studio reference

[Back to the README](../README.md)

`studio/` is a static Vite and React app. It has no server side.

## What happens to a photo

1. `photo.ts` opens the file upright. It accepts anything the browser can decode, up to 40 MB and at least 300 pixels on each side.
2. `engine/face.ts` finds faces with YuNet and uses the largest.
3. `engine/matte.ts` separates the person with MODNet, drops anyone not joined to them, and removes the old room's colour from hair and soft edges.
4. `engine/frame.ts` puts the eyes at the same point and the face at the same height in a 1080 × 1350 portrait. It moves closer when the photo's edge cuts through someone's shoulders. The square is a 1080 × 1080 window into the same picture.
5. `engine/tone.ts` corrects colour and exposure, then applies the shared finish.
6. `backdrops.ts` paints the chosen backdrop, and `print.ts` combines and exports a JPEG. Exports carry no EXIF or location data because they are drawn from pixels.

### Skin tone

Colour cast is measured from background pixels only. Exposure is measured from the whole scene, and the person is read only to stop highlights clipping. Skin has no target tone, and `tests/studio-engine.test.ts` checks that the cast correction is the same for four different skin tones. Don't change this to expose for the face.

## Privacy

All processing runs in a Web Worker in the visitor's browser. The built page has a Content Security Policy with `connect-src 'self'`, so the browser blocks its scripts from sending data to another site. The browser tests check this, and check that a full run makes only GET requests to the site itself. There are no analytics. GitHub, as the host, sees ordinary page requests.

## Limits

- The first portrait downloads about 22 MB before compression: a 14.8 MB runtime, a 6.6 MB matting model and a 0.2 MB face model. The browser may cache them.
- Processing uses one CPU thread, because GitHub Pages can't send the headers that threaded WebAssembly needs.
- iPhone HEIC files open only in browsers that can decode them. The page asks for a JPEG, PNG or WebP otherwise.
- Fine flyaway hair can look soft, and chairs or objects touching the person may be kept.
- Strong coloured light on part of a face stays, because only the overall cast is corrected.
- Automated tests run in Chromium on generated people. Safari, Firefox and real phone cameras need a manual check.

## Demo people

The eight people in `studio/src/samples` are fictional. They were generated with Z-Image-Turbo and deliberately placed in different light. The cut-outs were made by the same engine visitors use. To rebuild them from a folder of photos, run `npm run studio:samples -- <folder>`.

`studio/public/preview.jpg` is the link preview image, captured from the page itself.

## Models and licences

| Part           | Source                                                                                | Licence    |
| -------------- | ------------------------------------------------------------------------------------- | ---------- |
| Face detection | [YuNet 2023mar](https://huggingface.co/opencv/face_detection_yunet) at `3cc26e7f1014` | MIT        |
| Matting        | [MODNet, 8-bit ONNX](https://huggingface.co/Xenova/modnet) at `fa2fa546052f`          | Apache-2.0 |
| Runtime        | ONNX Runtime Web 1.31.1                                                               | MIT        |
| Type           | Instrument Serif and Geist                                                            | OFL-1.1    |

The build writes every licence text to `third-party.txt`, linked from the page footer.

## Checks

- `npm run check` covers formatting, lint, types and the engine's unit tests along with the server edition.
- `npm run studio:build && npm run studio:test` runs the built site in Chromium at the same `/Commonlight/` path GitHub Pages uses.
- `.github/workflows/pages.yml` runs both studio commands on pull requests. On `main` it publishes the exact build that passed.
