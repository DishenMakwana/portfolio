import { expect, test } from "bun:test";

test("materialized view shared reads preserve cache and refresh boundaries", async () => {
  const child = Bun.spawn(
    ["bun", "test", "./tests/fixtures/mv-shared-reads.scenario.ts"],
    {
      cwd: process.cwd(),
      stdout: "pipe",
      stderr: "pipe",
    }
  );
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  expect(exitCode, `${stdout}\n${stderr}`).toBe(0);
});
