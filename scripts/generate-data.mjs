import { localizeMedia } from "./localize-media.mjs";
import fs from "node:fs";

const API_BASE = "https://valorant-api.com/v1";
const LANGUAGE = "zh-CN";
const OUTPUT_PATH = "public/loadout-data.json";
const COSMETIC_OUTPUT_PATH = "public/cosmetic-data.json";
const STATS_OUTPUT_PATH = "app/generated/valorant-stats.json";

// valorant-api carries no release dates, so the "when did this skin go live" data
// comes from valorant.gs, whose items feed exposes `released`. Its `key` is the
// uuid of the skin's first level, hence the level lookup below.
const RELEASE_SOURCE = "https://valorant.gs/api/items/";

const rarityByTierRank = {
  0: "Select",
  1: "Deluxe",
  2: "Premium",
  3: "Exclusive",
  4: "Ultra",
};

async function fetchApi(endpoint, attempts = 3) {
  const url = `${API_BASE}/${endpoint}?language=${LANGUAGE}`;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "ValorantBuild data updater" },
      });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      const payload = await response.json();
      if (!Array.isArray(payload.data)) throw new Error("响应缺少 data 数组");
      return payload.data;
    } catch (error) {
      if (attempt === attempts) throw new Error(`获取 ${endpoint} 失败：${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
}

function colorFromTier(tier) {
  const value = tier?.highlightColor;
  return value ? `#${value.slice(0, 6)}` : "#718791";
}

const uuidKey = value => String(value ?? "").replace(/-/g, "").toLowerCase();

// Hand-curated fallback: bundle uuid -> first day the bundle was sold. valorant.gs
// only knows release dates for battle-pass skins, so store skins inherit the date
// of the bundle that introduced them.
const BUNDLE_TABLE_PATH = "scripts/bundle-releases.json";

function readBundleTable() {
  try {
    return JSON.parse(fs.readFileSync(BUNDLE_TABLE_PATH, "utf8"));
  } catch (error) {
    console.warn(`未能读取礼包日期表：${error.message}`);
    return {};
  }
}

async function fetchReleases() {
  // Release dates only drive the ordering inside one quality tier; the rest of the
  // data must still build, so a missing source degrades to "no dates known".
  const bundleDates = readBundleTable();
  try {
    const response = await fetch(RELEASE_SOURCE, {
      headers: { "User-Agent": "ValorantBuild data updater" },
    });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    const payload = await response.json();
    const items = Array.isArray(payload) ? payload : payload.items;
    if (!Array.isArray(items)) throw new Error("响应缺少 items 数组");
    const releases = new Map();
    const obtains = new Map();
    for (const item of items) {
      if (item.kind !== "skin") continue;
      const key = uuidKey(String(item.key).replace(/^item:/, ""));
      if (item.obtain) obtains.set(key, item.obtain);
      // A skin can sit in several bundles; the earliest one is the original release.
      const fromBundles = (item.bundles ?? [])
        .map(bundle => bundleDates[bundle])
        .filter(Boolean)
        .sort();
      const released = item.released ?? fromBundles[0] ?? null;
      if (released) releases.set(key, released);
    }
    return { releases, obtains };
  } catch (error) {
    console.warn(`未能获取上架日期，同品质排序将退回原始顺序：${error.message}`);
    return { releases: new Map(), obtains: new Map() };
  }
}

const [weapons, buddies, cards, titles, sprays, flexes, contentTiers, releases] = await Promise.all([
  fetchApi("weapons"),
  fetchApi("buddies"),
  fetchApi("playercards"),
  fetchApi("playertitles"),
  fetchApi("sprays"),
  fetchApi("flex"),
  fetchApi("contenttiers"),
  fetchReleases(),
]);

const releaseOf = skin => {
  for (const level of skin.levels ?? []) {
    const key = uuidKey(level.uuid);
    if (releases.releases.has(key) || releases.obtains.has(key)) {
      return {
        releasedAt: releases.releases.get(key) ?? null,
        obtain: releases.obtains.get(key) ?? null,
      };
    }
  }
  const key = uuidKey(skin.uuid);
  return {
    releasedAt: releases.releases.get(key) ?? null,
    obtain: releases.obtains.get(key) ?? null,
  };
};

const generatedAt = new Date().toISOString();
const tierMap = new Map(contentTiers.map((tier) => [tier.uuid, tier]));
const output = {
  generatedAt,
  weapons: weapons.map((weapon) => ({
    id: weapon.uuid,
    name: weapon.displayName,
    category: weapon.category.replace("EEquippableCategory::", ""),
    defaultSkinId: weapon.defaultSkinUuid,
    icon: weapon.displayIcon,
    skins: weapon.skins
      .filter((skin) => !skin.displayName.includes("从个人最爱中随机选择"))
      .map((skin) => {
        const tier = tierMap.get(skin.contentTierUuid);
        if (skin.contentTierUuid && !tier) {
          throw new Error(
            `皮肤 ${skin.displayName} 引用了未知品质 UUID：${skin.contentTierUuid}`,
          );
        }
        const rarity = rarityByTierRank[tier?.rank] ?? null;
        if (tier && !rarity) {
          throw new Error(
            `未知品质等级：${tier.displayName}（rank=${tier.rank}, uuid=${tier.uuid}）`,
          );
        }
        const source = releaseOf(skin);
        return {
          id: skin.uuid,
          name: skin.displayName,
          rarity,
          rarityName: tier?.displayName ?? "默认",
          rarityRank: tier?.rank ?? -1,
          rarityColor: colorFromTier(tier),
          rarityIcon: tier?.displayIcon ?? null,
          icon: skin.displayIcon ?? skin.levels[0]?.displayIcon ?? null,
          releasedAt: source.releasedAt,
          obtain: source.obtain,
          battlePass: source.obtain === "pass",
          chromas: skin.chromas.map((chroma, index) => ({
            id: chroma.uuid,
            name: chroma.displayName,
            render: chroma.fullRender ?? chroma.displayIcon,
            swatch: chroma.swatch,
            isDefault: index === 0,
          })),
        };
      }),
  })),
  buddies: buddies.map((buddy) => ({
    id: buddy.uuid,
    name: buddy.displayName,
    icon: buddy.displayIcon ?? buddy.levels[0]?.displayIcon ?? null,
  })),
};

const cosmeticOutput = {
  cards: cards.map((card) => ({
    id: card.uuid,
    name: card.displayName,
    icon: card.largeArt ?? card.wideArt ?? card.displayIcon,
  })),
  titles: titles
    .map((title) => ({
      id: title.uuid,
      name: title.titleText || title.displayName || "未命名称号",
    }))
    .filter((title) => title.name.trim()),
  sprays: sprays.map((spray) => ({
    id: spray.uuid,
    name: spray.displayName,
    icon: spray.fullTransparentIcon ?? spray.displayIcon ?? null,
  })),
  flexes: flexes.map((flex) => ({
    id: flex.uuid,
    name: flex.displayName,
    icon: flex.displayIcon ?? null,
  })),
};

const stats = {
  generatedAt,
  weaponCount: output.weapons.length,
  skinCount: output.weapons.reduce((sum, weapon) => sum + weapon.skins.length, 0),
  datedSkinCount: output.weapons.reduce(
    (sum, weapon) => sum + weapon.skins.filter(skin => skin.releasedAt).length,
    0,
  ),
  buddyCount: output.buddies.length,
};

fs.mkdirSync("app/generated", { recursive: true });
const [loadoutJson, cosmeticJson] = await localizeMedia(output, cosmeticOutput);
fs.writeFileSync(OUTPUT_PATH, loadoutJson);
fs.writeFileSync(COSMETIC_OUTPUT_PATH, cosmeticJson);
fs.writeFileSync(STATS_OUTPUT_PATH, `${JSON.stringify(stats, null, 2)}\n`);

console.log(
  `已更新 ${stats.weaponCount} 把武器、${stats.skinCount} 款皮肤、${stats.buddyCount} 个挂饰` +
    `（其中 ${stats.datedSkinCount} 款有上架日期）。`,
);
