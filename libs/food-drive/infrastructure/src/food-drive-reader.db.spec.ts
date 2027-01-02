import type { Viewer } from "@food-drive/food-drive-application";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PrismaFoodDriveReader } from "./index.js";
import { useTwoServers } from "./testing/two-servers.js";

const NOW = "2027-02-06T10:00:00.000Z";
const { test, servers } = useTwoServers(NOW);
const foodDriveId = "drive-2027";
const administrator: Viewer = { role: "administrator" };
const north: Viewer = { role: "center", centerId: "north" };
const south: Viewer = { role: "center", centerId: "south" };
const read = () => new PrismaFoodDriveReader(test.current.database);

/** north: market weighs twice, and cancels once; corner declines. south: plaza weighs once. */
beforeEach(async () => {
  const { here } = servers;
  await test.current.query(
    "UPDATE food_drive.food_drive SET status = 'preparation'",
  );
  for (const [centerId, storeId, participates] of [
    ["north", "market", true],
    ["north", "corner", false],
    ["south", "plaza", true],
  ] as const) {
    await here.declare.execute({
      foodDriveId,
      centerId,
      storeId,
      participates,
      declaredBy: "x",
    });
  }
  await test.current.query(
    "UPDATE food_drive.food_drive SET status = 'running'",
  );
  for (const [weighingId, centerId, storeId, kilograms] of [
    ["w-1", "north", "market", [5, 7]],
    ["w-2", "north", "market", [30]],
    ["w-3", "south", "plaza", [11]],
  ] as const) {
    await here.record.execute({
      weighingId,
      foodDriveId,
      centerId,
      storeId,
      lines: kilograms.map((weight) => ({
        productId: "rice",
        kilograms: weight,
      })),
      recordedBy: "account-secret",
    });
  }
  await here.cancel.execute({
    weighingId: "w-2",
    reason: "Wrong store",
    actor: administrator,
    cancelledBy: "account-secret",
  });
});

const market = {
  id: "market",
  name: "Market",
  address: { street: "1 Main Street", postalCode: "00100", city: "Lowtown" },
  centerId: "north",
  status: "participates",
  answeredAt: NOW,
  weighings: 1,
  kilograms: 12,
};
const corner = {
  id: "corner",
  name: "Corner",
  address: { street: "2 Main Street", postalCode: "00100", city: "Lowtown" },
  centerId: "north",
  status: "declines",
  answeredAt: NOW,
  weighings: 0,
  kilograms: 0,
};
const plaza = {
  id: "plaza",
  name: "Plaza",
  address: { street: "3 Main Street", postalCode: "00100", city: "Lowtown" },
  centerId: "south",
  status: "participates",
  answeredAt: NOW,
  weighings: 1,
  kilograms: 11,
};

it("shows the food drives, the most recent first", async () => {
  expect(await read().foodDrives()).toEqual([
    expect.objectContaining({ id: "drive-2028" }),
    {
      id: "drive-2027",
      name: "Collecte 2027",
      startDay: "2027-02-05",
      endDay: "2027-03-15",
      status: "running",
      closureRequested: false,
    },
  ]);
});

describe("the stores of a food drive", () => {
  it("are all there for the administrator, with what counts", async () => {
    expect(await read().stores(administrator, foodDriveId)).toEqual([
      corner,
      market,
      plaza,
    ]);
  });

  it("are only its own for a center", async () => {
    expect(await read().stores(north, foodDriveId)).toEqual([corner, market]);
    expect(await read().stores(south, foodDriveId)).toEqual([plaza]);
    expect(
      await read().stores({ role: "center", centerId: "east" }, foodDriveId),
    ).toEqual([]);
  });

  it("are those of this food drive only", async () => {
    expect(await read().stores(administrator, "drive-2028")).toEqual([]);
  });

  it("follow the center that manages them in this food drive", async () => {
    await test.current.query(
      "UPDATE directory.store SET center_id = 'south' WHERE id = 'market'",
    );

    expect(await read().stores(north, foodDriveId)).toEqual([corner, market]);

    await test.current.query(
      "UPDATE directory.store SET center_id = 'north' WHERE id = 'market'",
    );
  });
});

describe("the names of the centers", () => {
  it("are all there for the administrator, even without any store in a food drive", async () => {
    expect(await read().centerNames(administrator)).toEqual([
      { id: "east", name: "East" },
      { id: "north", name: "North" },
      { id: "south", name: "South" },
    ]);
  });

  it("are only its own for a center", async () => {
    expect(await read().centerNames(south)).toEqual([{ id: "south", name: "South" }]);
  });
});

describe("the lists of stores", () => {
  beforeEach(async () => {
    await test.current.query("UPDATE food_drive.food_drive SET status = 'preparation'");
    // market and corner answered above.
    await servers.here.validate.execute({
      foodDriveId,
      centerId: "north",
      validatedBy: "account-secret",
    });
  });

  it("say which centers validated theirs, and when, without any account", async () => {
    expect(await read().storeLists(administrator, foodDriveId)).toEqual([
      { centerId: "east", name: "East" },
      { centerId: "north", name: "North", validatedAt: NOW },
      { centerId: "south", name: "South" },
    ]);
  });

  it("open again with a silent store, and say which answers stay closed", async () => {
    await servers.here.reassign.execute({
      foodDriveId,
      storeId: "shop",
      toCenterId: "north",
      reassignedBy: "x",
    });

    expect(await read().storeLists(north, foodDriveId)).toEqual([
      { centerId: "north", name: "North" },
    ]);
    const stores = await read().stores(north, foodDriveId);
    expect(stores.map(({ id, answerClosed }) => [id, answerClosed])).toEqual([
      ["corner", true],
      ["market", true],
      ["shop", undefined],
    ]);
  });

  it("are validated for one food drive only", async () => {
    expect(await read().storeLists(north, "drive-2028")).toEqual([
      { centerId: "north", name: "North" },
    ]);
  });

  it("are only its own for a center", async () => {
    expect(await read().storeLists(north, foodDriveId)).toEqual([
      { centerId: "north", name: "North", validatedAt: NOW },
    ]);
    expect(await read().storeLists(south, foodDriveId)).toEqual([
      { centerId: "south", name: "South" },
    ]);
  });
});

describe("the centers of a food drive", () => {
  const event = { at: NOW };

  it("say where they stand, with the reasons but without any account", async () => {
    const { complete, reopenCenter, force } = servers.here;
    await complete.execute({
      foodDriveId,
      centerId: "north",
      completedBy: "account-secret",
    });
    await reopenCenter.execute({
      foodDriveId,
      centerId: "north",
      reason: "Forgotten pallet",
      reopenedBy: "account-secret",
    });
    await force.execute({
      foodDriveId,
      centerId: "south",
      forcedBy: "account-secret",
    });

    const views = await read().centers(administrator, foodDriveId);

    expect(views).toEqual([
      {
        id: "north",
        name: "North",
        completed: false,
        history: [
          { type: "completed", ...event },
          { type: "reopened", reason: "Forgotten pallet", ...event },
        ],
        weighings: 1,
        kilograms: 12,
      },
      {
        id: "south",
        name: "South",
        completed: true,
        history: [{ type: "completion-forced", ...event }],
        weighings: 1,
        kilograms: 11,
      },
    ]);
  });

  it("are only itself for a center", async () => {
    const views = await read().centers(south, foodDriveId);

    expect(views.map(({ id }) => id)).toEqual(["south"]);
  });
});

describe("the weighings of a store", () => {
  it("are in order, and the cancelled ones stay visible", async () => {
    const line = (kilograms: number) => ({
      productId: "rice",
      productCode: "D000214",
      productFamilyId: "starches",
      kilograms,
    });
    const expected = [
      { id: "w-1", number: 1, recordedAt: NOW, lines: [line(5), line(7)] },
      {
        id: "w-2",
        number: 2,
        recordedAt: NOW,
        lines: [line(30)],
        cancellation: { reason: "Wrong store", at: NOW },
      },
    ];

    expect(await read().weighings(north, foodDriveId, "market")).toEqual(
      expected,
    );
    expect(
      await read().weighings(administrator, foodDriveId, "market"),
    ).toEqual(expected);
  });

  it("do not exist for another center, just like those of an unknown store", async () => {
    for (const storeId of ["market", "nowhere"]) {
      await expect(
        read().weighings(south, foodDriveId, storeId),
      ).rejects.toMatchObject({
        code: "store-not-found",
      });
    }
  });
});

it("refuses an unknown food drive", async () => {
  const refusal = { code: "food-drive-not-found" };

  await expect(read().stores(administrator, "drive-1")).rejects.toMatchObject(
    refusal,
  );
  await expect(read().storeLists(administrator, "drive-1")).rejects.toMatchObject(refusal);
  await expect(read().centers(administrator, "drive-1")).rejects.toMatchObject(
    refusal,
  );
  await expect(
    read().weighings(administrator, "drive-1", "market"),
  ).rejects.toMatchObject(refusal);
});

it("shows the product families in alphabetical order, accents included", async () => {
  await test.current.query(`INSERT INTO directory.product_family (id, name)
    VALUES ('spices', 'Épices'), ('flour', 'Farine'), ('water', 'eau')`);

  const names = (await read().productFamilies()).map(({ name }) => name);

  expect(names).toEqual(["eau", "Épices", "Farine", "Rice"]);
});

it("always gives the stores in the same order, down to the last detail", async () => {
  // Written in the opposite order, so that luck is not enough.
  await test.current.query(`INSERT INTO directory.store
    (id, name, center_id, street, postal_code, city) VALUES
    ('s-5', 'Same', 'north', 'B', '00200', 'Town'), ('s-4', 'Same', 'north', 'A', '00200', 'Town'),
    ('s-3', 'Same', 'north', 'A', '00200', 'Town'), ('s-2', 'Same', 'north', 'A', '00100', 'Town'),
    ('s-1', 'Same', 'north', 'Z', '00900', 'Aville')`);

  const ids = (await read().unansweredStores(north, "drive-2028"))
    .filter(({ name }) => name === "Same")
    .map(({ id }) => id);

  expect(ids).toEqual(["s-1", "s-2", "s-3", "s-4", "s-5"]);
  await test.current.query("DELETE FROM directory.store WHERE name = 'Same'");
});

describe("the notifications of a center", () => {
  beforeEach(() =>
    test.current.query(`INSERT INTO food_drive.notification (center_id, food_drive_id, type, at) VALUES
      ('north', 'drive-2028', 'food_drive_started', '2028-02-05T08:00:00Z'),
      ('north', 'drive-2027', 'food_drive_started', '2027-02-05T08:00:00Z'),
      ('south', 'drive-2027', 'food_drive_started', '2027-02-05T08:00:00Z')`),
  );

  it("are its own, the most recent first, with the name of the food drive", async () => {
    const told = await read().notifications("north");

    expect(told).toEqual([
      {
        id: expect.stringMatching(/^\d+$/),
        type: "food-drive-started",
        foodDriveId: "drive-2028",
        foodDriveName: "Collecte 2028",
        at: "2028-02-05T08:00:00.000Z",
      },
      expect.objectContaining({ foodDriveId: "drive-2027" }),
    ]);
  });

  it("name the store that moved, and never the other center", async () => {
    await test.current.query("UPDATE food_drive.food_drive SET status = 'preparation'");
    await servers.here.reassign.execute({
      foodDriveId,
      storeId: "market",
      toCenterId: "east",
      reassignedBy: "account-secret",
    });

    const east = await read().notifications("east");
    expect(east).toMatchObject([{ type: "store-received", storeName: "Market" }]);
    expect(JSON.stringify(east)).not.toMatch(/north|secret/i);
    const [latest] = await read().notifications("north");
    expect((await read().notifications("north")).map(({ type }) => type)).toContain(
      "store-handed-over",
    );
    expect(JSON.stringify(latest)).not.toMatch(/east|secret/i);
  });

  it("are none for a center that was told nothing", async () => {
    expect(await read().notifications("east")).toEqual([]);
  });
});

describe("the products", () => {
  const rice = { id: "rice", code: "D000214", name: "Long rice", productFamilyId: "starches" };
  const wheat = { id: "wheat", code: "D000100", name: "Wheat", productFamilyId: "starches" };
  /** The directory receives the wheat after the start of both food drives. */
  beforeEach(() =>
    test.current.query(`INSERT INTO directory.product (id, code, name, product_family_id)
      VALUES ('wheat', 'D000100', 'Wheat', 'starches')`),
  );
  afterEach(() =>
    test.current.query(`
      DELETE FROM food_drive.catalog_product WHERE product_id = 'wheat';
      DELETE FROM directory.product WHERE id = 'wheat'`),
  );

  it("can all be read at once, to weigh later without the network", async () => {
    await test.current.query(`INSERT INTO food_drive.catalog_product
      (food_drive_id, product_id, code, product_family_id)
      VALUES ('drive-2028', 'wheat', 'D000100', 'starches')`);

    expect(await read().products("drive-2028")).toEqual([wheat, rice]);
    expect(await read().products(foodDriveId)).toEqual([rice]);
  });

  it("are those of the start, under the name of today", async () => {
    await test.current.query(`
      INSERT INTO directory.product_family (id, name) VALUES ('cereals', 'Cereals');
      UPDATE directory.product
        SET code = 'D000777', product_family_id = 'cereals', name = 'Long rice, corrected'
        WHERE id = 'rice'`);
    const renamed = { ...rice, name: "Long rice, corrected" };

    expect(await read().products(foodDriveId)).toEqual([renamed]);
    expect(await read().product(foodDriveId, "D000214")).toEqual(renamed);
    for (const code of ["D000777", "D000100"]) {
      await expect(read().product(foodDriveId, code)).rejects.toMatchObject({
        code: "product-not-found",
      });
    }

    await test.current.query(`
      UPDATE directory.product
        SET code = 'D000214', product_family_id = 'starches', name = 'Long rice'
        WHERE id = 'rice';
      DELETE FROM directory.product_family WHERE id = 'cereals'`);
  });

  it("are not known before the start, nor in an unknown food drive", async () => {
    await test.current.query("TRUNCATE food_drive.food_drive_catalog CASCADE");

    for (const [id, code] of [[foodDriveId, "catalog-not-frozen"], ["drive-1", "food-drive-not-found"]] as const) {
      await expect(read().products(id)).rejects.toMatchObject({ code });
      await expect(read().product(id, "D000214")).rejects.toMatchObject({ code });
    }
  });

  it("can change their code and their family without changing what was weighed", async () => {
    const before = await read().weighings(north, foodDriveId, "market");
    await test.current.query(`
      INSERT INTO directory.product_family (id, name) VALUES ('cereals', 'Cereals');
      UPDATE directory.product SET code = 'D000777', product_family_id = 'cereals'
        WHERE id = 'rice'`);

    expect(await read().weighings(north, foodDriveId, "market")).toEqual(before);

    await test.current.query(`
      UPDATE directory.product SET code = 'D000214', product_family_id = 'starches'
        WHERE id = 'rice';
      DELETE FROM directory.product_family WHERE id = 'cereals'`);
  });

  it("keep the family of that day too, even when no product is left in it", async () => {
    await test.current.query(`
      INSERT INTO directory.product_family (id, name) VALUES ('cereals', 'Cereals');
      UPDATE directory.product SET product_family_id = 'cereals'`);

    await expect(
      test.current.query("DELETE FROM directory.product_family WHERE id = 'starches'"),
    ).rejects.toMatchObject({ constraint: "weighing_line_product_family_id_fkey" });

    await test.current.query(`
      UPDATE directory.product SET product_family_id = 'starches';
      DELETE FROM directory.product_family WHERE id = 'cereals'`);
  });

  it("are never removed once they were weighed", async () => {
    await expect(
      test.current.query("DELETE FROM directory.product WHERE id = 'rice'"),
    ).rejects.toMatchObject({ constraint: "weighing_line_product_id_fkey" });
  });

  it.each(["D000214", " d000214 "])("are found by their code: %j", async (code) => {
    expect(await read().product(foodDriveId, code)).toEqual(rice);
  });

  it.each(["D000215", "D00021", "%", " ", "D0002 14"])("are never guessed: %j", async (code) => {
    await expect(read().product(foodDriveId, code)).rejects.toMatchObject({ code: "product-not-found" });
  });
});

describe("two stores with the same name", () => {
  const uptown = { street: "45 Lime Street", postalCode: "00200", city: "Uptown" };
  beforeEach(() =>
    test.current.query(`INSERT INTO directory.store
      (id, name, center_id, street, postal_code, city)
      VALUES ('twin', 'Market', 'north', '45 Lime Street', '00200', 'Uptown')`),
  );
  afterEach(() => test.current.query("DELETE FROM directory.store WHERE id = 'twin'"));
  const addressesIn = (stores: { name: string; address: object }[]) =>
    stores.filter(({ name }) => name === "Market").map(({ address }) => address);

  it("are told apart by their address, always in the same order", async () => {
    await test.current.query("UPDATE food_drive.food_drive SET status = 'preparation'");
    const silent = await read().unansweredStores(north, "drive-2028");
    await servers.here.declare.execute({
      foodDriveId,
      centerId: "north",
      storeId: "twin",
      participates: true,
      declaredBy: "x",
    });

    expect(addressesIn(silent)).toEqual([market.address, uptown]);
    expect(addressesIn(await read().stores(north, foodDriveId))).toEqual([market.address, uptown]);
  });
});

describe("the stores that have not answered", () => {
  const next = "drive-2028";
  /** Id and center of each silent store that the viewer sees. */
  const silent = async (viewer: Viewer) =>
    (await read().unansweredStores(viewer, next))
      .map(({ id, centerId }) => `${id}@${centerId}`)
      .sort();
  const reassign = (storeId: string, toCenterId: string) =>
    servers.here.reassign.execute({
      foodDriveId: next,
      storeId,
      toCenterId,
      reassignedBy: "account-secret",
    });
  beforeEach(() =>
    test.current.query(
      `UPDATE food_drive.food_drive SET status = 'preparation' WHERE id = '${next}'`,
    ),
  );

  it("follow the center that took them over, without having answered", async () => {
    const before = await silent(administrator);

    await reassign("market", "south");

    expect(await silent(north)).not.toContain("market@north");
    expect(await silent(south)).toContain("market@south");
    expect(await silent(administrator)).toEqual(
      before
        .map((store) => (store === "market@north" ? "market@south" : store))
        .sort(),
    );
  });

  it.each([true, false])(
    "leave out a store that answered %s, even reassigned",
    async (answer) => {
      await servers.here.declare.execute({
        foodDriveId: next,
        centerId: "north",
        storeId: "corner",
        participates: answer,
        declaredBy: "x",
      });
      await reassign("corner", "south");

      const all = await silent(administrator);

      expect(all.filter((store) => store.startsWith("corner@"))).toEqual([]);
    },
  );
});

async function close(): Promise<void> {
  const { here } = servers;
  for (const centerId of ["north", "south"]) {
    await here.force.execute({ foodDriveId, centerId, forcedBy: "x" });
  }
  await here.approve.execute({ foodDriveId, approvedBy: "x" });
}

describe("the centers without any store", () => {
  beforeEach(async () => {
    await test.current.query(`
      INSERT INTO directory.center (id, name) VALUES ('silent', 'Silent'), ('careful', 'Careful');
      UPDATE food_drive.food_drive SET status = 'preparation' WHERE id = '${foodDriveId}'`);
    await servers.here.validate.execute({ foodDriveId, centerId: "careful", validatedBy: "x" });
    await test.current.query(
      `UPDATE food_drive.food_drive SET status = 'running' WHERE id = '${foodDriveId}'`,
    );
  });
  afterEach(() =>
    test.current.query("DELETE FROM directory.center WHERE id IN ('silent', 'careful')"),
  );
  const listed = async () =>
    (await read().storeLists(administrator, foodDriveId)).map(({ centerId }) => centerId).sort();

  it("only stay after the closure when they validated their list", async () => {
    expect(await listed()).toEqual(["careful", "east", "north", "silent", "south"]);

    await close();

    expect(await listed()).toEqual(["careful", "east", "north", "south"]);
  });
});

describe("a food drive of the past", () => {
  beforeEach(close);
  /** The next food drive shares the same directory: nothing added here may stay. */
  afterEach(() =>
    test.current.query(`
      DELETE FROM directory.store WHERE id = 'new-store';
      DELETE FROM directory.center WHERE id = 'new-center';
      UPDATE directory.store SET center_id = 'east' WHERE id = 'shop'`),
  );
  const directoryChanges = () =>
    test.current.query(`
      INSERT INTO directory.center (id, name) VALUES ('new-center', 'New');
      INSERT INTO directory.store (id, name, center_id, street, postal_code, city)
        VALUES ('new-store', 'New', 'new-center', '9 Main Street', '00100', 'Lowtown');
      UPDATE directory.store SET center_id = 'south' WHERE id = 'shop'`);

  it.each(["finished", "correcting"])(
    "keeps its silent stores and its centers when the directory changes: %s",
    async (status) => {
      if (status === "correcting") {
        await servers.here.reopen.execute({
          foodDriveId,
          reason: "Late parcels",
          reopenedBy: "x",
        });
      }
      const silent = await read().unansweredStores(administrator, foodDriveId);
      const lists = await read().storeLists(administrator, foodDriveId);
      expect(silent).toEqual([
        {
          id: "shop",
          name: "Shop",
          address: { street: "4 Main Street", postalCode: "00100", city: "Lowtown" },
          centerId: "east",
        },
      ]);

      await directoryChanges();

      expect(await read().unansweredStores(administrator, foodDriveId)).toEqual(silent);
      expect(await read().unansweredStores(south, foodDriveId)).toEqual([]);
      expect(await read().storeLists(administrator, foodDriveId)).toEqual(lists);
      expect(lists.map(({ centerId }) => centerId).sort()).toEqual(["east", "north", "south"]);
    },
  );

  it("leaves the next one on the directory of today", async () => {
    await directoryChanges();

    const silent = await read().unansweredStores(administrator, "drive-2028");

    expect(silent).toContainEqual(expect.objectContaining({ id: "new-store" }));
  });
});
