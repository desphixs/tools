/** A bundled, locally generated example; it uses the same asset path as an upload. */
export async function createSampleScreenshot(): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = 1440;
  canvas.height = 900;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("The sample image could not be created in this browser.");
  const rect = (x: number, y: number, width: number, height: number, color: string, radius = 0) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fill();
  };
  rect(0, 0, 1440, 900, "#f4f5f7");
  rect(0, 0, 260, 900, "#202c3c");
  rect(40, 45, 36, 36, "#a9d6c7", 10);
  ctx.fillStyle = "#ffffff"; ctx.font = "600 25px sans-serif"; ctx.fillText("Workspace", 94, 71);
  ctx.font = "20px sans-serif";
  ["Overview", "Projects", "Calendar", "Settings"].forEach((label, index) => {
    if (index === 0) rect(24, 125, 212, 48, "#354659", 10);
    ctx.fillStyle = index === 0 ? "#ffffff" : "#b8c4d1";
    ctx.fillText(label, 48, 157 + index * 64);
  });
  ctx.fillStyle = "#202c3c"; ctx.font = "600 38px sans-serif"; ctx.fillText("Good morning", 320, 100);
  ctx.font = "21px sans-serif"; ctx.fillStyle = "#64748b"; ctx.fillText("Here's what's happening today.", 320, 140);
  rect(320, 190, 1040, 220, "#e1f0e9", 20);
  ctx.fillStyle = "#284c43"; ctx.font = "600 30px sans-serif"; ctx.fillText("Make room for your best work", 360, 260);
  ctx.font = "20px sans-serif"; ctx.fillText("A little progress adds up.", 360, 302);
  rect(360, 332, 155, 46, "#315e51", 10);
  ctx.fillStyle = "#ffffff"; ctx.font = "600 18px sans-serif"; ctx.fillText("View projects", 378, 362);
  [320, 675, 1030].forEach((x, index) => {
    rect(x, 450, 330, 220, "#ffffff", 16);
    ctx.fillStyle = "#64748b"; ctx.font = "18px sans-serif"; ctx.fillText(["In progress", "Completed", "Upcoming"][index], x + 28, 500);
    ctx.fillStyle = "#202c3c"; ctx.font = "600 45px sans-serif"; ctx.fillText(["08", "24", "03"][index], x + 28, 565);
    rect(x + 28, 604, 260, 8, "#e5e7eb", 4);
    rect(x + 28, 604, [150, 210, 90][index], 8, "#81b9a7", 4);
  });
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error("The sample image could not be created.")), "image/png"));
  return new File([blob], "sample-screenshot.png", { type: "image/png" });
}
