"use client";

import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  B,
  CLASSES,
  CLASS_IDS,
  I,
  MOUNTS,
  POTIONS,
  SATCHEL_SLOTS,
  describePotion,
  mountItemId,
  mountSpeedText,
  outfitSetItemId,
  type ClassId,
} from "@solrift/shared";
import { useAuth } from "../auth/store";
import { useToken } from "../token/store";
import { useUi } from "../ui/store";
import { GiftIcon } from "./GiftShop";
import { TokenIcon } from "./TokenPurse";
import { PouchIcon } from "./SatchelPanel";
import "./shopWindow.css";

type Cat = "services" | "dungeon" | "supplies" | "potions" | "mounts" | "outfits";

/** A blocky picture from rows of letters, in the same style as the coin and the $SOLRIFT gem. */
function Pixels({
  rows,
  colors,
  size,
}: {
  rows: readonly string[];
  colors: Record<string, string>;
  size: number;
}) {
  const w = rows[0].length;
  const h = rows.length;
  const rects = rows.flatMap((row, y) =>
    [...row].flatMap((c, x) =>
      colors[c]
        ? [
            <rect
              key={`${x},${y}`}
              x={x}
              y={y}
              width={1}
              height={1}
              fill={colors[c]}
            />,
          ]
        : [],
    ),
  );
  return (
    <svg
      width={size}
      height={Math.round((size * h) / w)}
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {rects}
    </svg>
  );
}

/** A hero's head and shoulders: one more character on the wallet. */
const HERO_ROWS = [
  "...OOOOOO...",
  "..OHHHHHHO..",
  ".OHHHHHHHHO.",
  ".OHSSSSSSHO.",
  ".OSSOSSOSSO.",
  ".OSSSSSSSSO.",
  "..OSSssSSO..",
  "...OOOOOO...",
  ".OBBBGGBBBO.",
  "OBBBBGGBBBBO",
  "ObbBBBBBBbbO",
  "OOOOOOOOOOOO",
];
const HERO_COLORS = {
  O: "#1a1008",
  H: "#7a4522",
  S: "#f0c090",
  s: "#c98f62",
  B: "#4a86e0",
  b: "#2d5aa8",
  G: "#ffd45e",
};
/** A gold key with a round bow: the Hollow Key. */
const KEY_ROWS = [
  "....OOOO....",
  "...OYYYYO...",
  "..OYYooYYO..",
  "..OYo..oYO..",
  "..OYYooYYO..",
  "...OYYYYO...",
  "....OYYO....",
  "....OYyO....",
  "....OYYOOO..",
  "....OYyYYO..",
  "....OYYOOO..",
  "....OYyO....",
  "....OOOO....",
];
const KEY_COLORS = { O: "#2a1a05", Y: "#ffd45e", y: "#c28a22", o: "#5a3a0a" };

/** What a thing for sale looks like: a picture from the game's own items, or one drawn here. */
interface Look {
  item?: number;
  sprite?: "hero" | "key" | "pouch";
}

function Picture({ look, size }: { look: Look; size: number }) {
  const api = useUi((s) => s.api);
  if (look.sprite === "hero")
    return <Pixels rows={HERO_ROWS} colors={HERO_COLORS} size={size * 0.8} />;
  if (look.sprite === "key")
    return <Pixels rows={KEY_ROWS} colors={KEY_COLORS} size={size * 0.62} />;
  if (look.sprite === "pouch") return <PouchIcon size={size * 0.8} />;
  if (look.item !== undefined && api) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        className="sx-img"
        src={api.icons.url(look.item)}
        width={size}
        height={size}
        alt=""
        draggable={false}
      />
    );
  }
  return <GiftIcon size={size * 0.8} />;
}

/** One entry of the shop: what is shown on its card and in the panel, and what buying it does. */
interface Entry {
  key: string;
  cat: Cat;
  name: string;
  blurb: string;
  price: number | null;
  look: Look;
  /** The colour of its frame and glow. */
  accent: string;
  /** A small tag on the card: a tier, or "Kept for good". */
  tag: string;
  tagTone: string;
  /** Lines of fact for the panel. */
  facts: { label: string; value: ReactNode }[];
  /** Pips (owned out of the most there are to buy). */
  owned?: number;
  max?: number;
  /** Why it cannot be bought even with the balance (full bags), or null. */
  blocked: string | null;
  /** What the price slot says when there is none (all bought). */
  soldOut: string;
  swatch?: { shirt: string; trim: string; glow: string };
  buy(): void;
}

const ACCENT = {
  slot: "#b98cff",
  tab: "#ffd24a",
  key: "#5fe0d0",
  kit: "#ff7a5c",
  potion: "#4cc2ff",
  mount: "#b46cff",
  satchel: "#e0a040",
};
const TIER_TONE: Record<string, string> = {
  common: "#aeb6c2",
  rare: "#5fa8ff",
  epic: "#c28aff",
};

function Pips({ owned, max }: { owned: number; max: number }) {
  const n = Math.min(max, 12);
  if (n <= 0) return null;
  return (
    <span className="sx-pips" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} className={i < owned ? "on" : ""} />
      ))}
    </span>
  );
}

function Swatch({ s }: { s: { shirt: string; trim: string; glow: string } }) {
  return (
    <span className="sx-swatch" aria-hidden="true">
      <i style={{ background: s.shirt }} />
      <i style={{ background: s.trim }} />
      <i style={{ background: s.glow, boxShadow: `0 0 6px ${s.glow}` }} />
    </span>
  );
}

const CATS: { id: Cat; label: string; hint: string; look: Look }[] = [
  {
    id: "services",
    label: "Heroes & Stash",
    hint: "Room that stays yours",
    look: { sprite: "hero" },
  },
  {
    id: "dungeon",
    label: "Dungeon",
    hint: "Keys for the Hollow Deep",
    look: { sprite: "key" },
  },
  {
    id: "supplies",
    label: "Supplies",
    hint: "Mend your gear",
    look: { item: I.REPAIR_KIT },
  },
  {
    id: "potions",
    label: "Potions",
    hint: "Drink for a boost",
    look: { item: I.SPEED_POTION_LARGE },
  },
  {
    id: "mounts",
    label: "Mounts",
    hint: "Fenrir, the great wolves",
    look: { item: mountItemId("fenrir") },
  },
  {
    id: "outfits",
    label: "Outfits",
    hint: "A look of your own",
    look: { item: outfitSetItemId("sunforged") },
  },
];

/**
 * The Shop window, opened by the gift on the left edge (multiplayer only): what $SOLRIFT buys, from the balance the wallet has earned.
 * A shelf of cards in the middle, the categories on the left, and the thing you have picked on the right, with its price and a Buy
 * button that asks twice (the tokens are real). Nothing here makes anyone stronger: it is room, access and style.
 */
export function ShopWindow() {
  const open = useUi((s) => s.giftShopOpen);
  const api = useUi((s) => s.api);
  const heroClass = useUi((s) => s.cls?.id ?? null);
  const info = useToken((s) => s.info);
  const infoStatus = useToken((s) => s.infoStatus);
  const me = useToken((s) => s.me);
  const busy = useToken((s) => s.busy);
  const error = useToken((s) => s.error);
  const notice = useToken((s) => s.notice);
  const buy = useToken((s) => s.buy);
  const loadMe = useToken((s) => s.loadMe);
  const loadInfo = useToken((s) => s.loadInfo);
  const status = useAuth((s) => s.status);
  const [cat, setCat] = useState<Cat>("services");
  const [classTab, setClassTab] = useState<ClassId | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);

  const live = info?.live ?? false;
  const signedIn = status === "in";

  // Opening it reads the prices and the balance again, and forgets what the last purchase said.
  useEffect(() => {
    if (!open) return;
    useToken.setState({ error: "", notice: "" });
    setArmed(null);
    void loadInfo();
    if (live && signedIn) void loadMe();
  }, [open, live, signedIn, loadInfo, loadMe]);

  // The second click has a few seconds: after that the Buy button is a plain one again.
  useEffect(() => {
    if (!armed) return;
    const id = window.setTimeout(() => setArmed(null), 3500);
    return () => window.clearTimeout(id);
  }, [armed]);

  const balance = me?.balance ?? 0;
  const bagFree = me?.bagFree ?? null;
  const shownClass: ClassId = classTab ?? heroClass ?? CLASS_IDS[0];

  const entries = useMemo<Entry[]>(() => {
    if (!me) return [];
    const list: Entry[] = [];
    for (const g of me.shop) {
      if (g.sku === "repair-kit") {
        // An item, not a permission: it goes straight into the bags and is used from there.
        list.push({
          key: g.sku,
          cat: "supplies",
          name: g.name,
          blurb: g.blurb,
          price: g.price,
          look: { item: I.REPAIR_KIT },
          accent: ACCENT.kit,
          tag: "Used up",
          tagTone: "#ff8a6a",
          facts: [
            {
              label: "In your bags",
              value: g.owned > 0 ? String(g.owned) : "None yet",
            },
            { label: "Mends", value: "One armor, shield, tool or weapon" },
            {
              label: "Goes to",
              value: "Your inventory; right-click it, then pick the item",
            },
          ],
          blocked:
            bagFree === 0 && g.owned % 16 === 0
              ? "There is not enough space in your inventory."
              : null,
          soldOut: "Not for sale",
          buy: () => void buy(g.sku),
        });
        continue;
      }
      if (g.sku.startsWith("satchel:")) {
        // A consumable of three sizes: one is opened when none is in use, and each note banked uses one of its slots up.
        const slots = SATCHEL_SLOTS[Number(g.sku.slice(8)) - 1] ?? 0;
        list.push({
          key: g.sku,
          cat: "supplies",
          name: g.name,
          blurb: g.blurb,
          price: g.price,
          look: { sprite: "pouch" },
          accent: ACCENT.satchel,
          tag: `${slots} slots`,
          tagTone: "#ffd24a",
          facts: [
            { label: "In stock", value: g.owned > 0 ? String(g.owned) : "None" },
            { label: "Slots", value: `${slots} Token Notes in all` },
            {
              label: "Used up",
              value: "Each note you bank uses one slot; none left, it is gone",
            },
            { label: "Belongs to", value: "Your wallet, for every hero" },
          ],
          owned: g.owned,
          max: g.max,
          blocked: null,
          soldOut: "You hold the most",
          buy: () => void buy(g.sku),
        });
        continue;
      }
      const mount = g.sku.startsWith("mount:")
        ? MOUNTS.find((m) => g.sku === `mount:${m.id}`)
        : undefined;
      if (mount) {
        list.push({
          key: g.sku,
          cat: "mounts",
          name: g.name,
          blurb: g.blurb,
          price: g.price,
          look: { item: mountItemId(mount.id) },
          accent: ACCENT.mount,
          tag: "Mount",
          tagTone: ACCENT.mount,
          facts: [
            { label: "Speed", value: mountSpeedText(mount) },
            { label: "Needs", value: `Level ${mount.level}` },
            {
              label: "In your bags",
              value: g.owned > 0 ? String(g.owned) : "None yet",
            },
            {
              label: "Goes to",
              value: "Your inventory; right-click it to set it in the mount slot, then press H",
            },
          ],
          blocked:
            bagFree === 0 ? "There is not enough space in your inventory." : null,
          soldOut: "Not for sale",
          buy: () => void buy(g.sku),
        });
        continue;
      }
      const potion = g.sku.startsWith("potion:")
        ? POTIONS.find((p) => g.sku === `potion:${p.effect}-${p.size}`)
        : undefined;
      if (potion) {
        const says = describePotion(potion);
        list.push({
          key: g.sku,
          cat: "potions",
          name: g.name,
          blurb: g.blurb,
          price: g.price,
          look: { item: potion.item },
          accent: potion.color,
          tag: potion.size === "large" ? "Large" : "Small",
          tagTone: potion.color,
          facts: [
            {
              label: "In your bags",
              value: g.owned > 0 ? String(g.owned) : "None yet",
            },
            { label: "Effect", value: says.effect },
            { label: "Lasts", value: says.lasts },
            {
              label: "Goes to",
              value: "Your inventory; right-click it to drink",
            },
          ],
          blocked:
            bagFree === 0 && g.owned % 16 === 0
              ? "There is not enough space in your inventory."
              : null,
          soldOut: "Not for sale",
          buy: () => void buy(g.sku),
        });
        continue;
      }
      const key =
        g.sku === "hero-slot"
          ? "slot"
          : g.sku === "stash-tab"
            ? "tab"
            : g.sku === "hollow-key"
              ? "key"
              : "other";
      list.push({
        key: g.sku,
        cat: g.consumable ? "dungeon" : "services",
        name: g.name,
        blurb: g.blurb,
        price: g.price,
        look:
          key === "slot"
            ? { sprite: "hero" }
            : key === "key"
              ? { sprite: "key" }
              : key === "tab"
                ? { item: B.CHEST }
                : { item: I.HOLLOW_SIGIL },
        accent:
          key === "slot"
            ? ACCENT.slot
            : key === "tab"
              ? ACCENT.tab
              : ACCENT.key,
        tag: g.consumable ? "Used up" : "Kept for good",
        tagTone: g.consumable ? "#5fe0d0" : "#ffd24a",
        facts: [
          {
            label: g.consumable ? "You hold" : "Bought",
            value: `${g.owned}${g.max ? ` of ${g.max}` : ""}`,
          },
          {
            label: "Belongs to",
            value: g.consumable
              ? "Your wallet, for any hero"
              : "Your wallet, for every hero",
          },
        ],
        owned: g.owned,
        max: g.max,
        blocked: null,
        soldOut: g.consumable ? "You hold the most" : "All bought",
        buy: () => void buy(g.sku),
      });
    }
    for (const o of me.outfits.filter((x) => x.cls === shownClass)) {
      let item: number | undefined;
      try {
        item = outfitSetItemId(o.id);
      } catch {
        item = undefined;
      }
      list.push({
        key: `outfit:${o.id}`,
        cat: "outfits",
        name: o.name,
        blurb: o.blurb,
        price: o.price,
        look: item !== undefined ? { item } : {},
        accent: o.glow,
        tag: o.tier,
        tagTone: TIER_TONE[o.tier] ?? "#aeb6c2",
        facts: [
          { label: "Made for", value: CLASSES[o.cls].name },
          {
            label: "In your bags",
            value: o.have > 0 ? String(o.have) : "None yet",
          },
          {
            label: "Goes to",
            value: "Your inventory, then worn from the outfit slot",
          },
        ],
        blocked:
          bagFree === 0 ? "There is not enough space in your inventory." : null,
        soldOut: "Not for sale",
        swatch: { shirt: o.shirt, trim: o.trim, glow: o.glow },
        buy: () => void buy(`outfit:${o.id}`),
      });
    }
    return list;
  }, [me, shownClass, bagFree, buy]);

  if (!open || !api) return null;

  const shelf = entries.filter((e) => e.cat === cat);
  const picked = shelf.find((e) => e.key === sel) ?? shelf[0] ?? null;
  const count = (c: Cat) => entries.filter((e) => e.cat === c).length;

  const reason = (e: Entry): string | null => {
    if (e.price === null) return null;
    if (e.blocked) return e.blocked;
    if (balance < e.price)
      return `You need ${(e.price - balance).toLocaleString()} more $SOLRIFT.`;
    return null;
  };

  let shelfBody: ReactNode;
  if (!live) {
    shelfBody = (
      <p className="sx-empty">
        {infoStatus === "idle" || infoStatus === "loading"
          ? "Opening the shop\u2026"
          : "The shop opens when $SOLRIFT goes live."}
      </p>
    );
  } else if (!signedIn || !me) {
    shelfBody = (
      <p className="sx-empty">
        {status === "loading"
          ? "Looking for your wallet\u2026"
          : "Sign in with your Solana wallet on the title screen to see your balance and buy."}
      </p>
    );
  } else if (shelf.length === 0) {
    shelfBody = <p className="sx-empty">Nothing is for sale here right now.</p>;
  } else {
    // The shelf is filled out to whole rows of three with empty slots, as a bag is.
    const slots = Math.max(6, Math.ceil(shelf.length / 3) * 3);
    shelfBody = (
      <ul
        className="sx-grid"
        data-testid={cat === "outfits" ? "gift-outfits" : "gift-goods"}
      >
        {Array.from({ length: slots - shelf.length }, (_, i) => (
          <li
            key={`empty${i}`}
            className="sx-hole"
            aria-hidden="true"
            style={{ order: 1 }}
          />
        ))}
        {shelf.map((e) => (
          <li key={e.key}>
            <button
              type="button"
              className={`sx-card${picked?.key === e.key ? " on" : ""}${e.price === null ? " done" : ""}`}
              style={{ "--acc": e.accent } as CSSProperties}
              data-sku={e.key}
              onClick={() => {
                setSel(e.key);
                setArmed(null);
              }}
            >
              <span className="sx-tag" style={{ color: e.tagTone }}>
                {e.tag}
              </span>
              <span className="sx-plate">
                <Picture look={e.look} size={52} />
                {e.max ? (
                  <b className="sx-count">
                    {e.owned ?? 0}/{e.max}
                  </b>
                ) : null}
              </span>
              <span className="sx-name">{e.name}</span>
              <span className="sx-price">
                {e.price === null ? (
                  <em>{e.soldOut}</em>
                ) : (
                  <>
                    <TokenIcon size={14} />
                    {e.price.toLocaleString()}
                  </>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  const why = picked ? reason(picked) : null;
  const isArmed = !!picked && armed === picked.key;

  return (
    <div
      id="shop-window"
      data-testid="shop-window"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="log-card party-card sx-frame">
        <div className="title">
          <GiftIcon size={22} /> Shop
        </div>
        <button
          className="wow-close"
          onClick={() => api.toggleGiftShop(false)}
          aria-label="Close"
        >
          &times;
        </button>

        <div className="sx-top">
          <p>
            Nothing here makes anyone stronger: it is room, access and style.
          </p>
          <div
            className="sx-purse"
            data-testid="shop-window-balance"
            title="Earned by playing, kept with your wallet"
          >
            <span>Your $SOLRIFT</span>
            <b>
              <TokenIcon size={20} />
              {live && signedIn && me ? balance.toLocaleString() : "\u2013"}
            </b>
          </div>
        </div>

        <div className="sx-main">
          <nav className="sx-cats" aria-label="Shelves">
            {CATS.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`sx-cat${cat === c.id ? " on" : ""}`}
                onClick={() => {
                  setCat(c.id);
                  setSel(null);
                  setArmed(null);
                }}
              >
                <span className="sx-cat-pic">
                  <Picture look={c.look} size={30} />
                </span>
                <span className="sx-cat-text">
                  <b>{c.label}</b>
                  <small>{c.hint}</small>
                </span>
                {me && <i>{count(c.id)}</i>}
              </button>
            ))}
          </nav>

          <section className="sx-shelf">
            {cat === "outfits" && live && signedIn && (
              <div className="sx-classes" role="tablist" aria-label="Class">
                {CLASS_IDS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="tab"
                    aria-selected={c === shownClass}
                    className={`sx-class${c === shownClass ? " on" : ""}`}
                    onClick={() => {
                      setClassTab(c);
                      setSel(null);
                      setArmed(null);
                    }}
                  >
                    {CLASSES[c].name}
                    {c === heroClass ? " (you)" : ""}
                  </button>
                ))}
              </div>
            )}
            {shelfBody}
          </section>

          <aside
            className="sx-detail"
            style={{ "--acc": picked?.accent ?? "#e6c36a" } as CSSProperties}
          >
            {picked ? (
              <>
                <div className="sx-detail-scroll">
                  <div className="sx-hero">
                    <span className="sx-hero-glow" aria-hidden="true" />
                    <span className="sx-hero-plate">
                      <Picture look={picked.look} size={84} />
                    </span>
                  </div>
                  <h3>{picked.name}</h3>
                  <span className="sx-kind" style={{ color: picked.tagTone }}>
                    {picked.tag}
                  </span>
                  <p className="sx-blurb">{picked.blurb}</p>
                  {picked.swatch && <Swatch s={picked.swatch} />}
                  <dl className="sx-facts">
                    {picked.facts.map((f) => (
                      <div key={f.label}>
                        <dt>{f.label}</dt>
                        <dd>{f.value}</dd>
                      </div>
                    ))}
                  </dl>
                  {picked.max ? (
                    <Pips owned={picked.owned ?? 0} max={picked.max} />
                  ) : null}
                </div>

                <div className="sx-checkout">
                  {picked.price === null ? (
                    <div className="sx-sold">{picked.soldOut}</div>
                  ) : (
                    <>
                      <div className="sx-total">
                        <span>Price</span>
                        <b>
                          <TokenIcon size={18} />
                          {picked.price.toLocaleString()}
                        </b>
                      </div>
                      <button
                        type="button"
                        className={`sx-buy${isArmed ? " armed" : ""}`}
                        disabled={busy || !!why}
                        data-testid={`gift-buy-${picked.key}`}
                        onClick={() => {
                          if (!isArmed) {
                            setArmed(picked.key);
                            return;
                          }
                          setArmed(null);
                          picked.buy();
                        }}
                      >
                        {busy
                          ? "Buying\u2026"
                          : isArmed
                            ? "Click again to confirm"
                            : "Buy"}
                      </button>
                      {why && <small className="sx-why">{why}</small>}
                    </>
                  )}
                </div>
              </>
            ) : (
              <p className="sx-empty">Pick something from the shelf.</p>
            )}
          </aside>
        </div>

        {(error || notice) && (
          <p className={`sx-note${error ? " bad" : ""}`} role="status">
            {error || notice}
          </p>
        )}
        <p className="sx-fine">
          Earn more by playing; withdraw on the token page. What you spend stays
          with the game&apos;s treasury and pays for later rewards.
        </p>
      </div>
    </div>
  );
}
