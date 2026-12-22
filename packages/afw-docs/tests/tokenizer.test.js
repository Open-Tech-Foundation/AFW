import { expect, test } from "../../esdev-plugin-afw/tests/site/harness.js";
import vectors from "../search/tokenizer-vectors.json" with { type: "json" };
import { tokenize } from "../search.js";

test("matches the shared tokenizer vectors", () => {
  for (const vector of vectors) expect(tokenize(vector.input)).toEqual(vector.tokens);
});
