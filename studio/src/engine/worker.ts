import { develop, finish, type Developed } from "./develop";
import type { Reply, Request } from "./messages";
import { models } from "./models";
import { PortraitError } from "./raster";

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<Request>) => void) | null;
  postMessage(reply: Reply, transfer?: Transferable[]): void;
};
let latest = 0;
let current: Developed | undefined;

async function handle(request: Request) {
  const { id, adjust } = request;
  const progress = (
    reply: Omit<Extract<Reply, { kind: "progress" }>, "id" | "kind">,
  ) => {
    if (id === latest) scope.postMessage({ id, kind: "progress", ...reply });
  };
  try {
    if (request.kind === "develop") {
      current = undefined;
      try {
        progress({ step: "loading", fraction: 0 });
        const tools = await models((fraction) =>
          progress({ step: "loading", fraction }),
        );
        const developed = await develop(request.photo, tools, (step) =>
          progress({ step }),
        );
        // A newer photo has replaced this one; the page has moved on.
        if (id !== latest) return;
        current = developed;
      } finally {
        request.photo.close();
      }
    }
    if (!current) return;
    const cutout = finish(current, adjust);
    scope.postMessage({ id, kind: "done", cutout, notes: current.notes }, [
      cutout,
    ]);
  } catch (cause) {
    const known = cause instanceof PortraitError;
    if (!known) console.error(cause);
    scope.postMessage({
      id,
      kind: "failed",
      code: known ? cause.code : "unavailable",
      message: known
        ? cause.message
        : "Something went wrong while editing this photo. Try again, or use a different photo.",
    });
  }
}

scope.onmessage = ({ data }) => {
  latest = data.id;
  void handle(data);
};
