const up = async (db) => {
  await db.collection("products").updateOne(
    { code: "SX17", isDeleted: { $ne: true } },
    { $set: { isDeleted: true, updatedBy: "system", updatedAt: new Date() } }
  );
};

module.exports = {
  id: "20261215-archive-sx17",
  description: "Archive product SX17",
  up
};
