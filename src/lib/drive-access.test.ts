import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { driveAccessCandidates, isDriveLinkPublic } from "./drive-access";

const link = "https://drive.google.com/file/d/abc_123-XYZ/view?usp=sharing";

describe("public Drive proof access", () => {
  it("accepts a public link when any Google image endpoint loads", async () => {
    const candidates = driveAccessCandidates(link);
    assert.equal(candidates.length, 3);

    for (const reachable of candidates) {
      assert.equal(await isDriveLinkPublic(link, async (url) => url === reachable), true);
    }
  });

  it("rejects the link only when every public image endpoint fails", async () => {
    assert.equal(await isDriveLinkPublic(link, async () => false), false);
    assert.equal(await isDriveLinkPublic(link, async () => { throw new Error("load error"); }), false);
  });

  it("does not attempt to load a link without a Drive file id", async () => {
    let attempts = 0;
    const accessible = await isDriveLinkPublic("https://example.com/proof.png", async () => {
      attempts += 1;
      return true;
    });
    assert.equal(accessible, false);
    assert.equal(attempts, 0);
  });
});
