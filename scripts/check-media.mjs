import fs from "node:fs";
import path from "node:path";

const base = path.resolve(process.argv[2] || "public");
const paths = new Set();
function validateImage(value) {
  if (typeof value !== "string") return;
  if (/^https?:\/\//i.test(value)) throw Error("发现外链 " + value);
  if (value.startsWith("/media/")) paths.add(value);
}
for (const catalog of ["loadout-data.json", "cosmetic-data.json"]) {
  JSON.parse(fs.readFileSync(path.join(base, catalog), "utf8"), (_, value) => {
    validateImage(value);
    return value;
  });
}
const previews = JSON.parse(fs.readFileSync("app/generated/skin-previews.json", "utf8"));
for (const id of previews) paths.add("/skins/" + id + ".webp");
const data = JSON.parse(fs.readFileSync(path.join(base, "loadout-data.json"), "utf8"));
for (const weapon of data.weapons) paths.add("/standard/" + weapon.id + ".webp");
paths.add("/standard/card.png");
for (let level = 0; level <= 480; level += 20) paths.add("/levels/" + (level || 1) + ".png");
for (const name of paths) {
  const file = path.join(base, name);
  const size = fs.statSync(file, { throwIfNoEntry: false })?.size;
  if (!size) throw Error("图片缺失 " + name);
}
console.log("已验证本地图片 " + paths.size);
