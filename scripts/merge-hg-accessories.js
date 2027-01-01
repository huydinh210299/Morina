const ACTIVE_ACCESSORY_FILTER = { isDeleted: { $ne: true } };
const CANONICAL_CODE = "HG";
const ACCESSORY_NAME = "Hoa giả";
const ACCESSORY_PRICE = 15000;

const getAmount = (accessory) => {
  const amount = Number(accessory?.amount);
  return Number.isFinite(amount) && amount >= 0 ? amount : 0;
};

const up = async (db) => {
  const accessories = db.collection("accessories");
  const [existingCanonical, hg20, hg10] = await Promise.all([
    accessories.findOne({ code: CANONICAL_CODE, ...ACTIVE_ACCESSORY_FILTER }),
    accessories.findOne({ code: "HG20", ...ACTIVE_ACCESSORY_FILTER }),
    accessories.findOne({ code: "HG10", ...ACTIVE_ACCESSORY_FILTER })
  ]);
  const sourceAccessories = [existingCanonical, hg20, hg10].filter(Boolean);

  if (!sourceAccessories.length) {
    return;
  }

  const canonical = existingCanonical || hg20 || hg10;
  const duplicateIds = sourceAccessories
    .filter((accessory) => String(accessory._id) !== String(canonical._id))
    .map((accessory) => accessory._id);
  const imageUrl = hg20?.imageUrl || canonical.imageUrl || hg10?.imageUrl || "";
  const mergedAmount = sourceAccessories.reduce((total, accessory) => total + getAmount(accessory), 0);
  const now = new Date();

  await accessories.updateOne(
    { _id: canonical._id },
    {
      $set: {
        code: CANONICAL_CODE,
        name: ACCESSORY_NAME,
        price: ACCESSORY_PRICE,
        amount: mergedAmount,
        imageUrl,
        isDeleted: false,
        updatedBy: "system",
        updatedAt: now
      }
    }
  );

  if (!duplicateIds.length) {
    return;
  }

  await db.collection("orders").updateMany(
    { "accessories.accessory": { $in: duplicateIds } },
    { $set: { "accessories.$[line].accessory": canonical._id } },
    { arrayFilters: [{ "line.accessory": { $in: duplicateIds } }] }
  );

  await accessories.updateMany(
    { _id: { $in: duplicateIds } },
    { $set: { isDeleted: true, updatedBy: "system", updatedAt: now } }
  );
};

module.exports = {
  id: "20261231-merge-hg-accessories",
  description: "Merge HG10 and HG20 into accessory HG",
  up
};
