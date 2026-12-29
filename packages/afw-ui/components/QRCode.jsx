// QRCode — a link or a text for a phone's camera.
//
//   <QRCode value="https://example.com/t/4821" label="Your ticket" />
//
// - Drawn as one SVG on the server too: no canvas, no request to a service that would learn
//   what is in it.
// - Dark on white in both color modes, with the empty edge scanners need: many can't read it the
//   other way round. Keep it 2cm or wider on paper.
// - `level` is how much of it may be damaged or covered: "L" 7%, "M" 15%, "Q" 25%, "H" 30%.
// - Someone on that phone can't scan it: show the link beside it too.
// - A text too long for one (about 2,300 characters at "M") draws nothing and says so in the console.

import { length, styles } from "../internal/style.js";
import { qrMatrix, qrPath } from "../internal/qr.js";
import { uiText } from "../internal/texts.js";

const QUIET = 4;

export function QRCode({ value, label, size = 160, level = "M", ...rest }) {
  const draw = (text, how) => {
    const grid = qrMatrix(text ?? "", how);
    if (!grid) console.warn("QRCode: the value is too long for a QR code");
    return grid && { side: grid.length + QUIET * 2, path: qrPath(grid, QUIET) };
  };
  const code = $derived(draw(value, level));
  return (
    <>
      {code ? (
        <svg {...rest} class={["afw-ui-qr", rest.class]} role="img" aria-label={label ?? uiText("qrCode")} viewBox={`0 0 ${code.side} ${code.side}`} shape-rendering="crispEdges" style={styles({ "inline-size": length(size) }, rest.style)}>
          <rect width="100%" height="100%" fill="#fff" />
          <path d={code.path} fill="#000" />
        </svg>
      ) : null}
    </>
  );
}
