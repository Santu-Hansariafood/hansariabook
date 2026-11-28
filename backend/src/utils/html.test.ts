import assert from "node:assert/strict";
import test from "node:test";
import { escapeHtml } from "./html";

test("escapes HTML text and attribute delimiters", () => {
  assert.equal(
    escapeHtml(`<b title="one">& 'two'</b>`),
    "&lt;b title=&quot;one&quot;&gt;&amp; &#39;two&#39;&lt;/b&gt;",
  );
});
